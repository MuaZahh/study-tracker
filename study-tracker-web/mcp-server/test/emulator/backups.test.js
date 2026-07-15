// Pre-change backup atomicity against the running Firestore emulator.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmulatorHarness, uniqueKey } from './setup.js';
import {
  buildFixtureUserData,
  FIXTURE_TODAY,
  WAVES_CHAPTER_ID,
} from '../fixtures/userData.js';

test('session.delete writes a pre-change backup atomically with the mutation', async () => {
  const { repository, listBackups } = await createEmulatorHarness();

  const result = await repository.executeCommand(
    { type: 'session.delete', subject: 1, sessionId: 1001 },
    { idempotencyKey: uniqueKey() }
  );
  assert.equal(result.changed, true);

  const backups = await listBackups();
  assert.equal(backups.length, 1);
  const backup = backups[0];
  assert.equal(backup.action, 'delete-study-session');
  assert.equal(backup.backupType, 'change');
  // Backup captures the PRE-delete state including the deleted session.
  const physics = backup.data.subjects.find((subject) => subject.id === 1);
  assert.ok(physics.studySessions.some((session) => session.id === 1001));
  assert.ok(backup.createdAt);
});

test('chapter.delete with deleteRelatedSessions and bulk overdue completion create backups', async () => {
  const { repository, listBackups } = await createEmulatorHarness();

  await repository.executeCommand(
    {
      type: 'chapter.delete',
      subject: 1,
      chapter: WAVES_CHAPTER_ID,
      deleteRelatedSessions: true,
    },
    { idempotencyKey: uniqueKey() }
  );
  await repository.executeCommand(
    { type: 'revision.completeOverdue', subject: 1, today: FIXTURE_TODAY },
    { idempotencyKey: uniqueKey() }
  );

  const backups = await listBackups();
  const actions = backups.map((backup) => backup.action).sort();
  assert.deepEqual(actions, ['complete-overdue-revisions', 'delete-chapter']);
});

test('a command failing AFTER reads leaves no partial write (transaction atomicity)', async () => {
  // Seed a state just below the reject threshold, then push it over the
  // limit: STATE_TOO_LARGE is thrown after reads/staged writes, so the
  // aborted transaction must leave user doc, backups, audit, and
  // idempotency completely untouched.
  const nearLimit = buildFixtureUserData();
  nearLimit.subjects.push({
    id: 'filler',
    name: 'Filler',
    level: 'A1',
    chapters: [{ id: 'filler-ch', name: 'x'.repeat(845_000), topicalsCompleted: false }],
    pastPapers: [],
    studySessions: [],
  });
  const { repository, getUserDoc, listBackups, listAudit, listIdempotency } =
    await createEmulatorHarness({ initialData: nearLimit });

  await assert.rejects(
    repository.executeCommand(
      { type: 'subject.add', id: 'overflow', name: `Overflow ${'y'.repeat(20_000)}`, level: 'A1' },
      { idempotencyKey: uniqueKey() }
    ),
    (error) => error.code === 'STATE_TOO_LARGE'
  );

  const doc = await getUserDoc();
  assert.equal(doc.dataVersion, 3);
  assert.ok(!doc.subjects.some((subject) => subject.id === 'overflow'));
  assert.deepEqual(await listBackups(), []);
  assert.deepEqual(await listIdempotency(), []);
  // Only the sanitized post-failure error audit may exist — never a success.
  const audit = await listAudit();
  assert.ok(audit.every((entry) => entry.status === 'error'));
});
