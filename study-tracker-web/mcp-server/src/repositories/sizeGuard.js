import { AppError, ERROR_CODES } from '../errors.js';

/** Emit a warning once the encoded state reaches this many bytes (spec 5.1). */
export const STATE_WARN_BYTES = 750_000;
/** Refuse to write states at or above this many bytes (spec 5.1). */
export const STATE_REJECT_BYTES = 850_000;

/**
 * Measure the proposed persisted study state and enforce the conservative
 * size guard BEFORE anything is written.
 *
 * Pure by design: it returns a `warn` flag instead of logging, because it is
 * called inside Firestore transaction callbacks that may retry and must have
 * no external side effects. The caller logs after commit.
 *
 * @param {{ subjects: Array, dismissedRevisions: Array }} statePayload
 * @returns {{ bytes: number, warn: boolean }}
 * @throws {AppError} STATE_TOO_LARGE at or beyond the reject threshold.
 */
export const guardStateSize = (statePayload) => {
  const bytes = Buffer.byteLength(JSON.stringify(statePayload), 'utf8');
  if (bytes >= STATE_REJECT_BYTES) {
    throw new AppError(
      ERROR_CODES.STATE_TOO_LARGE,
      `Proposed study state is ${bytes} bytes, which exceeds the ${STATE_REJECT_BYTES}-byte limit. Nothing was written.`,
      { details: { bytes, limit: STATE_REJECT_BYTES } }
    );
  }
  return { bytes, warn: bytes >= STATE_WARN_BYTES };
};
