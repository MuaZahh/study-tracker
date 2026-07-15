// Idempotency semantics against the running Firestore emulator (spec 5.5).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmulatorHarness, uniqueKey } from './setup.js';
import { FIXTURE_TODAY } from '../fixtures/userData.js';

test('replaying session.add with the same key and input returns the stored result without a duplicate apply', async () => {
  const { repository, getUserDoc, listIdempotency } = await createEmulatorHarness();
  const idempotencyKey = uniqueKey();
  const command = {
    type: 'session.add',
    subject: 1,
    chapter: 'Waves',
    studyDate: FIXTURE_TODAY,
    id: 'replayed-session',
  };

  const first = await repository.executeCommand(command, { idempotencyKey });
  const second = await repository.executeCommand(command, { idempotencyKey });

  assert.equal(first.changed, true);
  assert.equal(first.dataVersion, 4);
  assert.deepEqual(second, first);

  // Exactly ONE session exists; the replay applied nothing.
  const doc = await getUserDoc();
  assert.equal(doc.dataVersion, 4);
  const physics = doc.subjects.find((subject) => subject.id === 1);
  const matching = physics.studySessions.filter((session) => session.id === 'replayed-session');
  assert.equal(matching.length, 1);

  // The stored idempotency record has the spec 5.5 shape.
  const records = await listIdempotency();
  assert.equal(records.length, 1);
  const record = records[0];
  assert.match(record.keyHash, /^[0-9a-f]{64}$/);
  assert.match(record.inputHash, /^[0-9a-f]{64}$/);
  assert.equal(record.tool, 'executeCommand');
  assert.equal(record.result.sessionId, 'replayed-session');
  assert.ok(record.createdAt);
  const ttlMs = record.expiresAt.toMillis() - record.createdAt.toMillis();
  assert.ok(ttlMs > 47 * 60 * 60 * 1000 && ttlMs < 49 * 60 * 60 * 1000);
});

test('reusing an idempotency key with different input throws CONFLICT and applies nothing', async () => {
  const { repository, getUserDoc } = await createEmulatorHarness();
  const idempotencyKey = uniqueKey();

  await repository.executeCommand(
    { type: 'subject.add', id: 'first-intent', name: 'Statistics', level: 'A2' },
    { idempotencyKey }
  );

  await assert.rejects(
    repository.executeCommand(
      { type: 'subject.add', id: 'second-intent', name: 'Sociology', level: 'A1' },
      { idempotencyKey }
    ),
    (error) => error.code === 'CONFLICT'
  );

  const doc = await getUserDoc();
  assert.equal(doc.dataVersion, 4);
  assert.ok(!doc.subjects.some((subject) => subject.id === 'second-intent'));
});

test('idempotency applies to learning-log mutations too', async () => {
  const { repository, listLearningLogs } = await createEmulatorHarness();
  const idempotencyKey = uniqueKey();
  const input = { subject: 'Chemistry', note: 'Idempotent learning note' };

  const first = await repository.createLearningLog(input, { idempotencyKey });
  const second = await repository.createLearningLog(input, { idempotencyKey });
  assert.equal(second.log.id, first.log.id);
  assert.equal((await listLearningLogs()).length, 1);

  await assert.rejects(
    repository.createLearningLog({ subject: 'Chemistry', note: 'Different note' }, { idempotencyKey }),
    (error) => error.code === 'CONFLICT'
  );
});
