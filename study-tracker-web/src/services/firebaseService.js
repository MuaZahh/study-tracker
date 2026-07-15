import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase.js';
import { applyStudyCommand, normalizeStudyState } from '../domain/studyDomain.js';
import { buildBackupDocument } from './backupService.js';

const COLLECTIONS = {
  USER_DATA: 'userData',
  BACKUPS: 'backups'
};

// Single-user app: every read and write targets this fixed document.
const USER_ID = 'default-user';

// Commands that destroy or bulk-modify data create an atomic pre-change backup
// inside the same transaction that applies them.
const BACKUP_ACTIONS_BY_COMMAND = {
  'subject.delete': 'delete-subject',
  'chapter.delete': 'delete-chapter',
  'session.delete': 'delete-study-session',
  'paper.delete': 'delete-paper',
  'revision.completeOverdue': 'complete-overdue-revisions',
  'revision.dismissOverdue': 'dismiss-overdue'
};

const buildCommandBackupContext = (command, result, subjectName) => {
  const action = BACKUP_ACTIONS_BY_COMMAND[command.type];
  const context = { type: 'change', action, subject: subjectName };

  switch (command.type) {
    case 'subject.delete':
      return { ...context, target: result.subjectName };
    case 'chapter.delete':
      return { ...context, target: result.chapterName };
    case 'session.delete':
      return { ...context, target: result.chapterName, date: result.studyDate };
    case 'paper.delete':
      return {
        ...context,
        paperInfo: { session: result.session, year: result.year, paperNumber: result.paperNumber }
      };
    default:
      return context;
  }
};

export const createStudyDataService = (db = defaultDb) => {
  const getUserDocRef = () => doc(db, COLLECTIONS.USER_DATA, USER_ID);
  const getBackupDocRef = (backupId) =>
    doc(db, COLLECTIONS.USER_DATA, USER_ID, COLLECTIONS.BACKUPS, backupId);

  /**
   * Subscribe to the authoritative user document. `onData` receives the
   * normalized study state on every local or remote change.
   * Returns the unsubscribe function.
   */
  const subscribeToUserData = ({ onData, onError }) =>
    onSnapshot(
      getUserDocRef(),
      (snapshot) => onData(normalizeStudyState(snapshot.exists() ? snapshot.data() : undefined)),
      (error) => {
        console.error('User data subscription failed:', error);
        onError?.(error);
      }
    );

  /**
   * Apply one domain command inside a Firestore transaction so concurrent
   * browser/MCP writes are re-applied to current state instead of overwriting
   * each other. Returns the command result with the committed dataVersion.
   */
  const executeStudyCommand = async (command, source = 'web') => {
    try {
      return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(getUserDocRef());
        const currentState = normalizeStudyState(snapshot.exists() ? snapshot.data() : undefined);
        const { state, result } = applyStudyCommand(currentState, command);

        if (!result.changed) {
          return { ...result, dataVersion: currentState.dataVersion };
        }

        if (BACKUP_ACTIONS_BY_COMMAND[command.type]) {
          const subjectName = currentState.subjects.find(
            (subject) => String(subject.id) === String(result.subjectId)
          )?.name;
          const backup = buildBackupDocument(
            { subjects: currentState.subjects, dismissedRevisions: currentState.dismissedRevisions },
            buildCommandBackupContext(command, result, subjectName)
          );
          transaction.set(getBackupDocRef(backup.id), {
            ...backup.document,
            createdAt: serverTimestamp()
          });
        }

        const dataVersion = currentState.dataVersion + 1;
        transaction.set(getUserDocRef(), {
          subjects: state.subjects,
          dismissedRevisions: state.dismissedRevisions,
          schemaVersion: state.schemaVersion,
          dataVersion,
          lastUpdated: serverTimestamp(),
          lastUpdatedBy: source
        });

        return { ...result, dataVersion };
      });
    } catch (error) {
      console.error(`Study command ${command?.type} failed:`, error);
      throw error;
    }
  };

  /**
   * The only full-state replacement API (restore/import). Reads the latest
   * state, writes its safety backup, and replaces subjects plus dismissals in
   * one atomic transaction.
   */
  const replaceUserData = async (restoredData, { source = 'restore', backupContext } = {}) => {
    const subjects = restoredData.subjects ?? [];
    const dismissedRevisions = Array.from(restoredData.dismissedRevisions ?? []);

    try {
      return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(getUserDocRef());
        const currentState = normalizeStudyState(snapshot.exists() ? snapshot.data() : undefined);

        const backup = buildBackupDocument(
          { subjects: currentState.subjects, dismissedRevisions: currentState.dismissedRevisions },
          backupContext ?? {
            type: 'safety',
            action: 'pre-restore',
            description: 'Safety backup before full data replacement'
          }
        );
        transaction.set(getBackupDocRef(backup.id), {
          ...backup.document,
          createdAt: serverTimestamp()
        });

        const dataVersion = currentState.dataVersion + 1;
        transaction.set(getUserDocRef(), {
          subjects,
          dismissedRevisions,
          schemaVersion: 1,
          dataVersion,
          lastUpdated: serverTimestamp(),
          lastUpdatedBy: source
        });

        return { subjects, dismissedRevisions, dataVersion, safetyBackupId: backup.id };
      });
    } catch (error) {
      console.error('Full data replacement failed:', error);
      throw error;
    }
  };

  /** One-shot load kept for migration checks and error fallbacks. */
  const loadUserData = async () => {
    try {
      const docSnap = await getDoc(getUserDocRef());
      const state = normalizeStudyState(docSnap.exists() ? docSnap.data() : undefined);
      return {
        subjects: state.subjects,
        dismissedRevisions: new Set(state.dismissedRevisions)
      };
    } catch (error) {
      console.error('Error loading user data:', error);
      throw error;
    }
  };

  /** @deprecated Whole-array autosave; removed once App.jsx uses commands. */
  const saveSubjects = async (subjects) => {
    try {
      await setDoc(getUserDocRef(), { subjects, lastUpdated: serverTimestamp() }, { merge: true });
    } catch (error) {
      console.error('Error saving subjects:', error);
      throw error;
    }
  };

  /** @deprecated Whole-array autosave; removed once App.jsx uses commands. */
  const saveDismissedRevisions = async (dismissedRevisions) => {
    try {
      await setDoc(
        getUserDocRef(),
        { dismissedRevisions: Array.from(dismissedRevisions), lastUpdated: serverTimestamp() },
        { merge: true }
      );
    } catch (error) {
      console.error('Error saving dismissed revisions:', error);
      throw error;
    }
  };

  return {
    subscribeToUserData,
    executeStudyCommand,
    replaceUserData,
    loadUserData,
    saveSubjects,
    saveDismissedRevisions
  };
};

const defaultService = createStudyDataService();

export const subscribeToUserData = defaultService.subscribeToUserData;
export const executeStudyCommand = defaultService.executeStudyCommand;
export const replaceUserData = defaultService.replaceUserData;
export const loadUserData = defaultService.loadUserData;
export const saveSubjects = defaultService.saveSubjects;
export const saveDismissedRevisions = defaultService.saveDismissedRevisions;
