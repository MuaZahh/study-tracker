import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

export const TEST_API_KEY = 'test-key-123';

const silentLogger = Object.freeze({
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
});

/**
 * Start the app on an ephemeral port with test configuration.
 * @param {NodeJS.ProcessEnv} [envOverrides]
 * @param {{ repository?: object }} [dependencies]
 * @returns {Promise<{ baseUrl: string, config: object, close: () => Promise<void> }>}
 */
export async function startTestApp(envOverrides = {}, { repository } = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    MCP_API_KEY: TEST_API_KEY,
    LOG_LEVEL: 'error',
    ...envOverrides,
  });
  const app = createApp(config, { repository, logger: silentLogger });

  const httpServer = await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });

  const { port } = httpServer.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    config,
    close: () =>
      new Promise((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

/** Raw JSON-RPC POST against /mcp with Streamable HTTP Accept headers. */
export async function postMcp(baseUrl, body, { apiKey } = {}) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
  };
  if (apiKey !== undefined) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  return fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export function initializeRequestBody(id = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'raw-test-client', version: '0.0.0' },
    },
  };
}
