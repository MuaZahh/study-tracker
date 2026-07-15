// Audit-record construction and sanitization (spec 5.4). Audit entries are
// for debugging and recovery: they must never contain Bearer material or
// stack traces, and long free-text values are truncated.

const MAX_SUMMARY_STRING_LENGTH = 100;
const MAX_SANITIZE_DEPTH = 6;
const BEARER_PATTERN = /bearer\s+[^\s"']+/gi;

const sanitizeString = (value) => {
  const scrubbed = value.replace(BEARER_PATTERN, '[REDACTED]');
  return scrubbed.length > MAX_SUMMARY_STRING_LENGTH
    ? `${scrubbed.slice(0, MAX_SUMMARY_STRING_LENGTH)}…`
    : scrubbed;
};

/**
 * Recursively sanitize a value for storage in an audit summary: every string
 * is scrubbed of Bearer tokens and truncated to 100 characters (covers
 * learning notes), depth and non-JSON values are bounded.
 */
export const sanitizeForAudit = (value, depth = 0) => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= MAX_SANITIZE_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.map((entry) => sanitizeForAudit(entry, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) {
        out[key] = sanitizeForAudit(entry, depth + 1);
      }
    }
    return out;
  }
  return String(value);
};

/**
 * Build a success audit record. `createdAt` is an ISO string; the Firestore
 * adapter substitutes a server timestamp at write time.
 */
export const buildSuccessAudit = ({ tool, args, result, context, now = new Date() }) => ({
  tool,
  argumentsSummary: sanitizeForAudit(args),
  resultSummary: sanitizeForAudit(result),
  pokeUserId: context?.pokeUserId ?? null,
  requestId: context?.requestId ?? null,
  status: 'success',
  createdAt: now.toISOString(),
});

/**
 * Build a sanitized error audit record: stable code plus scrubbed message,
 * never a stack trace.
 */
export const buildErrorAudit = ({ tool, args, error, context, now = new Date() }) => ({
  tool,
  argumentsSummary: sanitizeForAudit(args),
  resultSummary: {
    code: typeof error?.code === 'string' ? error.code : 'INTERNAL',
    message: sanitizeString(String(error?.message ?? 'Unexpected failure')),
  },
  pokeUserId: context?.pokeUserId ?? null,
  requestId: context?.requestId ?? null,
  status: 'error',
  createdAt: now.toISOString(),
});
