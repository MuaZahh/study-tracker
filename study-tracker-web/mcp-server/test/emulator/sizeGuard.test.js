// State size-guard thresholds against the running Firestore emulator (spec 5.1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCapturingLogger, createEmulatorHarness, uniqueKey } from './setup.js';
import { buildFixtureUserData } from '../fixtures/userData.js';

const withFiller = (bytes) => {
  const data = buildFixtureUserData();
  data.subjects.push({
    id: 'filler',
    name: 'Filler',
    level: 'A1',
    chapters: [{ id: 'filler-ch', name: 'x'.repeat(bytes), topicalsCompleted: false }],
    pastPapers: [],
    studySessions: [],
  });
  return data;
};

test('writes between 750k and 850k bytes succeed but log a warning', async () => {
  const logger = createCapturingLogger();
  const { repository } = await createEmulatorHarness({
    initialData: withFiller(760_000),
    logger,
  });

  const result = await repository.executeCommand(
    { type: 'subject.add', id: 'warn-subject', name: 'Warned', level: 'A1' },
    { idempotencyKey: uniqueKey() }
  );
  assert.equal(result.changed, true);
  assert.equal(result.dataVersion, 4);

  const warnings = logger.entries.filter(
    (entry) => entry.level === 'warn' && entry.message.includes('size limit')
  );
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].fields.bytes >= 750_000);
  assert.ok(warnings[0].fields.bytes < 850_000);
});

test('writes at or above 850k bytes are rejected with STATE_TOO_LARGE and nothing is written', async () => {
  const logger = createCapturingLogger();
  const { repository, getUserDoc } = await createEmulatorHarness({
    initialData: withFiller(852_000),
    logger,
  });

  await assert.rejects(
    repository.executeCommand(
      { type: 'subject.add', id: 'reject-subject', name: 'Rejected', level: 'A1' },
      { idempotencyKey: uniqueKey() }
    ),
    (error) => error.code === 'STATE_TOO_LARGE'
  );

  const doc = await getUserDoc();
  assert.equal(doc.dataVersion, 3);
  assert.ok(!doc.subjects.some((subject) => subject.id === 'reject-subject'));
});
