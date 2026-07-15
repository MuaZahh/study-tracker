import { randomUUID } from 'node:crypto';
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireBearerAuth } from './auth.js';
import { createServer, SERVER_VERSION } from './createServer.js';
import { createLogger } from './logger.js';
import { ERROR_CODES, toJsonRpcError } from './errors.js';

/**
 * Build the Express app for the stateless MCP HTTP service.
 *
 * - GET /health is unauthenticated and never touches Firestore/firebase-admin.
 * - POST /mcp constructs a fresh McpServer + StreamableHTTPServerTransport per
 *   request (stateless mode) and closes both in `finally`.
 * - GET/DELETE /mcp return 405: there are no server sessions to stream/delete.
 *
 * @param {ReturnType<import('./config.js').loadConfig>} config
 * @param {{ repository?: object, logger?: object }} [dependencies]
 */
export function createApp(config, { repository, logger = createLogger(config) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Request id + structured access log. Never log auth headers or bodies.
  app.use((req, res, next) => {
    req.requestId = req.requestId ?? randomUUID();
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      logger.info('request', {
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        latencyMs: Math.round(latencyMs * 100) / 100,
        ...(req.pokeUserId ? { pokeUserId: req.pokeUserId } : {}),
      });
    });
    next();
  });

  // Cloud Run reserves some paths ending in "z", including /healthz.
  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', version: SERVER_VERSION });
  });

  const bearerAuth = requireBearerAuth(config);

  app.post('/mcp', bearerAuth, async (req, res) => {
    // Fresh server + transport per request; never reuse across requests.
    const server = createServer(repository, {
      timeZone: config.studyTimeZone,
      logger,
      requestContext: {
        requestId: req.requestId,
        ...(req.pokeUserId ? { pokeUserId: req.pokeUserId } : {}),
      },
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      logger.error('mcp request failed', {
        requestId: req.requestId,
        error: error?.message ?? String(error),
      });
      if (!res.headersSent) {
        res.status(500).json(
          toJsonRpcError({
            code: ERROR_CODES.INTERNAL,
            message: 'Unexpected server failure.',
            requestId: req.requestId,
          })
        );
      }
    } finally {
      await Promise.allSettled([transport.close(), server.close()]);
    }
  });

  const methodNotAllowed = (req, res) => {
    res
      .status(405)
      .set('Allow', 'POST')
      .json(
        toJsonRpcError({
          code: ERROR_CODES.INVALID_ARGUMENT,
          message: 'Method not allowed. This stateless MCP server only accepts POST.',
          requestId: req.requestId,
        })
      );
  };
  app.get('/mcp', methodNotAllowed);
  app.delete('/mcp', methodNotAllowed);

  // Express error handler: malformed JSON bodies and other middleware errors.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    const isParseError = error?.type === 'entity.parse.failed' || error instanceof SyntaxError;
    const status = isParseError ? 400 : (error?.status ?? 500);
    logger.error('request error', {
      requestId: req.requestId,
      status,
      error: isParseError ? 'invalid JSON body' : (error?.message ?? String(error)),
    });
    if (res.headersSent) {
      return;
    }
    res.status(status).json(
      toJsonRpcError({
        code: isParseError ? ERROR_CODES.INVALID_ARGUMENT : ERROR_CODES.INTERNAL,
        message: isParseError ? 'Request body is not valid JSON.' : 'Unexpected server failure.',
        requestId: req.requestId,
      })
    );
  });

  return app;
}
