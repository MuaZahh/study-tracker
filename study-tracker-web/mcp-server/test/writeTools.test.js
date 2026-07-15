import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/createServer.js';
import { createInMemoryStudyRepository } from '../src/repositories/studyRepository.js';
import { WRITE_TOOL_NAMES } from '../src/tools/writeTools.js';
import {
  buildFixtureUserData,
  FIXTURE_TODAY,
  WAVES_SESSION_ID,
  DISMISSED_MARKER,
} from './fixtures/userData.js';

// Fixed clock so "today in Asia/Colombo" is deterministic: FIXTURE_TODAY noon UTC.
const FIXED_NOW = new Date(`${FIXTURE_TODAY}T06:30:00Z`);

/** One client+server session over linked in-memory transports. */
async function withClient(repository, fn) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer(repository, {
    timeZone: 'Asia/Colombo',
    now: () => FIXED_NOW,
  });
  const client = new Client({ name: 'write-tools-test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

const fixtureRepository = () =>
  createInMemoryStudyRepository({ initialState: buildFixtureUserData(), now: () => FIXED_NOW });

const call = (client, name, args) => client.callTool({ name, arguments: args });

const errorPayload = (result) => {
  assert.equal(result.isError, true, 'expected an isError tool result');
  return JSON.parse(result.content.find((item) => item.type === 'text').text);
};

describe('write tool descriptions', () => {
  test('destructive tools tell the agent to act only on explicit user intent', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const { tools } = await client.listTools();
      const destructive = [
        'delete_subject',
        'delete_chapter',
        'delete_study_session',
        'delete_past_paper',
        'complete_overdue_revisions',
      ];
      for (const name of destructive) {
        const tool = tools.find((candidate) => candidate.name === name);
        assert.ok(tool, `${name} must be registered`);
        assert.match(tool.description, /explicit/i, `${name} description must require explicit intent`);
      }
      // Every mutation tool requires an idempotency key.
      for (const name of WRITE_TOOL_NAMES) {
        const tool = tools.find((candidate) => candidate.name === name);
        assert.ok(
          tool.inputSchema.required?.includes('idempotencyKey'),
          `${name} must require idempotencyKey`
        );
      }
    });
  });
});

describe('add_subject / add_chapter', () => {
  test('adds records and rejects duplicates with ALREADY_EXISTS', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const added = await call(client, 'add_subject', {
        name: 'Biology',
        level: 'A1',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!added.isError);
      assert.equal(added.structuredContent.changed, true);
      assert.equal(added.structuredContent.dataVersion, 4);

      const duplicate = await call(client, 'add_subject', {
        name: 'biology',
        level: 'A1',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(duplicate).code, 'ALREADY_EXISTS');

      const chapter = await call(client, 'add_chapter', {
        subject: 'Biology',
        name: 'Cells',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!chapter.isError);
      assert.equal(chapter.structuredContent.chapterName, 'Cells');
    });
  });

  test('replaying the same idempotency key returns the stored result without duplicating', async () => {
    const repository = fixtureRepository();
    const key = randomUUID();
    await withClient(repository, async (client) => {
      const first = await call(client, 'add_subject', {
        name: 'Economics',
        level: 'A2',
        idempotencyKey: key,
      });
      const replay = await call(client, 'add_subject', {
        name: 'Economics',
        level: 'A2',
        idempotencyKey: key,
      });
      assert.ok(!first.isError && !replay.isError);
      assert.equal(replay.structuredContent.subjectId, first.structuredContent.subjectId);
      assert.equal(replay.structuredContent.dataVersion, first.structuredContent.dataVersion);

      const { state } = await repository.getState();
      assert.equal(state.subjects.filter((subject) => subject.name === 'Economics').length, 1);
    });
  });

  test('reusing a key with different input returns CONFLICT', async () => {
    const key = randomUUID();
    await withClient(fixtureRepository(), async (client) => {
      const first = await call(client, 'add_subject', {
        name: 'Statistics',
        level: 'A1',
        idempotencyKey: key,
      });
      assert.ok(!first.isError);
      const conflicting = await call(client, 'add_subject', {
        name: 'Mechanics II',
        level: 'A1',
        idempotencyKey: key,
      });
      assert.equal(errorPayload(conflicting).code, 'CONFLICT');
    });
  });
});

describe('destructive confirmations', () => {
  test('delete_subject with wrong confirmName mutates nothing', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'delete_subject', {
        subject: 'Physics',
        confirmName: 'physics!!',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(result).code, 'INVALID_ARGUMENT');

      const { state, dataVersion } = await repository.getState();
      assert.equal(state.subjects.length, 2);
      assert.equal(dataVersion, 3);
      assert.equal(repository.inspect().backups.length, 0);
    });
  });

  test('delete_subject with matching confirmName deletes and writes a backup', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'delete_subject', {
        subject: 1,
        confirmName: 'Physics',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);
      assert.equal(result.structuredContent.subjectName, 'Physics');

      const { state } = await repository.getState();
      assert.deepEqual(state.subjects.map((subject) => subject.name), ['Chemistry']);
      // Dismissal markers of the deleted subject's sessions are cleaned up.
      assert.ok(!state.dismissedRevisions.includes(DISMISSED_MARKER));
      assert.equal(repository.inspect().backups.length, 1);
    });
  });

  test('complete_overdue_revisions requires a matching confirmSubject', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const rejected = await call(client, 'complete_overdue_revisions', {
        subject: 'Physics',
        confirmSubject: 'Chem',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(rejected).code, 'INVALID_ARGUMENT');

      const accepted = await call(client, 'complete_overdue_revisions', {
        subject: 'Physics',
        confirmSubject: 'Physics',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!accepted.isError);
      assert.equal(accepted.structuredContent.completedCount, 2);
    });
  });
});

describe('chapter deletion referenced by sessions', () => {
  test('defaults to CONFLICT and succeeds with deleteRelatedSessions=true', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const conflict = await call(client, 'delete_chapter', {
        subject: 'Physics',
        chapter: 'Mechanics',
        confirmName: 'Mechanics',
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(conflict).code, 'CONFLICT');

      const deleted = await call(client, 'delete_chapter', {
        subject: 'Physics',
        chapter: 'Mechanics',
        confirmName: 'Mechanics',
        deleteRelatedSessions: true,
        idempotencyKey: randomUUID(),
      });
      assert.ok(!deleted.isError);
      assert.deepEqual(deleted.structuredContent.deletedSessionIds, [1001]);

      const { state } = await repository.getState();
      assert.ok(!state.dismissedRevisions.includes(DISMISSED_MARKER));
      assert.equal(repository.inspect().backups.length, 1);
    });
  });
});

describe('sessions and revisions', () => {
  test('add_study_session defaults to today in Asia/Colombo and returns the schedule', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'add_study_session', {
        subject: 'Physics',
        chapter: 'Waves',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);
      const { studyDate, revisions } = result.structuredContent;
      assert.equal(studyDate, FIXTURE_TODAY);
      assert.deepEqual(
        revisions.slice(0, 4).map((revision) => revision.date),
        ['2026-07-18', '2026-07-22', '2026-07-29', '2026-08-14']
      );
    });
  });

  test('set_revision_completed is explicit and repeat-safe, and clears dismissals', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const completed = await call(client, 'set_revision_completed', {
        subject: 'Physics',
        sessionId: 1001,
        revisionId: 'rev-2',
        completed: true,
        idempotencyKey: randomUUID(),
      });
      assert.ok(!completed.isError);
      assert.equal(completed.structuredContent.changed, true);

      const repeat = await call(client, 'set_revision_completed', {
        subject: 'Physics',
        sessionId: 1001,
        revisionId: 'rev-2',
        completed: true,
        idempotencyKey: randomUUID(),
      });
      assert.ok(!repeat.isError);
      assert.equal(repeat.structuredContent.changed, false);

      const { state } = await repository.getState();
      assert.ok(!state.dismissedRevisions.includes(DISMISSED_MARKER));
    });
  });

  test('delete_study_session removes the session and its markers (replay-safe)', async () => {
    const repository = fixtureRepository();
    const key = randomUUID();
    await withClient(repository, async (client) => {
      const first = await call(client, 'delete_study_session', {
        subject: 'Physics',
        sessionId: WAVES_SESSION_ID,
        idempotencyKey: key,
      });
      assert.ok(!first.isError);

      // Simulated lost response: the replay returns the stored result even
      // though the session no longer exists.
      const replay = await call(client, 'delete_study_session', {
        subject: 'Physics',
        sessionId: WAVES_SESSION_ID,
        idempotencyKey: key,
      });
      assert.ok(!replay.isError);
      assert.equal(replay.structuredContent.sessionId, WAVES_SESSION_ID);

      const { state } = await repository.getState();
      assert.equal(state.subjects[0].studySessions.length, 1);
    });
  });

  test('dismiss_overdue_revisions is additive and repeat-safe', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const first = await call(client, 'dismiss_overdue_revisions', {
        subject: 'Physics',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!first.isError);
      assert.equal(first.structuredContent.dismissedCount, 1); // rev-3; rev-2 was already dismissed

      const repeat = await call(client, 'dismiss_overdue_revisions', {
        subject: 'Physics',
        idempotencyKey: randomUUID(),
      });
      assert.equal(repeat.structuredContent.changed, false);
    });
  });
});

describe('papers', () => {
  test('record_past_paper resolves difficult chapters and preserves ID types', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'record_past_paper', {
        subject: 'Physics',
        session: 'MJ',
        year: 2026,
        paperNumber: '2',
        score: 74,
        hardChapters: [{ chapter: 'Waves', questionNumbers: ['Q3'] }],
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);

      const { state } = await repository.getState();
      const paper = state.subjects[0].pastPapers.at(-1);
      assert.equal(typeof paper.hardChapters[0].chapterId, 'string');
      assert.equal(paper.hardChapters[0].chapterName, 'Waves');
    });
  });

  test('record_past_paper rejects unknown difficult chapters', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'record_past_paper', {
        subject: 'Physics',
        session: 'MJ',
        year: 2026,
        paperNumber: 2,
        score: 74,
        hardChapters: [{ chapter: 'Optics' }],
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(result).code, 'NOT_FOUND');
    });
  });

  test('delete_past_paper deletes by ID with a backup', async () => {
    const repository = fixtureRepository();
    await withClient(repository, async (client) => {
      const result = await call(client, 'delete_past_paper', {
        subject: 'Physics',
        paperId: 2001,
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);
      const { state } = await repository.getState();
      assert.equal(state.subjects[0].pastPapers.length, 1);
      assert.equal(repository.inspect().backups.length, 1);
    });
  });
});

describe('resolution safety', () => {
  test('partial subject names are never fuzzy-matched for writes', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'set_subject_level', {
        subject: 'Phys',
        level: 'A1',
        idempotencyKey: randomUUID(),
      });
      const payload = errorPayload(result);
      assert.equal(payload.code, 'NOT_FOUND');
      assert.ok(Array.isArray(payload.candidates));
    });
  });

  test('set_subject_level repeat of the current state is a no-op', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'set_subject_level', {
        subject: 'Physics',
        level: 'A2',
        idempotencyKey: randomUUID(),
      });
      assert.ok(!result.isError);
      assert.equal(result.structuredContent.changed, false);
      assert.equal(result.structuredContent.dataVersion, 3);
    });
  });

  test('reorder_chapters requires the complete ID set', async () => {
    await withClient(fixtureRepository(), async (client) => {
      const result = await call(client, 'reorder_chapters', {
        subject: 'Physics',
        chapterIds: [11],
        idempotencyKey: randomUUID(),
      });
      assert.equal(errorPayload(result).code, 'INVALID_ARGUMENT');
    });
  });
});
