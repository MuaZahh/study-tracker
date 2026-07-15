// Audit-record behavior against the running Firestore emulator (spec 5.4).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmulatorHarness, uniqueKey } from './setup.js';

test('success audits are sanitized: no Bearer material, long notes truncated', async () => {
  const { repository, listAudit } = await createEmulatorHarness();
  const secretNote = `Bearer super-secret-key-123 ${'lorem ipsum '.repeat(40)}`;

  await repository.createLearningLog(
    { subject: 'Physics', note: secretNote },
    {
      idempotencyKey: uniqueKey(),
      pokeUserId: 'poke-user-9',
      requestId: 'req-123',
      tool: 'log_learning',
    }
  );

  const audit = await listAudit();
  assert.equal(audit.length, 1);
  const entry = audit[0];
  assert.equal(entry.status, 'success');
  assert.equal(entry.tool, 'log_learning');
  assert.equal(entry.pokeUserId, 'poke-user-9');
  assert.equal(entry.requestId, 'req-123');

  const serialized = JSON.stringify(entry);
  assert.ok(!/Bearer/i.test(serialized), 'audit must not contain Bearer material');
  // Notes are truncated to 100 chars (plus ellipsis) in summaries.
  assert.ok(entry.argumentsSummary.note.length <= 101);
  assert.ok(entry.resultSummary.log.note.length <= 101);
});

test('failed mutations write a sanitized error audit outside the transaction', async () => {
  const { repository, listAudit } = await createEmulatorHarness();

  await assert.rejects(
    repository.executeCommand(
      { type: 'subject.delete', subject: 'No Such Subject' },
      { idempotencyKey: uniqueKey(), requestId: 'req-err-1' }
    ),
    (error) => error.code === 'NOT_FOUND'
  );

  const audit = await listAudit();
  assert.equal(audit.length, 1);
  const entry = audit[0];
  assert.equal(entry.status, 'error');
  assert.equal(entry.requestId, 'req-err-1');
  assert.equal(entry.resultSummary.code, 'NOT_FOUND');
  assert.ok(!entry.resultSummary.message.includes('\n    at '), 'no stack traces in audits');
  assert.ok(!/Bearer/i.test(JSON.stringify(entry)));
});

test('unchanged setters write no mutation audit', async () => {
  const { repository, listAudit } = await createEmulatorHarness();

  const result = await repository.executeCommand(
    { type: 'chapter.setCompleted', subject: 1, chapter: 11, completed: true },
    { idempotencyKey: uniqueKey() }
  );
  assert.equal(result.changed, false);
  assert.deepEqual(await listAudit(), []);
});
