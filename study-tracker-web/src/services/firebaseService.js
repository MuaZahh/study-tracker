import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';

// Collection names
const COLLECTIONS = {
  USER_DATA: 'userData'
};

// User ID - for now using a fixed ID, but you can implement auth later
const USER_ID = 'default-user';
const LOCAL_SUBJECTS_KEY = 'studyTrackerSubjects';
const LOCAL_DISMISSED_REVISIONS_KEY = 'studyTrackerDismissedRevisions';

// Get user document reference
const getUserDocRef = () => doc(db, COLLECTIONS.USER_DATA, USER_ID);

// Save subjects to Firestore
export const saveSubjects = async (subjects) => {
  if (!db) {
    localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
    return;
  }

  try {
    // Create backup before saving (if significant changes)
    const userDocRef = getUserDocRef();
    await setDoc(userDocRef, {
      subjects,
      lastUpdated: serverTimestamp()
    }, { merge: true });
    console.log('Subjects saved to Firebase');
  } catch (error) {
    console.error('Error saving subjects:', error);
    throw error;
  }
};

// Save dismissed revisions to Firestore
export const saveDismissedRevisions = async (dismissedRevisions) => {
  if (!db) {
    localStorage.setItem(
      LOCAL_DISMISSED_REVISIONS_KEY,
      JSON.stringify(Array.from(dismissedRevisions))
    );
    return;
  }

  try {
    // Create backup before saving (if significant changes)
    const userDocRef = getUserDocRef();
    await setDoc(userDocRef, {
      dismissedRevisions: Array.from(dismissedRevisions),
      lastUpdated: serverTimestamp()
    }, { merge: true });
    console.log('Dismissed revisions saved to Firebase');
  } catch (error) {
    console.error('Error saving dismissed revisions:', error);
    throw error;
  }
};

// Load user data from Firestore
export const loadUserData = async () => {
  if (!db) {
    const savedSubjects = localStorage.getItem(LOCAL_SUBJECTS_KEY);
    const savedDismissedRevisions = localStorage.getItem(LOCAL_DISMISSED_REVISIONS_KEY);

    return {
      subjects: savedSubjects ? JSON.parse(savedSubjects) : [],
      dismissedRevisions: new Set(
        savedDismissedRevisions ? JSON.parse(savedDismissedRevisions) : []
      )
    };
  }

  try {
    const userDocRef = getUserDocRef();
    const docSnap = await getDoc(userDocRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        subjects: data.subjects || [],
        dismissedRevisions: new Set(data.dismissedRevisions || [])
      };
    } else {
      // Return empty data if document doesn't exist
      return {
        subjects: [],
        dismissedRevisions: new Set()
      };
    }
  } catch (error) {
    console.error('Error loading user data:', error);
    throw error;
  }
};

