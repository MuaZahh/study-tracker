// Transactional Firebase Admin implementation of the study repository
// contract (see ./studyRepository.js for the full contract documentation).
//
// Invariants:
// - Every mutation runs in ONE Admin SDK transaction that atomically reads
//   the idempotency record + current data, applies the change, and writes
//   the mutation, pre-change backup, success audit, and idempotency result.
// - Transaction callbacks have NO external side effects (Firestore retries
//   them); size warnings are collected and logged after commit.
// - Sanitized error audits are written AFTER a failed transaction, outside it.

import { randomUUID } from 'node:crypto';
import { FieldPath, FieldValue, Timestamp } from 'firebase-admin/firestore';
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
  IDEMPOTENCY_TTL_MS,
  requireIdempotency,
  resolveIdempotentReplay,
} from './idempotency.js';
import { guardStateSize } from './sizeGuard.js';
import {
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

const COLLECTIONS = Object.freeze({
  USER_DATA: 'userData',
  BACKUPS: 'backups',
  AUDIT: 'mcpAudit',
  IDEMPOTENCY: 'mcpIdempotency',
  LEARNING_LOGS: 'learningLogs',
});

/** Strip undefined values so Firestore never rejects a payload. */
const toStorable = (value) => JSON.parse(JSON.stringify(value ?? null));

const toIso = (value) =>
  typeof value?.toDate === 'function' ? value.toDate().toISOString() : (value ?? null);

/** Convert a stored learning-log document to the public (JSON-safe) shape. */
const toPublicLog = (data) => ({
  id: data.id,
  subjectId: data.subjectId,
  subjectName: data.subjectName,
  chapterId: data.chapterId ?? null,
  chapterName: data.chapterName ?? null,
  note: data.note,
  source: data.source ?? null,
  learnedAt: toIso(data.learnedAt),
  createdAt: toIso(data.createdAt),
  updatedAt: toIso(data.updatedAt),
  createdBy: data.createdBy,
});

/**
 * Create the Firestore-backed study repository.
 *
 * @param {{
 *   db: import('firebase-admin/firestore').Firestore,
 *   userId: string,
 *   timeZone?: string,
 *   logger?: object
 * }} options
 */
export function createFirestoreStudyRepository({ db, userId, timeZone = 'Asia/Colombo', logger }) {
  if (!db || typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('createFirestoreStudyRepository requires { db, userId }');
  }
  void timeZone; // accepted for parity with the in-memory factory
  const log = logger ?? { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };

  const userRef = db.collection(COLLECTIONS.USER_DATA).doc(userId);
  const backupsRef = userRef.collection(COLLECTIONS.BACKUPS);
  const auditRef = userRef.collection(COLLECTIONS.AUDIT);
  const idempotencyRef = userRef.collection(COLLECTIONS.IDEMPOTENCY);
  const learningLogsRef = userRef.collection(COLLECTIONS.LEARNING_LOGS);

  /** Domain/repository errors pass through; raw infrastructure failures do not. */
  const mapError = (error, operation) => {
    if (error instanceof AppError || error instanceof StudyDomainError) {
      return error;
    }
    log.error('firestore operation failed', {
      operation,
      error: error?.message ?? String(error),
    });
    return new AppError(
      ERROR_CODES.DEPENDENCY_UNAVAILABLE,
      'The study database is currently unavailable. Please try again shortly.'
    );
  };

  /** Best-effort sanitized error audit, written OUTSIDE any transaction. */
  const writeErrorAudit = async (tool, args, error, context) => {
    try {
      await auditRef.doc(randomUUID()).set({
        ...toStorable(buildErrorAudit({ tool, args, error, context })),
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (auditError) {
      log.error('failed to write error audit', {
        tool,
        error: auditError?.message ?? String(auditError),
      });
    }
  };

  const buildFirestoreIdempotencyDoc = ({ keyHash, tool, inputHash, result }) => ({
    keyHash,
    tool,
    inputHash,
    result: toStorable(result),
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + IDEMPOTENCY_TTL_MS),
  });

  /**
   * Shared transactional mutation wrapper. `applyInTx(tx)` must perform ALL
   * of its reads before its writes and return
   * `{ payload, changed, warnBytes? }`.
   */
  const runMutation = async (tool, args, context, applyInTx) => {
    const { keyHash, inputHash } = requireIdempotency(context, { method: tool, payload: args });
    try {
      const outcome = await db.runTransaction(async (tx) => {
        const idemDocRef = idempotencyRef.doc(keyHash);
        const idemSnap = await tx.get(idemDocRef);
        const replay = resolveIdempotentReplay(idemSnap.exists ? idemSnap.data() : null, {
          inputHash,
        });
        if (replay.replay) {
          return { payload: replay.result, warnBytes: null };
        }

        const { payload, changed, warnBytes = null } = await applyInTx(tx);

        if (changed) {
          tx.set(auditRef.doc(randomUUID()), {
            ...toStorable(buildSuccessAudit({ tool, args, result: payload, context })),
            createdAt: FieldValue.serverTimestamp(),
          });
        }
        tx.set(idemDocRef, buildFirestoreIdempotencyDoc({ keyHash, tool, inputHash, result: payload }));
        return { payload, warnBytes };
      });

      if (outcome.warnBytes !== null) {
        log.warn('study state approaching size limit', { bytes: outcome.warnBytes, userId });
      }
      return outcome.payload;
    } catch (error) {
      const mapped = mapError(error, tool);
      await writeErrorAudit(tool, args, mapped, context);
      throw mapped;
    }
  };

  const readStateInTx = async (tx) => {
    const snapshot = await tx.get(userRef);
    return normalizeStudyState(snapshot.exists ? snapshot.data() : undefined);
  };

  const getState = async () => {
    try {
      const snapshot = await userRef.get();
      const state = normalizeStudyState(snapshot.exists ? snapshot.data() : undefined);
      return { state, dataVersion: state.dataVersion, asOf: new Date().toISOString() };
    } catch (error) {
      throw mapError(error, 'getState');
    }
  };

  const executeCommand = async (command, context) =>
    runMutation(context?.tool ?? 'executeCommand', command, context, async (tx) => {
      const state = await readStateInTx(tx);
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
          buildCommandBackupContext(command, result, subjectName)
        );
        tx.set(backupsRef.doc(backup.id), {
          ...backup.document,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      tx.set(userRef, { ...nextDoc, lastUpdated: FieldValue.serverTimestamp() });
      return {
        payload: { ...result, dataVersion: nextDoc.dataVersion },
        changed: true,
        warnBytes: warn ? bytes : null,
      };
    });

  const createLearningLog = async (input, context) =>
    runMutation(context?.tool ?? 'createLearningLog', input, context, async (tx) => {
      const state = await readStateInTx(tx);
      const subject = resolveSubject(state, input.subject);
      const chapter =
        input.chapter === undefined || input.chapter === null
          ? null
          : resolveChapter(subject, input.chapter);
      const note = validateNote(input.note);
      const source = validateSource(input.source);
      const learnedAt = parseLearnedAt(input.learnedAt);
      const now = new Date();

      const id = randomUUID();
      const stored = {
        id,
        subjectId: subject.id,
        subjectName: subject.name,
        chapterId: chapter?.id ?? null,
        chapterName: chapter?.name ?? null,
        note,
        source,
        learnedAt: Timestamp.fromDate(learnedAt),
        createdAt: Timestamp.fromDate(now),
        updatedAt: Timestamp.fromDate(now),
        createdBy: SOURCE_NAME,
      };
      tx.set(learningLogsRef.doc(id), stored);
      return { payload: { changed: true, log: toPublicLog(stored) }, changed: true };
    });

  const updateLearningLog = async (id, patch, context) =>
    runMutation(context?.tool ?? 'updateLearningLog', { id, patch }, context, async (tx) => {
      validatePatchShape(patch);
      const logDocRef = learningLogsRef.doc(String(id));
      const [logSnap, userSnap] = await tx.getAll(logDocRef, userRef);
      if (!logSnap.exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, `No learning log with ID "${id}"`);
      }
      const existing = toPublicLog(logSnap.data());

      const next = { ...existing };
      if (patch.note !== undefined) next.note = validateNote(patch.note);
      if (patch.source !== undefined) next.source = validateSource(patch.source);
      if (patch.learnedAt !== undefined) {
        next.learnedAt = parseLearnedAt(patch.learnedAt).toISOString();
      }
      if (patch.chapter !== undefined) {
        if (patch.chapter === null) {
          next.chapterId = null;
          next.chapterName = null;
        } else {
          const state = normalizeStudyState(userSnap.exists ? userSnap.data() : undefined);
          const subject = resolveSubject(state, existing.subjectId);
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

      const updatedAtDate = new Date();
      tx.set(logDocRef, {
        ...logSnap.data(),
        note: next.note,
        source: next.source,
        chapterId: next.chapterId,
        chapterName: next.chapterName,
        learnedAt: Timestamp.fromDate(new Date(next.learnedAt)),
        updatedAt: Timestamp.fromDate(updatedAtDate),
      });
      const updated = { ...next, updatedAt: updatedAtDate.toISOString() };
      return { payload: { changed: true, log: updated }, changed: true };
    });

  const deleteLearningLog = async (id, context) =>
    runMutation(context?.tool ?? 'deleteLearningLog', { id }, context, async (tx) => {
      const logDocRef = learningLogsRef.doc(String(id));
      const logSnap = await tx.get(logDocRef);
      if (!logSnap.exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, `No learning log with ID "${id}"`);
      }
      const prior = toPublicLog(logSnap.data());
      tx.delete(logDocRef);
      // The prior record rides in `payload` so the success audit written by
      // runMutation includes it (spec: delete records its prior value).
      return { payload: { changed: true, deleted: true, log: prior }, changed: true };
    });

  const searchLearningLogs = async (filters = {}) => {
    const normalized = normalizeSearchFilters(filters);
    const cursor = normalized.cursor === null ? null : decodeCursor(normalized.cursor);

    try {
      let query = learningLogsRef;

      if (normalized.subject !== undefined && normalized.subject !== null) {
        const snapshot = await userRef.get();
        const state = normalizeStudyState(snapshot.exists ? snapshot.data() : undefined);
        const subject = resolveSubject(state, normalized.subject);
        query = query.where('subjectId', '==', subject.id);
        if (normalized.chapter !== undefined && normalized.chapter !== null) {
          const chapter = resolveChapter(subject, normalized.chapter);
          query = query.where('chapterId', '==', chapter.id);
        }
      } else if (normalized.chapter !== undefined && normalized.chapter !== null) {
        throw new AppError(
          ERROR_CODES.INVALID_ARGUMENT,
          'chapter filter requires a subject filter'
        );
      }

      if (normalized.afterMs !== null) {
        query = query.where('learnedAt', '>=', Timestamp.fromMillis(normalized.afterMs));
      }
      if (normalized.beforeMs !== null) {
        query = query.where('learnedAt', '<=', Timestamp.fromMillis(normalized.beforeMs));
      }

      query = query.orderBy('learnedAt', 'desc').orderBy(FieldPath.documentId(), 'desc');
      if (cursor) {
        query = query.startAfter(Timestamp.fromMillis(cursor.learnedAtMs), cursor.id);
      }

      const snapshot = await query.limit(SEARCH_SCAN_LIMIT).get();
      const candidates = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          log: toPublicLog(data),
          learnedAtMs: data.learnedAt.toMillis(),
          id: doc.id,
        };
      });

      return scanCandidates(candidates, normalized, candidates.length === SEARCH_SCAN_LIMIT);
    } catch (error) {
      throw mapError(error, 'searchLearningLogs');
    }
  };

  return Object.freeze({
    getState,
    executeCommand,
    searchLearningLogs,
    createLearningLog,
    updateLearningLog,
    deleteLearningLog,
  });
}
