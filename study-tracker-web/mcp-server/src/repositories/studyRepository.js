// Study repository contract and in-memory reference implementation.
//
// The repository is the ONLY layer allowed to touch persistence; MCP tool
// handlers never import Firestore. Both implementations (this in-memory one
// and createFirestoreStudyRepository) expose identical observable behavior:
//
//   getState() -> { state, dataVersion, asOf }
//     Normalized study state snapshot (spec 5.1/5.2).
//
//   executeCommand(command, context) -> domain result + { dataVersion }
//     Applies one shared-domain command (applyStudyCommand) atomically.
//     - context.idempotencyKey is REQUIRED (INVALID_ARGUMENT otherwise).
//       Same key + same input replays the stored result without re-applying;
//       same key + different input throws CONFLICT (spec 5.5).
//     - result.changed === false never bumps dataVersion, never writes a
//       backup, never writes a mutation audit (the idempotency result may
//       still be stored).
//     - Destructive commands (see BACKUP_ACTIONS_BY_COMMAND) write an atomic
//       pre-change backup in the web backup schema.
//     - The proposed state is size-guarded: warn >= 750,000 bytes, reject
//       with STATE_TOO_LARGE >= 850,000 bytes without writing.
//     - A success audit record is written atomically with the mutation; a
//       sanitized error audit is written on failure.
//
//   searchLearningLogs(filters) -> { logs, scanTruncated, nextCursor }
//     Newest-first bounded scan (max 500 candidates per call, spec 5.3) with
//     in-memory case-insensitive substring filtering for `query`.
//
//   createLearningLog(input, context) / updateLearningLog(id, patch, context)
//   / deleteLearningLog(id, context)
//     Learning-log CRUD (spec 5.3) with the same idempotency semantics as
//     executeCommand. update patches only note/source/chapter/learnedAt;
//     delete returns the prior record and includes it in the audit entry.
//
// Error contract (spec 8): StudyDomainError codes pass through; repository
// failures use AppError with stable codes; infrastructure failures surface
// as DEPENDENCY_UNAVAILABLE (Firestore implementation only).

import { randomUUID } from 'node:crypto';
import {
  applyStudyCommand,
  normalizeStudyState,
  resolveChapter,
  resolveSubject,
  StudyDomainError,
} from '../../../src/domain/studyDomain.js';
import { AppError, ERROR_CODES } from '../errors.js';
import {
  BACKUP_ACTIONS_BY_COMMAND,
  buildBackupDocument,
  buildCommandBackupContext,
} from '../backup.js';
import { buildErrorAudit, buildSuccessAudit } from './audit.js';
import {
  buildIdempotencyRecord,
  requireIdempotency,
  resolveIdempotentReplay,
} from './idempotency.js';
import { guardStateSize } from './sizeGuard.js';
import {
  isAfterCursor,
  compareLogsDesc,
  decodeCursor,
  normalizeSearchFilters,
  parseLearnedAt,
  scanCandidates,
  SEARCH_SCAN_LIMIT,
  validateNote,
  validatePatchShape,
  validateSource,
} from './learningLogShared.js';

const SOURCE_NAME = 'poke-mcp';

const clone = (value) => structuredClone(value);

const noopLogger = Object.freeze({
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
});

/**
 * In-memory implementation of the study repository contract for fast
 * handler/protocol tests. See the contract documentation above.
 *
 * @param {{
 *   initialState?: object,          // raw user document data (normalized on use)
 *   timeZone?: string,
 *   logger?: object,
 *   now?: () => Date                // injectable clock for deterministic tests
 * }} [options]
 */
export function createInMemoryStudyRepository({
  initialState,
  timeZone = 'Asia/Colombo',
  logger = noopLogger,
  now = () => new Date(),
} = {}) {
  void timeZone; // accepted for parity with the Firestore factory

  let userDoc = clone(normalizeStudyState(initialState));
  const learningLogs = new Map(); // id -> { data (public shape), learnedAtMs }
  const idempotency = new Map(); // keyHash -> record
  const backups = [];
  const auditEntries = [];

  const currentState = () => normalizeStudyState(userDoc);

  const recordErrorAudit = (tool, args, error, context) => {
    auditEntries.push(buildErrorAudit({ tool, args, error, context, now: now() }));
  };

  const storeIdempotency = ({ keyHash, tool, inputHash, result }) => {
    idempotency.set(keyHash, buildIdempotencyRecord({ keyHash, tool, inputHash, result, now: now() }));
  };

  /**
   * Shared mutation wrapper: idempotency replay/conflict handling plus
   * sanitized error audits, mirroring the Firestore transaction wrapper.
   */
  const runMutation = (tool, args, context, apply) => {
    const { keyHash, inputHash } = requireIdempotency(context, { method: tool, payload: args });
    try {
      const replay = resolveIdempotentReplay(idempotency.get(keyHash) ?? null, {
        inputHash,
        now: now(),
      });
      if (replay.replay) {
        return clone(replay.result);
      }
      const { payload, changed } = apply();
      if (changed) {
        auditEntries.push(
          buildSuccessAudit({ tool, args, result: payload, context, now: now() })
        );
      }
      storeIdempotency({ keyHash, tool, inputHash, result: payload });
      return clone(payload);
    } catch (error) {
      recordErrorAudit(tool, args, error, context);
      throw error;
    }
  };

  const getState = async () => ({
    state: clone(currentState()),
    dataVersion: userDoc.dataVersion,
    asOf: now().toISOString(),
  });

  const executeCommand = async (command, context) =>
    runMutation(context?.tool ?? 'executeCommand', command, context, () => {
      const state = currentState();
      const { state: nextState, result } = applyStudyCommand(state, command);

      if (!result.changed) {
        return { payload: { ...result, dataVersion: state.dataVersion }, changed: false };
      }

      const nextDoc = {
        subjects: nextState.subjects,
        dismissedRevisions: nextState.dismissedRevisions,
        schemaVersion: nextState.schemaVersion,
        dataVersion: state.dataVersion + 1,
        lastUpdatedBy: SOURCE_NAME,
      };
      const { bytes, warn } = guardStateSize(nextDoc);

      if (BACKUP_ACTIONS_BY_COMMAND[command.type]) {
        const subjectName = state.subjects.find(
          (subject) => String(subject.id) === String(result.subjectId)
        )?.name;
        const backup = buildBackupDocument(
          { subjects: state.subjects, dismissedRevisions: state.dismissedRevisions },
          buildCommandBackupContext(command, result, subjectName),
          { now: now() }
        );
        backups.push({ ...backup.document, createdAt: now().toISOString() });
      }

      userDoc = { ...clone(nextDoc), lastUpdated: now().toISOString() };
      if (warn) {
        logger.warn('study state approaching size limit', { bytes });
      }
      return { payload: { ...result, dataVersion: nextDoc.dataVersion }, changed: true };
    });

  const createLearningLog = async (input, context) =>
    runMutation(context?.tool ?? 'createLearningLog', input, context, () => {
      const state = currentState();
      const subject = resolveSubject(state, input.subject);
      const chapter =
        input.chapter === undefined || input.chapter === null
          ? null
          : resolveChapter(subject, input.chapter);
      const note = validateNote(input.note);
      const source = validateSource(input.source);
      const learnedAt = parseLearnedAt(input.learnedAt, { now: now() });
      const createdAt = now().toISOString();

      const log = {
        id: randomUUID(),
        subjectId: subject.id,
        subjectName: subject.name,
        chapterId: chapter?.id ?? null,
        chapterName: chapter?.name ?? null,
        note,
        source,
        learnedAt: learnedAt.toISOString(),
        createdAt,
        updatedAt: createdAt,
        createdBy: SOURCE_NAME,
      };
      learningLogs.set(log.id, { data: log, learnedAtMs: learnedAt.getTime() });
      return { payload: { changed: true, log }, changed: true };
    });

  const updateLearningLog = async (id, patch, context) =>
    runMutation(context?.tool ?? 'updateLearningLog', { id, patch }, context, () => {
      validatePatchShape(patch);
      const entry = learningLogs.get(String(id));
      if (!entry) {
        throw new AppError(ERROR_CODES.NOT_FOUND, `No learning log with ID "${id}"`);
      }
      const existing = entry.data;

      const next = { ...existing };
      if (patch.note !== undefined) next.note = validateNote(patch.note);
      if (patch.source !== undefined) next.source = validateSource(patch.source);
      if (patch.learnedAt !== undefined) {
        next.learnedAt = parseLearnedAt(patch.learnedAt, { now: now() }).toISOString();
      }
      if (patch.chapter !== undefined) {
        if (patch.chapter === null) {
          next.chapterId = null;
          next.chapterName = null;
        } else {
          const subject = resolveSubject(currentState(), existing.subjectId);
          const chapter = resolveChapter(subject, patch.chapter);
          next.chapterId = chapter.id;
          next.chapterName = chapter.name;
        }
      }

      const unchanged =
        next.note === existing.note &&
        next.source === existing.source &&
        next.learnedAt === existing.learnedAt &&
        String(next.chapterId) === String(existing.chapterId) &&
        next.chapterName === existing.chapterName;
      if (unchanged) {
        return { payload: { changed: false, log: existing }, changed: false };
      }

      const updated = { ...next, updatedAt: now().toISOString() };
      learningLogs.set(String(id), { data: updated, learnedAtMs: Date.parse(updated.learnedAt) });
      return { payload: { changed: true, log: updated }, changed: true };
    });

  const deleteLearningLog = async (id, context) =>
    runMutation(context?.tool ?? 'deleteLearningLog', { id }, context, () => {
      const entry = learningLogs.get(String(id));
      if (!entry) {
        throw new AppError(ERROR_CODES.NOT_FOUND, `No learning log with ID "${id}"`);
      }
      learningLogs.delete(String(id));
      return { payload: { changed: true, deleted: true, log: entry.data }, changed: true };
    });

  const searchLearningLogs = async (filters = {}) => {
    const normalized = normalizeSearchFilters(filters);
    const cursor = normalized.cursor === null ? null : decodeCursor(normalized.cursor);

    let subjectId;
    let chapterId;
    if (normalized.subject !== undefined && normalized.subject !== null) {
      const subject = resolveSubject(currentState(), normalized.subject);
      subjectId = subject.id;
      if (normalized.chapter !== undefined && normalized.chapter !== null) {
        chapterId = resolveChapter(subject, normalized.chapter).id;
      }
    } else if (normalized.chapter !== undefined && normalized.chapter !== null) {
      throw new AppError(
        ERROR_CODES.INVALID_ARGUMENT,
        'chapter filter requires a subject filter'
      );
    }

    const filtered = [...learningLogs.values()]
      .map((entry) => ({ log: entry.data, learnedAtMs: entry.learnedAtMs, id: entry.data.id }))
      .filter((candidate) => {
        const { log } = candidate;
        if (subjectId !== undefined && String(log.subjectId) !== String(subjectId)) return false;
        if (chapterId !== undefined && String(log.chapterId) !== String(chapterId)) return false;
        if (normalized.afterMs !== null && candidate.learnedAtMs < normalized.afterMs) return false;
        if (normalized.beforeMs !== null && candidate.learnedAtMs > normalized.beforeMs) return false;
        if (cursor && !isAfterCursor(candidate, cursor)) return false;
        return true;
      })
      .sort(compareLogsDesc);

    const window = filtered.slice(0, SEARCH_SCAN_LIMIT);
    const result = scanCandidates(window, normalized, window.length === SEARCH_SCAN_LIMIT);
    return { ...result, logs: result.logs.map(clone) };
  };

  /**
   * Test-support inspection of persisted side records (backups, audit,
   * idempotency). Returns deep copies; not part of the production contract.
   */
  const inspect = () => ({
    backups: clone(backups),
    audit: clone(auditEntries),
    idempotency: clone([...idempotency.values()]),
  });

  return Object.freeze({
    getState,
    executeCommand,
    searchLearningLogs,
    createLearningLog,
    updateLearningLog,
    deleteLearningLog,
    inspect,
  });
}

export { StudyDomainError };
