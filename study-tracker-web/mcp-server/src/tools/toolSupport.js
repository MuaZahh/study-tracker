// Shared MCP tool-handler plumbing: success/error result shaping and the
// stable error-code mapping (design spec 8). Handlers never leak stacks,
// auth material, or raw infrastructure errors to the caller.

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
 * - a plain payload becomes { content: [json text], structuredContent }.
 *
 * @param {{ tool: string, logger?: object }} context
 * @param {() => Promise<object>} handler
 */
export const runToolHandler = async (context, handler) => {
  try {
    const payload = await handler();
    if (payload?.[ERROR_MARKER]) {
      return toErrorResult(payload);
    }
    return {
      content: [{ type: 'text', text: JSON.stringify(payload) }],
      structuredContent: payload,
    };
  } catch (error) {
    return mapThrownError(error, context);
  }
};
