// Shared setup for emulator-only tests. These tests write real Firestore
// documents, so they REFUSE to run unless FIRESTORE_EMULATOR_HOST is set —
// production is never touched. Every harness uses a unique user ID because
// other suites share the same emulator instance.

import { randomUUID } from 'node:crypto';
import { getDb } from '../../src/firebaseAdmin.js';
import { createFirestoreStudyRepository } from '../../src/repositories/firestoreStudyRepository.js';
import { buildFixtureUserData } from '../fixtures/userData.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error(
    'Refusing to run emulator tests: FIRESTORE_EMULATOR_HOST is not set. ' +
      'These tests must never run against production Firestore. ' +
      'Run: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-study-tracker npm run test:emulator'
  );
}

export const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'demo-study-tracker';

export const db = getDb({ googleCloudProject: PROJECT_ID });

/** Collect logger.warn/error calls for assertions without printing them. */
export const createCapturingLogger = () => {
  const entries = [];
  const capture = (level) => (message, fields) => entries.push({ level, message, fields });
  return {
    entries,
    debug: capture('debug'),
    info: capture('info'),
    warn: capture('warn'),
    error: capture('error'),
  };
};

/**
 * Fresh emulator-backed repository over a unique user document seeded with
 * the deterministic fixture (or custom data).
 */
export async function createEmulatorHarness({ initialData = buildFixtureUserData(), logger } = {}) {
  const userId = `test-user-${randomUUID()}`;
  const userRef = db.collection('userData').doc(userId);
  if (initialData !== null) {
    await userRef.set(initialData);
  }
  const repository = createFirestoreStudyRepository({ db, userId, logger });
  return {
    userId,
    userRef,
    repository,
    getUserDoc: async () => {
      const snapshot = await userRef.get();
      return snapshot.exists ? snapshot.data() : null;
    },
    listBackups: async () =>
      (await userRef.collection('backups').get()).docs.map((doc) => doc.data()),
    listAudit: async () =>
      (await userRef.collection('mcpAudit').get()).docs.map((doc) => doc.data()),
    listIdempotency: async () =>
      (await userRef.collection('mcpIdempotency').get()).docs.map((doc) => doc.data()),
    listLearningLogs: async () =>
      (await userRef.collection('learningLogs').get()).docs.map((doc) => doc.data()),
  };
}

export const uniqueKey = () => `key-${randomUUID()}`;
