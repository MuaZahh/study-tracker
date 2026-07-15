import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Module-level cache guarantees exactly one initialization per process.
let cached = null;

/**
 * Initialize firebase-admin exactly once with Application Default Credentials
 * (implied when no credential is passed) and the configured project ID, then
 * return the shared Firestore instance.
 *
 * `FIRESTORE_EMULATOR_HOST` is respected automatically by firebase-admin, so
 * no code path here ever needs a service-account JSON file.
 *
 * @param {{ googleCloudProject: string }} config Parsed server configuration.
 * @returns {import('firebase-admin/firestore').Firestore}
 */
export function getDb(config) {
  const projectId = config?.googleCloudProject;
  if (typeof projectId !== 'string' || projectId.trim() === '') {
    throw new Error('getDb requires config.googleCloudProject');
  }

  if (cached) {
    if (cached.projectId !== projectId) {
      throw new Error(
        `firebase-admin already initialized for project "${cached.projectId}"; refusing to reinitialize for "${projectId}"`
      );
    }
    return cached.db;
  }

  // Guard against double initialization even if another module initialized
  // the default app first (for example in tests).
  const app = getApps()[0] ?? initializeApp({ projectId });
  const db = getFirestore(app);
  cached = Object.freeze({ projectId, db });
  return db;
}
