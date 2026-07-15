/**
 * Stable error-code contract shared by auth middleware, tool handlers, and
 * the repository (Tasks 7-9). Codes match design spec section 8 exactly.
 */
export const ERROR_CODES = Object.freeze({
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  NOT_FOUND: 'NOT_FOUND',
  AMBIGUOUS_MATCH: 'AMBIGUOUS_MATCH',
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  CONFLICT: 'CONFLICT',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  STATE_TOO_LARGE: 'STATE_TOO_LARGE',
  INTERNAL: 'INTERNAL',
});

/** JSON-RPC-ish numeric codes carried alongside the stable string codes. */
const JSON_RPC_CODES = Object.freeze({
  [ERROR_CODES.UNAUTHENTICATED]: -32001,
  [ERROR_CODES.INVALID_ARGUMENT]: -32602,
  [ERROR_CODES.NOT_FOUND]: -32002,
  [ERROR_CODES.AMBIGUOUS_MATCH]: -32003,
  [ERROR_CODES.ALREADY_EXISTS]: -32004,
  [ERROR_CODES.CONFLICT]: -32005,
  [ERROR_CODES.DEPENDENCY_UNAVAILABLE]: -32006,
  [ERROR_CODES.STATE_TOO_LARGE]: -32007,
  [ERROR_CODES.INTERNAL]: -32603,
});

export class AppError extends Error {
  /**
   * @param {string} code One of ERROR_CODES.
   * @param {string} message Short, actionable, user-facing text.
   * @param {{ details?: unknown }} [options]
   */
  constructor(code, message, { details } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = isKnownErrorCode(code) ? code : ERROR_CODES.INTERNAL;
    this.details = details;
  }
}

export function isKnownErrorCode(code) {
  return Object.hasOwn(ERROR_CODES, code);
}

/**
 * Build a JSON-RPC-shaped error body with the stable string code in
 * `error.data.code`. Never include stack traces or auth material.
 *
 * @param {{ code: string, message: string, requestId?: string, id?: string|number|null }} input
 */
export function toJsonRpcError({ code, message, requestId, id = null }) {
  const stableCode = isKnownErrorCode(code) ? code : ERROR_CODES.INTERNAL;
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code: JSON_RPC_CODES[stableCode],
      message,
      data: {
        code: stableCode,
        ...(requestId ? { requestId } : {}),
      },
    },
  };
}
