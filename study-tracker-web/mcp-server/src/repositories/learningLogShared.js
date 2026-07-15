// Pure learning-log rules shared by the in-memory and Firestore repositories
// so both implementations have identical observable behavior (spec 5.3).

import { AppError, ERROR_CODES } from '../errors.js';

export const MAX_NOTE_LENGTH = 5000;
export const MAX_SOURCE_LENGTH = 500;
export const DEFAULT_SEARCH_LIMIT = 20;
export const MAX_SEARCH_LIMIT = 100;
/** Maximum candidate documents scanned per search call (spec 5.3). */
export const SEARCH_SCAN_LIMIT = 500;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const invalid = (message) => new AppError(ERROR_CODES.INVALID_ARGUMENT, message);

/** @returns {string} The validated note (trimmed). */
export const validateNote = (note) => {
  const value = typeof note === 'string' ? note.trim() : '';
  if (value === '') {
    throw invalid('note must be a non-empty string');
  }
  if (value.length > MAX_NOTE_LENGTH) {
    throw invalid(`note must be at most ${MAX_NOTE_LENGTH} characters, got ${value.length}`);
  }
  return value;
};

/** @returns {string|null} The validated source, or null when absent. */
export const validateSource = (source) => {
  if (source === undefined || source === null) return null;
  if (typeof source !== 'string') {
    throw invalid('source must be a string when provided');
  }
  const value = source.trim();
  if (value === '') return null;
  if (value.length > MAX_SOURCE_LENGTH) {
    throw invalid(`source must be at most ${MAX_SOURCE_LENGTH} characters, got ${value.length}`);
  }
  return value;
};

/**
 * Parse an optional learnedAt value ("YYYY-MM-DD" or ISO datetime) to a Date.
 * @returns {Date}
 */
export const parseLearnedAt = (learnedAt, { now = new Date() } = {}) => {
  if (learnedAt === undefined || learnedAt === null) return now;
  if (typeof learnedAt !== 'string' || Number.isNaN(Date.parse(learnedAt))) {
    throw invalid(`learnedAt must be a YYYY-MM-DD or ISO datetime string, got ${JSON.stringify(learnedAt)}`);
  }
  return new Date(Date.parse(learnedAt));
};

const UPDATABLE_FIELDS = Object.freeze(['note', 'source', 'chapter', 'learnedAt']);

/** Reject patches touching anything but note/source/chapter/learnedAt. */
export const validatePatchShape = (patch) => {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    throw invalid('patch must be an object');
  }
  const unknown = Object.keys(patch).filter((key) => !UPDATABLE_FIELDS.includes(key));
  if (unknown.length > 0) {
    throw invalid(
      `patch may only change ${UPDATABLE_FIELDS.join(', ')}; unknown field(s): ${unknown.join(', ')}`
    );
  }
};

/**
 * Validate and normalize search filters.
 * Date-only `learnedBefore` values are inclusive of that whole day.
 */
export const normalizeSearchFilters = (filters = {}) => {
  const { subject, chapter, learnedAfter, learnedBefore, query, cursor } = filters;
  const limit = filters.limit === undefined ? DEFAULT_SEARCH_LIMIT : filters.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
    throw invalid(`limit must be an integer between 1 and ${MAX_SEARCH_LIMIT}`);
  }

  const parseBound = (value, field, endOfDay) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
      throw invalid(`${field} must be a YYYY-MM-DD or ISO datetime string`);
    }
    let ms = Date.parse(value);
    if (endOfDay && DATE_ONLY_PATTERN.test(value)) {
      ms += MS_PER_DAY - 1;
    }
    return ms;
  };

  return {
    subject,
    chapter,
    afterMs: parseBound(learnedAfter, 'learnedAfter', false),
    beforeMs: parseBound(learnedBefore, 'learnedBefore', true),
    query: typeof query === 'string' && query.trim() !== '' ? query.trim().toLowerCase() : null,
    limit,
    cursor: cursor ?? null,
  };
};

/** Opaque scan cursor: base64url JSON of the last scanned learnedAt+id. */
export const encodeCursor = ({ learnedAtMs, id }) =>
  Buffer.from(JSON.stringify({ learnedAtMs, id }), 'utf8').toString('base64url');

export const decodeCursor = (cursor) => {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!Number.isFinite(parsed.learnedAtMs) || typeof parsed.id !== 'string') {
      throw new Error('malformed cursor');
    }
    return parsed;
  } catch {
    throw invalid('cursor is not a valid search cursor');
  }
};

/** Case-insensitive substring match against note and source. */
export const matchesTextQuery = (log, lowerCaseQuery) => {
  if (!lowerCaseQuery) return true;
  const note = (log.note ?? '').toLowerCase();
  const source = (log.source ?? '').toLowerCase();
  return note.includes(lowerCaseQuery) || source.includes(lowerCaseQuery);
};

/**
 * Newest-first ordering with a deterministic id tie-break. Uses code-unit
 * string comparison so it matches Firestore's `__name__ desc` ordering for
 * ASCII document ids.
 */
export const compareLogsDesc = (a, b) => {
  if (a.learnedAtMs !== b.learnedAtMs) return b.learnedAtMs - a.learnedAtMs;
  const aId = String(a.id);
  const bId = String(b.id);
  if (aId === bId) return 0;
  return aId < bId ? 1 : -1;
};

/** True when `candidate` sorts strictly after `cursor` in newest-first order. */
export const isAfterCursor = (candidate, cursor) =>
  compareLogsDesc(candidate, { learnedAtMs: cursor.learnedAtMs, id: cursor.id }) > 0;

/**
 * Shared scan over pre-filtered candidates (already newest-first, already
 * range/subject filtered, already past the cursor, capped at
 * SEARCH_SCAN_LIMIT). Applies the free-text filter and computes cursor /
 * truncation semantics identically for both implementations.
 *
 * @param {Array<{ log: object, learnedAtMs: number, id: string }>} candidates
 * @param {{ query: string|null, limit: number }} filters
 * @param {boolean} candidateWindowFull True when the candidate fetch hit SEARCH_SCAN_LIMIT.
 * @returns {{ logs: Array<object>, scanTruncated: boolean, nextCursor: string|null }}
 */
export const scanCandidates = (candidates, { query, limit }, candidateWindowFull) => {
  const logs = [];
  let scanned = 0;
  for (const candidate of candidates) {
    scanned += 1;
    if (matchesTextQuery(candidate.log, query)) {
      logs.push(candidate.log);
      if (logs.length >= limit) break;
    }
  }

  const stoppedEarly = scanned < candidates.length;
  const scanTruncated = candidateWindowFull;
  const moreMayExist = stoppedEarly || candidateWindowFull;
  const last = scanned > 0 ? candidates[scanned - 1] : null;
  const nextCursor =
    moreMayExist && last ? encodeCursor({ learnedAtMs: last.learnedAtMs, id: last.id }) : null;

  return { logs, scanTruncated, nextCursor };
};
