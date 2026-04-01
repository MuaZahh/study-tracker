import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCikri5MQY7nW4xkuwoRRsoz8-TbSZGlv4",
  authDomain: "study-tracker-56d8c.firebaseapp.com",
  projectId: "study-tracker-56d8c",
  storageBucket: "study-tracker-56d8c.firebasestorage.app",
  messagingSenderId: "214027867172",
  appId: "1:214027867172:web:310114b6459717e132f4b1",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const USER_ID = "default-user";

export interface StudySession {
  id: number;
  chapterName: string;
  studyDate: string;
  lastRevisionCompleted: number;
  revisions: Array<{
    id: string;
    date: string;
    cycle: string;
    completed: boolean;
  }>;
}

export interface Subject {
  id: number;
  name: string;
  studySessions?: StudySession[];
}

export interface UserData {
  subjects: Subject[];
  dismissedRevisions: string[];
}

export async function loadUserData(): Promise<UserData> {
  const userDocRef = doc(db, "userData", USER_ID);
  const docSnap = await getDoc(userDocRef);

  if (!docSnap.exists()) {
    return { subjects: [], dismissedRevisions: [] };
  }

  const data = docSnap.data();
  return {
    subjects: data.subjects ?? [],
    dismissedRevisions: data.dismissedRevisions ?? [],
  };
}
