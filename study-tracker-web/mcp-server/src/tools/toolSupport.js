// Shared MCP tool-handler plumbing: success/error result shaping and the
// stable error-code mapping (design spec 8). Handlers never leak stacks,
// auth material, or raw infrastructure errors to the caller.

import { createHash } from 'node:crypto';
import { ERROR_CODES, isKnownErrorCode } from '../errors.js';

const ERROR_MARKER = Symbol('toolError');

/**
 * Build an error return value inside a tool handler without throwing.
 * @param {string} code One of ERROR_CODES.
 * @param {{ message: string, candidates?: unknown }} details
 */
export const toolError = (code, { message, candidates }) => ({
  [ERROR_MARKER]: true,
  code,
  message,
  ...(candidates !== undefined ? { candidates } : {}),
});

const toErrorResult = ({ code, message, candidates }) => ({
  isError: true,
  content: [
    {
      type: 'text',
      text: JSON.stringify({
        code,
        message,
        ...(candidates !== undefined ? { candidates } : {}),
      }),
    },
  ],
});

const mapThrownError = (error, { tool, logger }) => {
  const knownCode = isKnownErrorCode(error?.code) ? error.code : null;
  if (knownCode) {
    return toErrorResult({
      code: knownCode,
      message: error.message,
      candidates: error.candidates ?? error.details?.candidates,
    });
  }
  logger?.error?.('tool handler failed', { tool, error: error?.message ?? String(error) });
  return toErrorResult({
    code: ERROR_CODES.INTERNAL,
    message: 'Unexpected server failure while handling the tool call.',
  });
};

/**
 * Run a tool handler body and shape its outcome as a CallToolResult:
 * - a returned `toolError(...)` becomes an isError result;
 * - a thrown StudyDomainError/AppError keeps its stable code (with candidates);
 * - anything else becomes a sanitized INTERNAL error;
 * - a plain payload becomes { content: [text], structuredContent }.
 *
 * @param {{ tool: string, logger?: object }} context
 * @param {() => Promise<object>} handler
 * @param {{ summarize?: (payload: object) => string }} [options] Optional
 *   human-readable confirmation text; defaults to the JSON payload.
 */
export const runToolHandler = async (context, handler, { summarize } = {}) => {
  try {
    const payload = await handler();
    if (payload?.[ERROR_MARKER]) {
      return toErrorResult(payload);
    }
    const text = summarize ? summarize(payload) : JSON.stringify(payload);
    return {
      content: [{ type: 'text', text }],
      structuredContent: payload,
    };
  } catch (error) {
    return mapThrownError(error, context);
  }
};

/**
 * Derive a stable record ID from the mutation's idempotency key so that
 * replaying the same user intent reuses the same ID (and therefore the same
 * hashed command input) instead of colliding with the stored idempotency
 * record. Formatted like a UUID for consistency with browser-created records.
 *
 * @param {string} idempotencyKey
 * @param {string} purpose Distinguishes multiple records derived from one key.
 */
export const deterministicRecordId = (idempotencyKey, purpose = 'record') => {
  const hex = createHash('sha256').update(`${purpose}:${idempotencyKey}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
};
