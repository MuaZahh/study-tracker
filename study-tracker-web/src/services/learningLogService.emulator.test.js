// Firestore Emulator tests for the learning log service. Run inside:
//   npx firebase-tools emulators:exec --only firestore --project demo-study-tracker \
//     "npm run test:web-emulator"
/* global process */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST;

if (!emulatorAddress) {
  test('learning log emulator suite', { skip: 'FIRESTORE_EMULATOR_HOST is not set; refusing to run outside the emulator' }, () => {});
} else {
  const { initializeApp } = await import('firebase/app');
  const { getFirestore, connectFirestoreEmulator, collection, getDocs, deleteDoc, terminate } = await import('firebase/firestore');
  const { createLearningLogService, validateLearningLogInput } = await import('./learningLogService.js');
  const { StudyDomainError } = await import('../domain/studyDomain.js');

  const [host, portText] = emulatorAddress.split(':');
  const projectId = process.env.GCLOUD_PROJECT ?? 'demo-study-tracker';
  const app = initializeApp({ projectId, apiKey: 'demo-emulator-only' }, 'learning-log-tests');
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(portText));

  // The deployed Firestore rules only allow the single real user document, so
  // web-SDK tests must exercise exactly that path (Admin SDK suites elsewhere
  // bypass rules with their own isolated user IDs).
  const userId = 'default-user';
  const service = createLearningLogService(db, userId);

  const wipeLearningLogs = async () => {
    const existing = await getDocs(collection(db, 'userData', userId, 'learningLogs'));
    await Promise.all(existing.docs.map(logDoc => deleteDoc(logDoc.ref)));
  };

  const subjects = [
    {
      id: 1712345,
      name: 'Physics',
      level: 'A2',
      chapters: [{ id: 555, name: 'Vectors', topicalsCompleted: false }],
      pastPapers: [],
      studySessions: []
    }
  ];

  const waitForSnapshot = (predicate, { pageSize = 100, timeoutMs = 5000 } = {}) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        unsubscribe();
        reject(new Error('timed out waiting for learning log snapshot'));
      }, timeoutMs);
      const unsubscribe = service.subscribeToLearningLogs({
        pageSize,
        onData: (payload) => {
          if (predicate(payload)) {
            clearTimeout(timer);
            unsubscribe();
            resolve(payload);
          }
        },
        onError: (error) => {
          clearTimeout(timer);
          unsubscribe();
          reject(error);
        }
      });
    });

  describe('learning log service against the Firestore emulator', () => {
    before(wipeLearningLogs);
    after(async () => {
      await terminate(db);
    });

    test('validation rejects empty and oversized notes, unknown subjects, and foreign chapters', () => {
      assert.throws(
        () => validateLearningLogInput({ subjects, subject: 'Physics', note: '   ' }),
        (error) => error instanceof StudyDomainError && error.code === 'INVALID_ARGUMENT'
      );
      assert.throws(
        () => validateLearningLogInput({ subjects, subject: 'Physics', note: 'x'.repeat(5001) }),
        (error) => error.code === 'INVALID_ARGUMENT'
      );
      assert.throws(
        () => validateLearningLogInput({ subjects, subject: 'History', note: 'valid note' }),
        (error) => error.code === 'NOT_FOUND'
      );
      assert.throws(
        () => validateLearningLogInput({ subjects, subject: 'Physics', chapter: 'Optics', note: 'valid note' }),
        (error) => error.code === 'NOT_FOUND'
      );
      assert.throws(
        () => validateLearningLogInput({ subjects, subject: 'Physics', note: 'ok', source: 'x'.repeat(501) }),
        (error) => error.code === 'INVALID_ARGUMENT'
      );
    });

    test('create, realtime list (newest first), update, and delete', async () => {
      const firstId = await service.createLearningLog({
        subjects,
        subject: 'Physics',
        chapter: 'Vectors',
        note: 'Dot product measures projection.',
        source: 'Textbook ch. 3',
        learnedAt: new Date('2026-07-14T09:00:00Z')
      });
      const secondId = await service.createLearningLog({
        subjects,
        subject: 1712345,
        note: 'Cross product is anti-commutative.',
        learnedAt: new Date('2026-07-15T09:00:00Z')
      });

      const { logs } = await waitForSnapshot(({ logs: current }) => current.length === 2);
      assert.deepEqual(logs.map(log => log.id), [secondId, firstId], 'newest first');
      assert.equal(logs[1].chapterName, 'Vectors');
      assert.equal(logs[1].createdBy, 'web');
      assert.equal(logs[0].chapterId, null);

      await service.updateLearningLog(firstId, {
        subjects,
        note: 'Dot product measures projection onto a unit vector.',
        source: ''
      });
      const { logs: afterUpdate } = await waitForSnapshot(({ logs: current }) =>
        current.some(log => log.id === firstId && log.note.includes('unit vector'))
      );
      const updated = afterUpdate.find(log => log.id === firstId);
      assert.equal(updated.source, null);
      assert.equal(updated.createdBy, 'web', 'creator metadata unchanged');

      await service.deleteLearningLog(firstId);
      await waitForSnapshot(({ logs: current }) => current.length === 1);

      const remaining = await getDocs(collection(db, 'userData', userId, 'learningLogs'));
      assert.equal(remaining.size, 1);
    });

    test('update of a missing log fails with NOT_FOUND', async () => {
      await assert.rejects(
        service.updateLearningLog('missing-log-id', { subjects, note: 'anything' }),
        (error) => error.code === 'NOT_FOUND'
      );
    });
  });
}
