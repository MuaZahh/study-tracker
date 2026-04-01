import type { UserData } from "./firebase.js";

export interface DueRevision {
  subject: string;
  chapterName: string;
  revisionCycle: string;
  sessionId: number;
  revisionIndex: number;
}

export interface SubjectChapters {
  subjectName: string;
  chapters: string[];
}

export function getRevisionsDueOn(
  userData: UserData,
  date: string,
  includeOverdue = false
): DueRevision[] {
  const dismissedSet = new Set(userData.dismissedRevisions);
  const results: DueRevision[] = [];

  for (const subject of userData.subjects) {
    for (const session of subject.studySessions ?? []) {
      for (let i = 0; i < session.revisions.length; i++) {
        const revision = session.revisions[i];
        if (revision.completed) continue;
        const isExactMatch = revision.date === date;
        const isOverdue = includeOverdue && revision.date < date;
        if (!isExactMatch && !isOverdue) continue;

        const dismissedId = `${session.id}-${i}`;
        if (dismissedSet.has(dismissedId)) continue;

        results.push({
          subject: subject.name,
          chapterName: session.chapterName,
          revisionCycle: revision.cycle,
          sessionId: session.id,
          revisionIndex: i,
        });
      }
    }
  }

  return results;
}

export function listSubjectsWithChapters(
  userData: UserData
): SubjectChapters[] {
  return userData.subjects.map((subject) => {
    const chapters = [
      ...new Set(
        (subject.studySessions ?? []).map((s) => s.chapterName)
      ),
    ];
    return { subjectName: subject.name, chapters };
  });
}
