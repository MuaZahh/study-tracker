import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startTestApp, TEST_API_KEY } from './helpers.js';
import { createInMemoryStudyRepository } from '../src/repositories/studyRepository.js';
import { READ_TOOL_NAMES } from '../src/tools/readTools.js';
import { WRITE_TOOL_NAMES } from '../src/tools/writeTools.js';
import { LEARNING_TOOL_NAMES } from '../src/tools/learningTools.js';
import { buildFixtureUserData, FIXTURE_TODAY } from './fixtures/userData.js';

async function connectClient(baseUrl, { name = 'protocol-test-client' } = {}) {
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: {
      headers: { authorization: `Bearer ${TEST_API_KEY}` },
    },
  });
  const client = new Client({ name, version: '1.0.0' });
  await client.connect(transport);
  return client;
}

async function runTodaySession(baseUrl, name) {
  const client = await connectClient(baseUrl, { name });
  try {
    return await client.callTool({
      name: 'get_today',
      arguments: { date: FIXTURE_TODAY },
    });
  } finally {
    await client.close();
  }
}

describe('MCP Streamable HTTP protocol', () => {
  let ctx;

  before(async () => {
    const repository = createInMemoryStudyRepository({
      initialState: buildFixtureUserData(),
    });
    ctx = await startTestApp({}, { repository });
  });

  after(async () => {
    await ctx.close();
  });

  test('initialize succeeds and reports server name/version', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      const serverVersion = client.getServerVersion();
      assert.equal(serverVersion.name, 'study-tracker');
      assert.equal(typeof serverVersion.version, 'string');
    } finally {
      await client.close();
    }
  });

  test('tools/list exposes exactly the documented tool surface (server_info is gone)', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((tool) => tool.name).sort(),
        [...READ_TOOL_NAMES, ...WRITE_TOOL_NAMES, ...LEARNING_TOOL_NAMES].sort()
      );
      assert.ok(!tools.some((tool) => tool.name === 'server_info'));
    } finally {
      await client.close();
    }
  });

  test('get_today returns the structured briefing over real HTTP', async () => {
    const result = await runTodaySession(ctx.baseUrl, 'get-today-client');
    assert.ok(!result.isError, 'tool call must not error');
    const { structuredContent } = result;
    assert.equal(structuredContent.date, FIXTURE_TODAY);
    assert.deepEqual(
      structuredContent.overdue.map((item) => item.dueDate),
      ['2026-06-15', '2026-07-01']
    );
    assert.deepEqual(
      structuredContent.overdue.map((item) => item.dismissed),
      [true, false]
    );
    assert.equal(structuredContent.dueToday.length, 1);
    assert.equal(typeof structuredContent.dataVersion, 'number');
    const text = result.content.find((item) => item.type === 'text');
    assert.ok(text, 'tool call must include a text content block');
    assert.equal(JSON.parse(text.text).date, FIXTURE_TODAY);
  });

  test('get_subject resolves by exact name over real HTTP', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      const result = await client.callTool({
        name: 'get_subject',
        arguments: { subject: 'physics' },
      });
      assert.ok(!result.isError);
      assert.equal(result.structuredContent.subject.name, 'Physics');
      assert.equal(result.structuredContent.subject.chapters.length, 2);
      assert.equal(result.structuredContent.subject.pastPapers.length, 2);
    } finally {
      await client.close();
    }
  });

  test('two sequential sessions work independently', async () => {
    const first = await runTodaySession(ctx.baseUrl, 'sequential-client-1');
    const second = await runTodaySession(ctx.baseUrl, 'sequential-client-2');
    assert.equal(first.structuredContent.date, FIXTURE_TODAY);
    assert.equal(second.structuredContent.date, FIXTURE_TODAY);
  });

  test('two concurrent initialize+call sequences work', async () => {
    const [first, second] = await Promise.all([
      runTodaySession(ctx.baseUrl, 'concurrent-client-1'),
      runTodaySession(ctx.baseUrl, 'concurrent-client-2'),
    ]);
    assert.equal(first.structuredContent.date, FIXTURE_TODAY);
    assert.equal(second.structuredContent.date, FIXTURE_TODAY);
  });

  test('calling an unknown tool returns a JSON-RPC error, not a crash', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      // v1.29.0 surfaces unknown tools either as a rejected McpError or as an
      // isError tool result depending on server handling; accept either, but
      // never a successful result.
      let outcome;
      try {
        outcome = await client.callTool({ name: 'nonexistent_tool', arguments: {} });
      } catch (error) {
        outcome = { isError: true, rejection: error };
      }
      assert.equal(outcome.isError, true);
    } finally {
      await client.close();
    }
    // Server still healthy afterwards.
    const health = await fetch(`${ctx.baseUrl}/healthz`);
    assert.equal(health.status, 200);
  });
});
