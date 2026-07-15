import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/createServer.js';
import { createInMemoryStudyRepository } from '../src/repositories/studyRepository.js';
import { buildFixtureUserData } from './fixtures/userData.js';

async function withClient(repository, fn) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer(repository, { timeZone: 'Asia/Colombo' });
  const client = new Client({ name: 'learning-tools-test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

const fixtureRepository = () =>
  createInMemoryStudyRepository({ initialState: buildFixtureUserData() });

const call = (client, name, args) => client.callTool({ name, arguments: args });

const errorPayload = (result) => {
  assert.equal(result.isError, true, 'expected an isError tool result');
  return JSON.parse(result.content.find((item) => item.type === 'text').text);
};

describe('log_learning', () => {
  test('creates a note filed under subject and chapter', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'log_learning', {
        subject: 'Physics',
        chapter: 'Waves',
        note: 'Standing waves have fixed nodes.',
        source: 'Lecture 4',
        learnedAt: '2026-07-15T05:00:00Z',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);
      const { log, changed } = result.structuredContent;
      assert.equal(changed, true);
      assert.equal(log.subjectName, 'Physics');
      assert.equal(log.chapterName, 'Waves');
      assert.equal(log.createdBy, 'poke-mcp');
      assert.equal(typeof log.id, 'string');
    });
  });

  test('replaying the same key returns the same log without duplicating', async () => {
    const repository = fixtureRepository();
    const key = randomUUID();
    const args = {
      subject: 'Physics',
      note: 'Replay test note.',
      idempotencyKey: key,
    };
    await withClient(repository, async (client) => {
      const first = await call(client, 'log_learning', args);
      const replay = await call(client, 'log_learning', args);
      assert.ok(!first.isError && !replay.isError);
      assert.equal(replay.structuredContent.log.id, first.structuredContent.log.id);

      const { logs } = await repository.searchLearningLogs({ query: 'Replay test' });
      assert.equal(logs.length, 1);
    });
  });

  test('never invents subjects: unknown subject is NOT_FOUND with candidates', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'log_learning', {
        subject: 'History',
        note: 'Should not be stored.',
        idempotencyKey: randomUUID(),
      });
      const payload = errorPayload(result);
      assert.equal(payload.code, 'NOT_FOUND');
      assert.ok(Array.isArray(payload.candidates));
    });
  });

  test('foreign chapters are rejected', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'log_learning', {
        subject: 'Chemistry',
        chapter: 'Waves',
        note: 'Wrong subject chapter.',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(result).code, 'NOT_FOUND');
    });
  });
});

describe('update_learning_log', () => {
  test('patches fields, detects no-ops, and preserves creator metadata', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const created = await call(client, 'log_learning', {
        subject: 'Physics',
        note: 'Original note.',
        idempotencyKey: randomUUID(),
      });
      const logId = created.structuredContent.log.id;

      const updated = await call(client, 'update_learning_log', {
        logId,
        note: 'Improved note.',
        chapter: 'Waves',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!updated.isError);
      assert.equal(updated.structuredContent.changed, true);
      assert.equal(updated.structuredContent.log.note, 'Improved note.');
      assert.equal(updated.structuredContent.log.chapterName, 'Waves');
      assert.equal(updated.structuredContent.log.createdBy, 'poke-mcp');

      const noop = await call(client, 'update_learning_log', {
        logId,
        note: 'Improved note.',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!noop.isError);
      assert.equal(noop.structuredContent.changed, false);
    });
  });

  test('unknown log IDs return NOT_FOUND', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'update_learning_log', {
        logId: 'missing-log',
        note: 'anything',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(result).code, 'NOT_FOUND');
    });
  });
});

describe('delete_learning_log', () => {
  test('deletes one note, returns the prior value, and replays safely', async () => {
    const repository = fixtureRepository();
    const deleteKey = randomUUID();
    await withClient(repository, async (client) => {
      const created = await call(client, 'log_learning', {
        subject: 'Physics',
        note: 'To be deleted.',
        idempotencyKey: randomUUID(),
      });
      const logId = created.structuredContent.log.id;

      const deleted = await call(client, 'delete_learning_log', {
        logId,
        idempotencyKey: deleteKey,
      });
      assert.ok(!deleted.isError);
      assert.equal(deleted.structuredContent.log.note, 'To be deleted.');

      // Response-loss replay: same key succeeds with the stored result even
      // though the record is gone.
      const replay = await call(client, 'delete_learning_log', {
        logId,
        idempotencyKey: deleteKey,
      });
      assert.ok(!replay.isError);
      assert.equal(replay.structuredContent.log.id, logId);

      // A fresh key against the missing record is a genuine NOT_FOUND.
      const missing = await call(client, 'delete_learning_log', {
        logId,
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(missing).code, 'NOT_FOUND');

      // The audit trail keeps the prior value for recovery.
      const auditEntries = repository.inspect().audit;
      const deleteAudit = auditEntries.find((entry) => entry.tool === 'delete_learning_log');
      assert.ok(deleteAudit, 'delete must write an audit record');
    });
  });
});
