import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startTestApp, TEST_API_KEY } from './helpers.js';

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

async function runInfoSession(baseUrl, name) {
  const client = await connectClient(baseUrl, { name });
  try {
    const result = await client.callTool({ name: 'server_info', arguments: {} });
    return result;
  } finally {
    await client.close();
  }
}

describe('MCP Streamable HTTP protocol', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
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

  test('tools/list exposes exactly the temporary server_info tool', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((tool) => tool.name),
        ['server_info']
      );
    } finally {
      await client.close();
    }
  });

  test('calling server_info returns name, version, and time', async () => {
    const client = await connectClient(ctx.baseUrl);
    try {
      const result = await client.callTool({ name: 'server_info', arguments: {} });
      assert.ok(!result.isError, 'tool call must not error');
      assert.equal(result.structuredContent.name, 'study-tracker');
      assert.equal(typeof result.structuredContent.version, 'string');
      assert.ok(!Number.isNaN(Date.parse(result.structuredContent.time)));
      const text = result.content.find((item) => item.type === 'text');
      assert.ok(text, 'tool call must include a text content block');
      assert.equal(JSON.parse(text.text).name, 'study-tracker');
    } finally {
      await client.close();
    }
  });

  test('two sequential sessions work independently', async () => {
    const first = await runInfoSession(ctx.baseUrl, 'sequential-client-1');
    const second = await runInfoSession(ctx.baseUrl, 'sequential-client-2');
    assert.equal(first.structuredContent.name, 'study-tracker');
    assert.equal(second.structuredContent.name, 'study-tracker');
  });

  test('two concurrent initialize+call sequences work', async () => {
    const [first, second] = await Promise.all([
      runInfoSession(ctx.baseUrl, 'concurrent-client-1'),
      runInfoSession(ctx.baseUrl, 'concurrent-client-2'),
    ]);
    assert.equal(first.structuredContent.name, 'study-tracker');
    assert.equal(second.structuredContent.name, 'study-tracker');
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
