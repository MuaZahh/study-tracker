// Learning-log CRUD and bounded-scan search semantics against the running
// Firestore emulator (spec 5.3): max 500 candidates scanned per call,
// scanTruncated + opaque nextCursor resume the scan for older matches.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { createEmulatorHarness, db, uniqueKey } from './setup.js';

const TOTAL_LOGS = 505;
const BASE_MS = Date.parse('2026-01-01T00:00:00.000Z');

/** Seed logs directly (newest = highest index); index 0 holds the needle. */
async function seedManyLogs(userId) {
  const collection = db.collection('userData').doc(userId).collection('learningLogs');
  const chunkSize = 400;
  for (let start = 0; start < TOTAL_LOGS; start += chunkSize) {
    const batch = db.batch();
    for (let i = start; i < Math.min(start + chunkSize, TOTAL_LOGS); i += 1) {
      const id = `seeded-${String(i).padStart(4, '0')}`;
      batch.set(collection.doc(id), {
        id,
        subjectId: 1,
        subjectName: 'Physics',
        chapterId: null,
        chapterName: null,
        note: i === 0 ? 'the hidden NEEDLE fact from months ago' : `routine note number ${i}`,
        source: null,
        learnedAt: Timestamp.fromMillis(BASE_MS + i * 60_000),
        createdAt: Timestamp.fromMillis(BASE_MS + i * 60_000),
        updatedAt: Timestamp.fromMillis(BASE_MS + i * 60_000),
        createdBy: 'poke-mcp',
      });
    }
    await batch.commit();
  }
}

test('a match older than the first 500-candidate page is reachable via cursor', async () => {
  const { repository, userId } = await createEmulatorHarness();
  await seedManyLogs(userId);

  const firstPage = await repository.searchLearningLogs({ query: 'needle' });
  assert.equal(firstPage.logs.length, 0, 'needle is older than the first scan window');
  assert.equal(firstPage.scanTruncated, true);
  assert.notEqual(firstPage.nextCursor, null);

  const secondPage = await repository.searchLearningLogs({
    query: 'needle',
    cursor: firstPage.nextCursor,
  });
  assert.equal(secondPage.logs.length, 1);
  assert.equal(secondPage.logs[0].id, 'seeded-0000');
  assert.equal(secondPage.scanTruncated, false);
  assert.equal(secondPage.nextCursor, null);
});

test('limit pagination stops the scan early and resumes exactly after the cursor', async () => {
  const { repository, userId } = await createEmulatorHarness();
  await seedManyLogs(userId);

  const pageOne = await repository.searchLearningLogs({ limit: 2 });
  assert.deepEqual(
    pageOne.logs.map((log) => log.id),
    ['seeded-0504', 'seeded-0503']
  );
  assert.notEqual(pageOne.nextCursor, null);

  const pageTwo = await repository.searchLearningLogs({ limit: 2, cursor: pageOne.nextCursor });
  assert.deepEqual(
    pageTwo.logs.map((log) => log.id),
    ['seeded-0502', 'seeded-0501']
  );
});

test('full CRUD round trip persists spec 5.3 documents', async () => {
  const { repository, listLearningLogs, listAudit } = await createEmulatorHarness();

  const { log } = await repository.createLearningLog(
    {
      subject: 'Physics',
      chapter: 'Waves',
      note: 'Interference patterns need coherent sources.',
      source: 'Lesson 12',
      learnedAt: '2026-07-14',
    },
    { idempotencyKey: uniqueKey() }
  );

  const stored = (await listLearningLogs())[0];
  assert.equal(stored.id, log.id);
  assert.equal(stored.subjectName, 'Physics');
  assert.equal(stored.chapterName, 'Waves');
  assert.equal(stored.createdBy, 'poke-mcp');
  assert.ok(stored.learnedAt instanceof Timestamp);

  const updated = await repository.updateLearningLog(
    log.id,
    { note: 'Interference needs coherence.', chapter: null },
    { idempotencyKey: uniqueKey() }
  );
  assert.equal(updated.log.chapterId, null);
  assert.equal(updated.log.createdAt, log.createdAt, 'creator metadata never changes');

  const deleted = await repository.deleteLearningLog(log.id, { idempotencyKey: uniqueKey() });
  assert.equal(deleted.log.note, 'Interference needs coherence.');
  assert.deepEqual(await listLearningLogs(), []);

  // Delete audits include the prior record.
  const deleteAudit = (await listAudit()).find((entry) => entry.tool === 'deleteLearningLog');
  assert.ok(deleteAudit);
  assert.equal(deleteAudit.resultSummary.log.id, log.id);
});

test('an unchanged update returns changed:false without audit, write, or version bump', async () => {
  const { repository, listAudit, listLearningLogs, getUserDoc } = await createEmulatorHarness();

  const { log } = await repository.createLearningLog(
    { subject: 'Chemistry', note: 'Same note' },
    { idempotencyKey: uniqueKey() }
  );
  const storedBefore = (await listLearningLogs())[0];

  const result = await repository.updateLearningLog(
    log.id,
    { note: 'Same note' },
    { idempotencyKey: uniqueKey() }
  );
  assert.equal(result.changed, false);

  const storedAfter = (await listLearningLogs())[0];
  assert.ok(storedAfter.updatedAt.isEqual(storedBefore.updatedAt), 'document not rewritten');
  assert.equal((await getUserDoc()).dataVersion, 3, 'learning logs never bump dataVersion');
  const successAudits = (await listAudit()).filter((entry) => entry.status === 'success');
  assert.equal(successAudits.length, 1, 'only the create wrote a mutation audit');
});
