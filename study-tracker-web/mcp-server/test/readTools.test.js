import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/createServer.js';
import { createInMemoryStudyRepository } from '../src/repositories/studyRepository.js';
import { AppError, ERROR_CODES } from '../src/errors.js';
import {
  buildFixtureUserData,
  FIXTURE_TODAY,
  CHEMISTRY_SUBJECT_ID,
  WAVES_SESSION_ID,
} from './fixtures/userData.js';

/** Connect an MCP client to a fresh server over linked in-memory transports. */
async function connect(repository) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer(repository, { timeZone: 'Asia/Colombo' });
  const client = new Client({ name: 'read-tools-test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

const fixtureRepository = () =>
  createInMemoryStudyRepository({ initialState: buildFixtureUserData() });

async function callTool(repository, name, args = {}) {
  const { client, close } = await connect(repository);
  try {
    return await client.callTool({ name, arguments: args });
  } finally {
    await close();
  }
}

const errorPayload = (result) => {
  assert.equal(result.isError, true, 'expected an isError tool result');
  return JSON.parse(result.content.find((item) => item.type === 'text').text);
};

describe('get_today', () => {
  test('empty state returns empty lists', async () => {
    const repository = createInMemoryStudyRepository();
    const result = await callTool(repository, 'get_today', { date: FIXTURE_TODAY });
    assert.ok(!result.isError);
    assert.deepEqual(result.structuredContent.overdue, []);
    assert.deepEqual(result.structuredContent.dueToday, []);
    assert.deepEqual(result.structuredContent.sessionsToday, []);
  });

  test('explicit date returns overdue oldest-first with dismissed annotation', async () => {
    const result = await callTool(fixtureRepository(), 'get_today', { date: FIXTURE_TODAY });
    assert.ok(!result.isError);
    const { overdue, dueToday, dataVersion, asOf } = result.structuredContent;
    assert.deepEqual(
      overdue.map((item) => [item.dueDate, item.dismissed]),
      [
        ['2026-06-15', true],
        ['2026-07-01', false],
      ]
    );
    assert.equal(dueToday.length, 1);
    assert.equal(dueToday[0].sessionId, WAVES_SESSION_ID);
    assert.equal(dueToday[0].revisionId, 'rev-0');
    assert.equal(dataVersion, 3);
    assert.ok(!Number.isNaN(Date.parse(asOf)));
  });

  test('sessions studied on the reference date are listed', async () => {
    const result = await callTool(fixtureRepository(), 'get_today', { date: '2026-07-12' });
    assert.equal(result.structuredContent.sessionsToday.length, 1);
    assert.equal(result.structuredContent.sessionsToday[0].chapterName, 'Waves');
  });

  test('malformed date is rejected by input validation', async () => {
    const result = await callTool(fixtureRepository(), 'get_today', { date: '15/07/2026' });
    assert.equal(result.isError, true);
  });
});

describe('list_subjects', () => {
  test('returns progress, scores, and due counts for every subject', async () => {
    const result = await callTool(fixtureRepository(), 'list_subjects', {});
    assert.ok(!result.isError);
    const { subjects } = result.structuredContent;
    assert.deepEqual(
      subjects.map((subject) => subject.name),
      ['Physics', 'Chemistry']
    );
    const physics = subjects[0];
    assert.equal(physics.chapterCount, 2);
    assert.equal(physics.chaptersCompleted, 1);
    assert.equal(physics.progressPercent, 50);
    assert.equal(physics.averageScore, 82); // round((78 + 85) / 2)
    assert.equal(physics.pastPaperCount, 2);
    // Due counts use the wall-clock Colombo date; the fixture's overdue
    // revisions (2026-06/07) are in the past from any later "today".
    assert.ok(physics.dueCount >= 2);
  });

  test('level filter selects only matching subjects', async () => {
    const result = await callTool(fixtureRepository(), 'list_subjects', { level: 'A1' });
    assert.deepEqual(
      result.structuredContent.subjects.map((subject) => subject.id),
      [CHEMISTRY_SUBJECT_ID]
    );
  });
});

describe('get_subject', () => {
  test('resolves by legacy numeric ID', async () => {
    const result = await callTool(fixtureRepository(), 'get_subject', { subject: 1 });
    assert.ok(!result.isError);
    assert.equal(result.structuredContent.subject.name, 'Physics');
  });

  test('resolves by exact name regardless of case and padding', async () => {
    const result = await callTool(fixtureRepository(), 'get_subject', { subject: '  pHySiCs ' });
    assert.ok(!result.isError);
    assert.equal(result.structuredContent.subject.id, 1);
  });

  test('passes legacy string hardChapters through verbatim', async () => {
    const result = await callTool(fixtureRepository(), 'get_subject', { subject: 'Physics' });
    const papers = result.structuredContent.subject.pastPapers;
    assert.equal(papers[0].hardChapters, 'Mechanics Q3, Waves Q5');
    assert.equal(typeof papers[1].hardChapters[0].chapterId, 'string');
  });

  test('unknown subject returns NOT_FOUND with candidates', async () => {
    const result = await callTool(fixtureRepository(), 'get_subject', { subject: 'History' });
    const payload = errorPayload(result);
    assert.equal(payload.code, 'NOT_FOUND');
    assert.deepEqual(
      payload.candidates.map((candidate) => candidate.name),
      ['Physics', 'Chemistry']
    );
  });

  test('duplicate names return AMBIGUOUS_MATCH with candidates', async () => {
    const data = buildFixtureUserData();
    data.subjects.push({ ...structuredClone(data.subjects[0]), id: 'twin-physics' });
    const repository = createInMemoryStudyRepository({ initialState: data });
    const result = await callTool(repository, 'get_subject', { subject: 'Physics' });
    const payload = errorPayload(result);
    assert.equal(payload.code, 'AMBIGUOUS_MATCH');
    assert.equal(payload.candidates.length, 2);
  });
});

describe('get_calendar', () => {
  test('returns events inside the inclusive range', async () => {
    const result = await callTool(fixtureRepository(), 'get_calendar', {
      startDate: '2026-07-12',
      endDate: '2026-07-15',
    });
    assert.ok(!result.isError);
    assert.deepEqual(
      result.structuredContent.events.map((event) => [event.type, event.date]),
      [
        ['study', '2026-07-12'],
        ['revision', '2026-07-15'],
      ]
    );
  });

  test('subject filter narrows events', async () => {
    const result = await callTool(fixtureRepository(), 'get_calendar', {
      startDate: '2026-06-01',
      endDate: '2026-08-31',
      subject: CHEMISTRY_SUBJECT_ID,
    });
    assert.ok(!result.isError);
    assert.deepEqual(result.structuredContent.events, []);
  });

  test('inverted range returns INVALID_ARGUMENT', async () => {
    const result = await callTool(fixtureRepository(), 'get_calendar', {
      startDate: '2026-07-15',
      endDate: '2026-07-01',
    });
    assert.equal(errorPayload(result).code, 'INVALID_ARGUMENT');
  });

  test('a 93-day range is allowed and a 94-day range is rejected', async () => {
    const ok = await callTool(fixtureRepository(), 'get_calendar', {
      startDate: '2026-01-01',
      endDate: '2026-04-03', // 93 days inclusive
    });
    assert.ok(!ok.isError);

    const tooLong = await callTool(fixtureRepository(), 'get_calendar', {
      startDate: '2026-01-01',
      endDate: '2026-04-04', // 94 days inclusive
    });
    assert.equal(errorPayload(tooLong).code, 'INVALID_ARGUMENT');
  });
});

describe('search_learning_logs', () => {
  const seedLogs = async (repository) => {
    const notes = [
      { note: 'Dot product measures projection', learnedAt: '2026-07-10T09:00:00Z' },
      { note: 'Cross product is anti-commutative', learnedAt: '2026-07-12T09:00:00Z' },
      { note: 'Waves transfer energy, not matter (projection demo)', learnedAt: '2026-07-14T09:00:00Z' },
    ];
    for (const entry of notes) {
      await repository.createLearningLog(
        { subject: 'Physics', note: entry.note, learnedAt: entry.learnedAt },
        { idempotencyKey: randomUUID(), tool: 'log_learning' }
      );
    }
  };

  test('returns newest first with defaults', async () => {
    const repository = fixtureRepository();
    await seedLogs(repository);
    const result = await callTool(repository, 'search_learning_logs', {});
    assert.ok(!result.isError);
    const { logs, scanTruncated, nextCursor } = result.structuredContent;
    assert.equal(logs.length, 3);
    assert.ok(logs[0].note.startsWith('Waves'));
    assert.equal(scanTruncated, false);
    assert.equal(nextCursor, null);
  });

  test('cursor continues a limited free-text search into older notes', async () => {
    const repository = fixtureRepository();
    await seedLogs(repository);

    const first = await callTool(repository, 'search_learning_logs', {
      query: 'projection',
      limit: 1,
    });
    assert.ok(!first.isError);
    assert.equal(first.structuredContent.logs.length, 1);
    assert.ok(first.structuredContent.logs[0].note.startsWith('Waves'));
    assert.ok(first.structuredContent.nextCursor, 'expected a continuation cursor');

    const second = await callTool(repository, 'search_learning_logs', {
      query: 'projection',
      limit: 1,
      cursor: first.structuredContent.nextCursor,
    });
    assert.ok(!second.isError);
    assert.equal(second.structuredContent.logs.length, 1);
    assert.ok(second.structuredContent.logs[0].note.startsWith('Dot product'));
  });

  test('limit outside 1..100 is rejected by input validation', async () => {
    const result = await callTool(fixtureRepository(), 'search_learning_logs', { limit: 0 });
    assert.equal(result.isError, true);
  });
});

describe('error mapping', () => {
  test('repository infrastructure failure maps to DEPENDENCY_UNAVAILABLE', async () => {
    const repository = {
      getState: async () => {
        throw new AppError(ERROR_CODES.DEPENDENCY_UNAVAILABLE, 'Firestore is unavailable.');
      },
      searchLearningLogs: async () => {
        throw new AppError(ERROR_CODES.DEPENDENCY_UNAVAILABLE, 'Firestore is unavailable.');
      },
    };
    const result = await callTool(repository, 'get_today', {});
    assert.equal(errorPayload(result).code, 'DEPENDENCY_UNAVAILABLE');
  });

  test('unexpected repository errors are sanitized to INTERNAL', async () => {
    const repository = {
      getState: async () => {
        throw new Error('boom with secret Bearer abc123 inside');
      },
    };
    const result = await callTool(repository, 'get_today', {});
    const payload = errorPayload(result);
    assert.equal(payload.code, 'INTERNAL');
    assert.ok(!payload.message.includes('Bearer'));
    assert.ok(!payload.message.includes('boom'));
  });
});
