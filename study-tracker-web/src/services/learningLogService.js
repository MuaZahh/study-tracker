import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  limit as limitTo,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase.js';
import { resolveSubject, resolveChapter, StudyDomainError } from '../domain/studyDomain.js';

const USER_ID = 'default-user';

export const LEARNING_NOTE_MAX_LENGTH = 5000;
export const LEARNING_SOURCE_MAX_LENGTH = 500;
export const DEFAULT_PAGE_SIZE = 100;

const invalid = (message) => new StudyDomainError('INVALID_ARGUMENT', message);

/**
 * Validates note/source/subject/chapter and resolves current names.
 * @param {Array} subjects - Current normalized subjects (source of truth)
 * @returns {{ subjectId, subjectName, chapterId, chapterName, note, source }}
 */
export const validateLearningLogInput = ({ subjects, subject, chapter, note, source }) => {
  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  if (trimmedNote.length < 1 || trimmedNote.length > LEARNING_NOTE_MAX_LENGTH) {
    throw invalid(`note must be 1-${LEARNING_NOTE_MAX_LENGTH} characters`);
  }

  const trimmedSource = typeof source === 'string' ? source.trim() : '';
  if (trimmedSource.length > LEARNING_SOURCE_MAX_LENGTH) {
    throw invalid(`source must be at most ${LEARNING_SOURCE_MAX_LENGTH} characters`);
  }

  const resolvedSubject = resolveSubject({ subjects }, subject);
  let resolvedChapter = null;
  if (chapter !== undefined && chapter !== null && String(chapter).trim() !== '') {
    resolvedChapter = resolveChapter(resolvedSubject, chapter);
  }

  return {
    subjectId: resolvedSubject.id,
    subjectName: resolvedSubject.name,
    chapterId: resolvedChapter?.id ?? null,
    chapterName: resolvedChapter?.name ?? null,
    note: trimmedNote,
    source: trimmedSource || null
  };
};

export const createLearningLogService = (db = defaultDb, userId = USER_ID) => {
  const getLogsCollectionRef = () => collection(db, 'userData', userId, 'learningLogs');
  const getLogDocRef = (logId) => doc(db, 'userData', userId, 'learningLogs', logId);

  /**
   * Newest-first realtime subscription over a bounded page.
   * Returns the unsubscribe function.
   */
  const subscribeToLearningLogs = ({ pageSize = DEFAULT_PAGE_SIZE, onData, onError }) => {
    const logsQuery = query(getLogsCollectionRef(), orderBy('learnedAt', 'desc'), limitTo(pageSize));
    return onSnapshot(
      logsQuery,
      (snapshot) => {
        const logs = snapshot.docs.map(logDoc => ({ id: logDoc.id, ...logDoc.data() }));
        onData({ logs, pageFull: logs.length >= pageSize });
      },
      (error) => {
        console.error('Learning log subscription failed:', error);
        onError?.(error);
      }
    );
  };

  /**
   * @param {Object} input - { subjects, subject, chapter?, note, source?, learnedAt? (Date) }
   */
  const createLearningLog = async (input) => {
    const validated = validateLearningLogInput(input);
    const id = crypto.randomUUID();
    const learnedAt = input.learnedAt instanceof Date ? Timestamp.fromDate(input.learnedAt) : serverTimestamp();

    try {
      await setDoc(getLogDocRef(id), {
        id,
        ...validated,
        learnedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: 'web'
      });
      return id;
    } catch (error) {
      console.error('Failed to create learning log:', error);
      throw error;
    }
  };

  /**
   * Patches note/source/chapter only; creator metadata never changes.
   * @param {Object} patch - { subjects, subject?, chapter?, note?, source? }
   */
  const updateLearningLog = async (logId, patch) => {
    const snapshot = await getDoc(getLogDocRef(logId));
    if (!snapshot.exists()) {
      throw new StudyDomainError('NOT_FOUND', `No learning log with ID "${logId}"`);
    }
    const current = snapshot.data();

    const validated = validateLearningLogInput({
      subjects: patch.subjects,
      subject: patch.subject ?? current.subjectId,
      chapter: patch.chapter !== undefined ? patch.chapter : current.chapterId,
      note: patch.note !== undefined ? patch.note : current.note,
      source: patch.source !== undefined ? patch.source : current.source ?? ''
    });

    try {
      await updateDoc(getLogDocRef(logId), {
        ...validated,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('Failed to update learning log:', error);
      throw error;
    }
  };

  const deleteLearningLog = async (logId) => {
    try {
      await deleteDoc(getLogDocRef(logId));
    } catch (error) {
      console.error('Failed to delete learning log:', error);
      throw error;
    }
  };

  return {
    subscribeToLearningLogs,
    createLearningLog,
    updateLearningLog,
    deleteLearningLog
  };
};

const defaultService = createLearningLogService();

export const subscribeToLearningLogs = defaultService.subscribeToLearningLogs;
export const createLearningLog = defaultService.createLearningLog;
export const updateLearningLog = defaultService.updateLearningLog;
export const deleteLearningLog = defaultService.deleteLearningLog;
