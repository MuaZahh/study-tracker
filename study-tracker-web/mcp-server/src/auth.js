import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { ERROR_CODES, toJsonRpcError } from './errors.js';

const BEARER_PREFIX = /^Bearer\s+(.+)$/;

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest();
}

function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }
  const match = BEARER_PREFIX.exec(authorizationHeader);
  return match ? match[1] : null;
}

/**
 * Express middleware factory enforcing `Authorization: Bearer <MCP_API_KEY>`.
 *
 * - Comparison is timing-safe: both sides are SHA-256 hashed to equal-length
 *   buffers before `crypto.timingSafeEqual`.
 * - Attaches `req.requestId` (crypto.randomUUID) and `req.pokeUserId`
 *   (X-Poke-User-Id header, audit-only — it never selects the Firestore user).
 * - NEVER logs or echoes the Authorization header value.
 *
 * @param {{ mcpApiKey: string }} config
 */
export function requireBearerAuth(config) {
  if (!config?.mcpApiKey) {
    throw new Error('requireBearerAuth requires config.mcpApiKey');
  }
  const expectedKeyHash = sha256(config.mcpApiKey);

  return function bearerAuth(req, res, next) {
    req.requestId = req.requestId ?? randomUUID();
    const pokeUserId = req.get('x-poke-user-id');
    req.pokeUserId = typeof pokeUserId === 'string' && pokeUserId !== '' ? pokeUserId : null;

    const token = extractBearerToken(req.get('authorization'));
    const authenticated = token !== null && timingSafeEqual(sha256(token), expectedKeyHash);

    if (!authenticated) {
      res.status(401).json(
        toJsonRpcError({
          code: ERROR_CODES.UNAUTHENTICATED,
          message: 'Missing or invalid Bearer key.',
          requestId: req.requestId,
        })
      );
      return;
    }

    next();
  };
}
