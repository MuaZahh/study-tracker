import { createHash } from 'node:crypto';
import { AppError, ERROR_CODES } from '../errors.js';

/** Idempotency records expire 48 hours after creation (spec 5.5). */
export const IDEMPOTENCY_TTL_MS = 48 * 60 * 60 * 1000;

/** SHA-256 hex digest of a UTF-8 string. */
export const sha256Hex = (value) => createHash('sha256').update(value, 'utf8').digest('hex');

/**
 * Deterministic JSON with recursively sorted object keys, so the same logical
 * tool input always hashes identically regardless of property order.
 * `undefined` object values are omitted, matching JSON.stringify semantics.
 */
export const canonicalJson = (value) => {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry === undefined ? null : entry)).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  const body = keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
  return `{${body.join(',')}}`;
};

/**
 * Validate that a mutation context carries a usable idempotency key and
 * return the derived hashes.
 *
 * @param {{ idempotencyKey?: string }|undefined} context
 * @param {unknown} input The full normalized tool input for this mutation.
 * @returns {{ keyHash: string, inputHash: string }}
 * @throws {AppError} INVALID_ARGUMENT when the key is missing/empty.
 */
export const requireIdempotency = (context, input) => {
  const key = context?.idempotencyKey;
  if (typeof key !== 'string' || key.trim() === '') {
    throw new AppError(
      ERROR_CODES.INVALID_ARGUMENT,
      'Every mutation requires context.idempotencyKey (one key per user intent).'
    );
  }
  return {
    keyHash: sha256Hex(key),
    inputHash: sha256Hex(canonicalJson(input ?? null)),
  };
};

/**
 * Build the idempotency document body (spec 5.5). Timestamps are ISO strings
 * here; the Firestore adapter may substitute native timestamps for createdAt.
 */
export const buildIdempotencyRecord = ({ keyHash, tool, inputHash, result, now = new Date() }) => ({
  keyHash,
  tool,
  inputHash,
  result,
  createdAt: now.toISOString(),
  expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS).toISOString(),
});

/** An expired record behaves as if it were already deleted by TTL. */
export const isIdempotencyRecordExpired = (record, now = new Date()) => {
  const expiresAt = record?.expiresAt;
  const expiresMs =
    typeof expiresAt?.toMillis === 'function' ? expiresAt.toMillis() : Date.parse(expiresAt);
  return Number.isFinite(expiresMs) && expiresMs <= now.getTime();
};

/**
 * Shared replay decision: given a previously stored record (or null), decide
 * whether to replay, conflict, or proceed.
 *
 * @returns {{ replay: true, result: object } | { replay: false }}
 * @throws {AppError} CONFLICT when the key was used with different input.
 */
export const resolveIdempotentReplay = (record, { inputHash, now = new Date() } = {}) => {
  if (!record || isIdempotencyRecordExpired(record, now)) {
    return { replay: false };
  }
  if (record.inputHash !== inputHash) {
    throw new AppError(
      ERROR_CODES.CONFLICT,
      'This idempotencyKey was already used with different input. Use a new key for a new intent.'
    );
  }
  return { replay: true, result: record.result };
};
