// Repository contract tests. The same suite runs against the in-memory
// implementation (always) and the Firestore implementation (only when
// FIRESTORE_EMULATOR_HOST is set — production is never touched).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createInMemoryStudyRepository } from '../src/repositories/studyRepository.js';
import {
  buildFixtureUserData,
  DISMISSED_MARKER,
  FIXTURE_TODAY,
  WAVES_CHAPTER_ID,
} from './fixtures/userData.js';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;

const key = () => `key-${randomUUID()}`;

/** @returns harness: repository + persisted-side-record readers. */
async function createInMemoryHarness() {
  const repository = createInMemoryStudyRepository({ initialState: buildFixtureUserData() });
  return {
    repository,
    listBackups: async () => repository.inspect().backups,
    listSuccessAudit: async () =>
      repository.inspect().audit.filter((entry) => entry.status === 'success'),
  };
}

async function createFirestoreHarness() {
  const { getDb } = await import('../src/firebaseAdmin.js');
  const { createFirestoreStudyRepository } = await import(
    '../src/repositories/firestoreStudyRepository.js'
  );
  const db = getDb({ googleCloudProject: process.env.GCLOUD_PROJECT ?? 'demo-study-tracker' });
  const userId = `test-user-${randomUUID()}`;
  const userRef = db.collection('userData').doc(userId);
  await userRef.set(buildFixtureUserData());
  const repository = createFirestoreStudyRepository({ db, userId });
  return {
    repository,
    listBackups: async () =>
      (await userRef.collection('backups').get()).docs.map((doc) => doc.data()),
    listSuccessAudit: async () =>
      (await userRef.collection('mcpAudit').where('status', '==', 'success').get()).docs.map(
        (doc) => doc.data()
      ),
  };
}

const implementations = [{ name: 'in-memory', createHarness: createInMemoryHarness }];
if (EMULATOR_HOST) {
  implementations.push({ name: 'firestore (emulator)', createHarness: createFirestoreHarness });
} else {
  test('firestore contract variant skipped (FIRESTORE_EMULATOR_HOST not set)', { skip: true }, () => {});
}

for (const { name, createHarness } of implementations) {
  describe(`study repository contract: ${name}`, () => {
    test('getState returns normalized state, dataVersion, and asOf', async () => {
      const { repository } = await createHarness();
      const { state, dataVersion, asOf } = await repository.getState();
      assert.equal(dataVersion, 3);
      assert.equal(state.subjects.length, 2);
      assert.equal(state.subjects[0].name, 'Physics');
      assert.deepEqual(state.dismissedRevisions, [DISMISSED_MARKER]);
      assert.ok(!Number.isNaN(Date.parse(asOf)));
    });

    test('executeCommand requires context.idempotencyKey', async () => {
      const { repository } = await createHarness();
      await assert.rejects(
        repository.executeCommand({ type: 'subject.add', id: 's1', name: 'Biology' }, {}),
        (error) => error.code === 'INVALID_ARGUMENT'
      );
    });

    test('executeCommand applies a command and increments dataVersion', async () => {
      const { repository } = await createHarness();
      const result = await repository.executeCommand(
        { type: 'subject.add', id: 'new-subject', name: 'Biology', level: 'A2' },
        { idempotencyKey: key() }
      );
      assert.equal(result.changed, true);
      assert.equal(result.dataVersion, 4);
      const { state } = await repository.getState();
      assert.equal(state.subjects.length, 3);
      assert.equal(state.lastUpdatedBy, 'poke-mcp');
    });

    test('replaying the same key and input returns the stored result without re-applying', async () => {
      const { repository } = await createHarness();
      const idempotencyKey = key();
      const command = { type: 'subject.add', id: 'replay-subject', name: 'Economics', level: 'A1' };
      const first = await repository.executeCommand(command, { idempotencyKey });
      const second = await repository.executeCommand(command, { idempotencyKey });
      assert.deepEqual(second, first);
      const { state, dataVersion } = await repository.getState();
      assert.equal(dataVersion, 4);
      assert.equal(state.subjects.filter((subject) => subject.name === 'Economics').length, 1);
    });

    test('reusing a key with different input throws CONFLICT', async () => {
      const { repository } = await createHarness();
      const idempotencyKey = key();
      await repository.executeCommand(
        { type: 'subject.add', id: 'sub-a', name: 'History', level: 'A1' },
        { idempotencyKey }
      );
      await assert.rejects(
        repository.executeCommand(
          { type: 'subject.add', id: 'sub-b', name: 'Geography', level: 'A1' },
          { idempotencyKey }
        ),
        (error) => error.code === 'CONFLICT'
      );
    });

    test('unchanged setter returns changed:false without version bump, backup, or audit', async () => {
      const { repository, listBackups, listSuccessAudit } = await createHarness();
      // Mechanics is already topicalsCompleted: true in the fixture.
      const result = await repository.executeCommand(
        { type: 'chapter.setCompleted', subject: 1, chapter: 11, completed: true },
        { idempotencyKey: key() }
      );
      assert.equal(result.changed, false);
      assert.equal(result.dataVersion, 3);
      assert.equal((await repository.getState()).dataVersion, 3);
      assert.deepEqual(await listBackups(), []);
      assert.deepEqual(await listSuccessAudit(), []);
    });

    test('domain errors pass through with stable codes', async () => {
      const { repository } = await createHarness();
      await assert.rejects(
        repository.executeCommand(
          { type: 'chapter.add', subject: 'No Such Subject', id: 'c1', name: 'X' },
          { idempotencyKey: key() }
        ),
        (error) => error.code === 'NOT_FOUND'
      );
      await assert.rejects(
        repository.executeCommand(
          { type: 'subject.add', id: 'dup', name: 'physics', level: 'A2' },
          { idempotencyKey: key() }
        ),
        (error) => error.code === 'ALREADY_EXISTS'
      );
    });

    test('subject.delete writes an atomic pre-change backup in the web schema', async () => {
      const { repository, listBackups } = await createHarness();
      const result = await repository.executeCommand(
        { type: 'subject.delete', subject: 'Physics' },
        { idempotencyKey: key() }
      );
      assert.equal(result.changed, true);
      assert.equal(result.dataVersion, 4);

      const backups = await listBackups();
      assert.equal(backups.length, 1);
      const backup = backups[0];
      assert.match(backup.id, /^backup_\d+$/);
      assert.equal(backup.backupType, 'change');
      assert.equal(backup.action, 'delete-subject');
      assert.equal(backup.target, 'Physics');
      assert.equal(typeof backup.name, 'string');
      assert.equal(typeof backup.description, 'string');
      assert.ok(!Number.isNaN(Date.parse(backup.timestamp)));
      // Pre-change data: both subjects, including the one being deleted.
      assert.equal(backup.data.subjects.length, 2);
      assert.deepEqual(backup.data.dismissedRevisions, [DISMISSED_MARKER]);
      assert.deepEqual(backup.metadata, {
        subjectCount: 2,
        totalChapters: 3,
        totalStudySessions: 2,
      });
      assert.ok(backup.createdAt);

      // Dismissal markers of deleted sessions are removed with the subject.
      const { state } = await repository.getState();
      assert.deepEqual(state.dismissedRevisions, []);
      assert.equal(state.subjects.length, 1);
    });

    test('STATE_TOO_LARGE rejects oversized states without writing', async () => {
      const { repository, listBackups } = await createHarness();
      await assert.rejects(
        repository.executeCommand(
          { type: 'subject.add', id: 'huge', name: `Huge ${'x'.repeat(900_000)}`, level: 'A1' },
          { idempotencyKey: key() }
        ),
        (error) => error.code === 'STATE_TOO_LARGE'
      );
      const { state, dataVersion } = await repository.getState();
      assert.equal(dataVersion, 3);
      assert.equal(state.subjects.length, 2);
      assert.deepEqual(await listBackups(), []);
    });

    describe('learning logs', () => {
      test('create resolves subject and chapter and returns the record', async () => {
        const { repository } = await createHarness();
        const result = await repository.createLearningLog(
          { subject: 'Physics', chapter: 'Waves', note: 'Standing waves form at fixed ends.' },
          { idempotencyKey: key() }
        );
        assert.equal(result.changed, true);
        const { log } = result;
        assert.equal(log.subjectId, 1);
        assert.equal(log.subjectName, 'Physics');
        assert.equal(log.chapterId, WAVES_CHAPTER_ID);
        assert.equal(log.chapterName, 'Waves');
        assert.equal(log.source, null);
        assert.equal(log.createdBy, 'poke-mcp');
        assert.ok(!Number.isNaN(Date.parse(log.learnedAt)));
      });

      test('create requires an idempotency key and validates inputs', async () => {
        const { repository } = await createHarness();
        await assert.rejects(
          repository.createLearningLog({ subject: 'Physics', note: 'x' }, {}),
          (error) => error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(
          repository.createLearningLog(
            { subject: 'Physics', note: '   ' },
            { idempotencyKey: key() }
          ),
          (error) => error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(
          repository.createLearningLog(
            { subject: 'Physics', note: 'y'.repeat(5001) },
            { idempotencyKey: key() }
          ),
          (error) => error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(
          repository.createLearningLog(
            { subject: 'Physics', note: 'ok', source: 's'.repeat(501) },
            { idempotencyKey: key() }
          ),
          (error) => error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(
          repository.createLearningLog(
            { subject: 'Astronomy', note: 'ok' },
            { idempotencyKey: key() }
          ),
          (error) => error.code === 'NOT_FOUND'
        );
      });

      test('create replay returns the same log without duplicating it', async () => {
        const { repository } = await createHarness();
        const idempotencyKey = key();
        const input = { subject: 'Physics', note: 'Replayed note' };
        const first = await repository.createLearningLog(input, { idempotencyKey });
        const second = await repository.createLearningLog(input, { idempotencyKey });
        assert.equal(second.log.id, first.log.id);
        const { logs } = await repository.searchLearningLogs({ query: 'Replayed note' });
        assert.equal(logs.length, 1);
      });

      test('update patches allowed fields only and detects no-ops', async () => {
        const { repository } = await createHarness();
        const { log } = await repository.createLearningLog(
          { subject: 'Physics', chapter: 'Mechanics', note: 'Original', learnedAt: FIXTURE_TODAY },
          { idempotencyKey: key() }
        );

        await assert.rejects(
          repository.updateLearningLog(log.id, { createdBy: 'web' }, { idempotencyKey: key() }),
          (error) => error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(
          repository.updateLearningLog('missing-id', { note: 'x' }, { idempotencyKey: key() }),
          (error) => error.code === 'NOT_FOUND'
        );

        const unchanged = await repository.updateLearningLog(
          log.id,
          { note: 'Original' },
          { idempotencyKey: key() }
        );
        assert.equal(unchanged.changed, false);

        const updated = await repository.updateLearningLog(
          log.id,
          { note: 'Edited', chapter: 'Waves', source: 'Textbook' },
          { idempotencyKey: key() }
        );
        assert.equal(updated.changed, true);
        assert.equal(updated.log.note, 'Edited');
        assert.equal(updated.log.chapterId, WAVES_CHAPTER_ID);
        assert.equal(updated.log.source, 'Textbook');
        assert.equal(updated.log.createdBy, 'poke-mcp');
        assert.equal(updated.log.createdAt, log.createdAt);
      });

      test('delete returns the prior record; deleting again is NOT_FOUND', async () => {
        const { repository } = await createHarness();
        const { log } = await repository.createLearningLog(
          { subject: 'Chemistry', note: 'Esters smell fruity.' },
          { idempotencyKey: key() }
        );
        const deleted = await repository.deleteLearningLog(log.id, { idempotencyKey: key() });
        assert.equal(deleted.deleted, true);
        assert.equal(deleted.log.id, log.id);
        assert.equal(deleted.log.note, 'Esters smell fruity.');
        await assert.rejects(
          repository.deleteLearningLog(log.id, { idempotencyKey: key() }),
          (error) => error.code === 'NOT_FOUND'
        );
      });

      test('search filters by subject and free text, and validates arguments', async () => {
        const { repository } = await createHarness();
        await repository.createLearningLog(
          { subject: 'Physics', note: 'Momentum is conserved.', learnedAt: '2026-07-10' },
          { idempotencyKey: key() }
        );
        await repository.createLearningLog(
          { subject: 'Chemistry', note: 'Momentum does not apply here.', learnedAt: '2026-07-11' },
          { idempotencyKey: key() }
        );
        await repository.createLearningLog(
          { subject: 'Physics', note: 'Waves interfere.', learnedAt: '2026-07-12' },
          { idempotencyKey: key() }
        );

        const bySubject = await repository.searchLearningLogs({ subject: 'Physics' });
        assert.equal(bySubject.logs.length, 2);
        assert.equal(bySubject.scanTruncated, false);
        assert.equal(bySubject.nextCursor, null);
        // Newest first.
        assert.equal(bySubject.logs[0].note, 'Waves interfere.');

        const byQuery = await repository.searchLearningLogs({ query: 'MOMENTUM' });
        assert.equal(byQuery.logs.length, 2);

        const byBoth = await repository.searchLearningLogs({ subject: 1, query: 'momentum' });
        assert.equal(byBoth.logs.length, 1);

        const byRange = await repository.searchLearningLogs({
          learnedAfter: '2026-07-11',
          learnedBefore: '2026-07-11',
        });
        assert.equal(byRange.logs.length, 1);
        assert.equal(byRange.logs[0].subjectName, 'Chemistry');

        await assert.rejects(repository.searchLearningLogs({ limit: 0 }), (error) =>
          error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(repository.searchLearningLogs({ limit: 101 }), (error) =>
          error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(repository.searchLearningLogs({ chapter: 'Waves' }), (error) =>
          error.code === 'INVALID_ARGUMENT'
        );
        await assert.rejects(repository.searchLearningLogs({ cursor: '!!!' }), (error) =>
          error.code === 'INVALID_ARGUMENT'
        );
      });
    });
  });
}
