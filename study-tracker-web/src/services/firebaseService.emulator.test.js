// Firestore Emulator integration tests for the transactional persistence layer.
// Run inside the emulator wrapper so no production access is possible:
//   npx firebase-tools emulators:exec --only firestore --project demo-study-tracker \
//     "npm run test:web-emulator"
/* global process */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST;

if (!emulatorAddress) {
  test('firestore emulator suite', { skip: 'FIRESTORE_EMULATOR_HOST is not set; refusing to run outside the emulator' }, () => {});
} else {
  const { initializeApp } = await import('firebase/app');
  const { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, collection, getDocs, terminate } =
    await import('firebase/firestore');
  const { createStudyDataService } = await import('./firebaseService.js');

  const [host, portText] = emulatorAddress.split(':');
  const projectId = process.env.GCLOUD_PROJECT ?? 'demo-study-tracker';
  assert.ok(projectId.startsWith('demo-'), `expected a demo-... project, got ${projectId}`);

  const app = initializeApp({ projectId, apiKey: 'demo-emulator-only' }, 'emulator-tests');
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(portText));
  const service = createStudyDataService(db);

  const userDocRef = doc(db, 'userData', 'default-user');

  const seedFixture = async () => {
    await setDoc(userDocRef, {
      subjects: [
        {
          id: 1712345,
          name: 'Physics',
          level: 'A2',
          chapters: [{ id: 555, name: 'Vectors', topicalsCompleted: false }],
          pastPapers: [],
          studySessions: []
        }
      ],
      dismissedRevisions: [],
      schemaVersion: 1,
      dataVersion: 0
    });
  };

  describe('transactional persistence against the Firestore emulator', () => {
    before(seedFixture);
    after(async () => {
      await terminate(db);
    });

    test('two concurrent commands both survive and dataVersion increments twice', async () => {
      await seedFixture();

      const [first, second] = await Promise.all([
        service.executeStudyCommand({
          type: 'chapter.add',
          subject: 'Physics',
          id: 'uuid-chapter-a',
          name: 'Waves'
        }),
        service.executeStudyCommand({
          type: 'chapter.add',
          subject: 'Physics',
          id: 'uuid-chapter-b',
          name: 'Electricity'
        })
      ]);

      assert.equal(first.changed, true);
      assert.equal(second.changed, true);

      const snapshot = await getDoc(userDocRef);
      const data = snapshot.data();
      const names = data.subjects[0].chapters.map(chapter => chapter.name).sort();

      assert.deepEqual(names, ['Electricity', 'Vectors', 'Waves']);
      assert.equal(data.dataVersion, 2);
      assert.equal(data.lastUpdatedBy, 'web');
    });

    test('unchanged explicit-state commands do not bump dataVersion', async () => {
      await seedFixture();

      const result = await service.executeStudyCommand({
        type: 'chapter.setCompleted',
        subject: 'Physics',
        chapter: 'Vectors',
        completed: false
      });

      assert.equal(result.changed, false);
      const snapshot = await getDoc(userDocRef);
      assert.equal(snapshot.data().dataVersion, 0);
    });

    test('destructive commands write an atomic pre-change backup', async () => {
      await seedFixture();

      await service.executeStudyCommand({
        type: 'chapter.delete',
        subject: 'Physics',
        chapter: 'Vectors'
      });

      const backups = await getDocs(collection(db, 'userData', 'default-user', 'backups'));
      const deletionBackups = backups.docs
        .map(backupDoc => backupDoc.data())
        .filter(backup => backup.action === 'delete-chapter');

      assert.ok(deletionBackups.length >= 1, 'expected a delete-chapter backup document');
      const backedUpChapters = deletionBackups.at(-1).data.subjects[0].chapters;
      assert.equal(backedUpChapters.length, 1, 'backup must hold the pre-deletion state');
    });

    test('replaceUserData replaces state and creates a safety backup atomically', async () => {
      await seedFixture();

      const result = await service.replaceUserData(
        {
          subjects: [
            { id: 'uuid-bio', name: 'Biology', level: 'A1', chapters: [], pastPapers: [], studySessions: [] }
          ],
          dismissedRevisions: ['900-0']
        },
        { source: 'restore' }
      );

      const snapshot = await getDoc(userDocRef);
      const data = snapshot.data();
      assert.equal(data.subjects.length, 1);
      assert.equal(data.subjects[0].name, 'Biology');
      assert.deepEqual(data.dismissedRevisions, ['900-0']);
      assert.equal(data.lastUpdatedBy, 'restore');
      assert.equal(data.dataVersion, 1);

      const backupSnapshot = await getDoc(
        doc(db, 'userData', 'default-user', 'backups', result.safetyBackupId)
      );
      assert.ok(backupSnapshot.exists(), 'safety backup must exist');
      assert.equal(backupSnapshot.data().data.subjects[0].name, 'Physics');
    });
  });
}
