import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, ConfigError } from '../src/config.js';
import { startTestApp, postMcp, initializeRequestBody, TEST_API_KEY } from './helpers.js';

describe('config', () => {
  test('loads test defaults when only MCP_API_KEY is provided', () => {
    const config = loadConfig({ NODE_ENV: 'test', MCP_API_KEY: TEST_API_KEY });
    assert.equal(config.port, 8080);
    assert.equal(config.firestoreUserId, 'default-user');
    assert.equal(config.studyTimeZone, 'Asia/Colombo');
    assert.equal(config.googleCloudProject, 'demo-study-tracker');
    assert.equal(config.logLevel, 'info');
  });

  test('rejects a missing MCP_API_KEY in every environment', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'test' }), ConfigError);
    assert.throws(() => loadConfig({ NODE_ENV: 'development' }), ConfigError);
  });

  test('production aggregates all missing required variables into one error', () => {
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production' }),
      (error) => {
        assert.ok(error instanceof ConfigError);
        assert.match(error.message, /MCP_API_KEY/);
        assert.match(error.message, /GOOGLE_CLOUD_PROJECT/);
        return true;
      }
    );
  });

  test('rejects invalid PORT and STUDY_TIME_ZONE values', () => {
    assert.throws(() => loadConfig({ MCP_API_KEY: TEST_API_KEY, PORT: 'abc' }), ConfigError);
    assert.throws(
      () => loadConfig({ MCP_API_KEY: TEST_API_KEY, STUDY_TIME_ZONE: 'Not/AZone' }),
      ConfigError
    );
  });

  test('returned config is frozen', () => {
    const config = loadConfig({ NODE_ENV: 'test', MCP_API_KEY: TEST_API_KEY });
    assert.ok(Object.isFrozen(config));
  });
});

describe('http auth', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  test('GET /healthz returns 200 ok without auth', async () => {
    const response = await fetch(`${ctx.baseUrl}/healthz`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.version, 'string');
  });

  test('POST /mcp with missing key returns 401 UNAUTHENTICATED', async () => {
    const response = await postMcp(ctx.baseUrl, initializeRequestBody());
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.error.data.code, 'UNAUTHENTICATED');
    assert.equal(typeof body.error.data.requestId, 'string');
  });

  test('POST /mcp with wrong key returns 401 UNAUTHENTICATED', async () => {
    const response = await postMcp(ctx.baseUrl, initializeRequestBody(), {
      apiKey: 'wrong-key-456',
    });
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.error.data.code, 'UNAUTHENTICATED');
  });

  test('POST /mcp with malformed Authorization scheme returns 401', async () => {
    const response = await fetch(`${ctx.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: TEST_API_KEY,
      },
      body: JSON.stringify(initializeRequestBody()),
    });
    assert.equal(response.status, 401);
  });

  test('POST /mcp with the correct key initializes successfully', async () => {
    const response = await postMcp(ctx.baseUrl, initializeRequestBody(), {
      apiKey: TEST_API_KEY,
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.result.serverInfo.name, 'study-tracker');
  });

  test('GET /mcp returns 405', async () => {
    const response = await fetch(`${ctx.baseUrl}/mcp`);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'POST');
  });

  test('DELETE /mcp returns 405', async () => {
    const response = await fetch(`${ctx.baseUrl}/mcp`, { method: 'DELETE' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'POST');
  });

  test('POST /mcp with invalid JSON body returns 400 INVALID_ARGUMENT', async () => {
    const response = await fetch(`${ctx.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${TEST_API_KEY}`,
      },
      body: '{not json',
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error.data.code, 'INVALID_ARGUMENT');
  });
});
