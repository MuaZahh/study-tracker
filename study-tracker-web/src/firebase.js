import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// import.meta.env exists under Vite; plain Node (unit tests) sees undefined.
const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

const productionConfig = {
  apiKey: "AIzaSyCikri5MQY7nW4xkuwoRRsoz8-TbSZGlv4",
  authDomain: "study-tracker-56d8c.firebaseapp.com",
  projectId: "study-tracker-56d8c",
  storageBucket: "study-tracker-56d8c.firebasestorage.app",
  messagingSenderId: "214027867172",
  appId: "1:214027867172:web:310114b6459717e132f4b1"
};

const useEmulator = env.VITE_USE_FIRESTORE_EMULATOR === 'true';
const emulatorHost = env.VITE_FIRESTORE_EMULATOR_HOST;
const emulatorPort = Number.parseInt(env.VITE_FIRESTORE_EMULATOR_PORT ?? '', 10);
const emulatorProjectId = env.VITE_FIREBASE_PROJECT_ID;

if (useEmulator) {
  if (!emulatorHost || !Number.isInteger(emulatorPort)) {
    throw new Error(
      'VITE_USE_FIRESTORE_EMULATOR=true requires explicit VITE_FIRESTORE_EMULATOR_HOST and VITE_FIRESTORE_EMULATOR_PORT'
    );
  }
  if (!emulatorProjectId || !emulatorProjectId.startsWith('demo-')) {
    throw new Error(
      `Refusing to run the emulator against project "${emulatorProjectId ?? productionConfig.projectId}"; ` +
        'set VITE_FIREBASE_PROJECT_ID to a demo-... project ID'
    );
  }
}

const app = initializeApp(
  useEmulator
    ? { projectId: emulatorProjectId, apiKey: 'demo-emulator-only' }
    : productionConfig
);

export const db = getFirestore(app);

if (useEmulator) {
  connectFirestoreEmulator(db, emulatorHost, emulatorPort);
}

// Surfaced in the UI as a development marker so emulator sessions are unmistakable.
export const firebaseEnvironment = {
  useEmulator,
  projectId: useEmulator ? emulatorProjectId : productionConfig.projectId,
  emulatorHost: useEmulator ? `${emulatorHost}:${emulatorPort}` : null
};
