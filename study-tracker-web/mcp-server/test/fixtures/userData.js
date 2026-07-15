// Deterministic representative user data for repository tests.
// All dates are FIXED relative to FIXTURE_TODAY so tests never read the
// wall clock: session 1001 has overdue revisions, the Waves session has a
// due-today and future revisions.

export const FIXTURE_TODAY = '2026-07-15';

/** UUID chapter id (modern records) referenced by structured hardChapters. */
export const WAVES_CHAPTER_ID = '3f0a4c9e-8f2b-4d11-9c55-7a2b1e6d4f88';
export const WAVES_SESSION_ID = 'a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
export const CHEMISTRY_SUBJECT_ID = '9d8c7b6a-5f4e-4d3c-b2a1-0f9e8d7c6b5a';

/** Marker for the overdue rev-2 (index 2) of legacy session 1001. */
export const DISMISSED_MARKER = '1001-2';

const fixture = {
  subjects: [
    {
      // Legacy numeric IDs throughout this subject.
      id: 1,
      name: 'Physics',
      level: 'A2',
      chapters: [
        { id: 11, name: 'Mechanics', topicalsCompleted: true },
        { id: WAVES_CHAPTER_ID, name: 'Waves', topicalsCompleted: false },
      ],
      pastPapers: [
        {
          // Legacy paper: free-form string hardChapters must be preserved.
          id: 2001,
          session: 'May/June',
          year: 2025,
          paperNumber: 2,
          score: '78',
          hardChapters: 'Mechanics Q3, Waves Q5',
        },
        {
          // Modern paper: structured hardChapters with a UUID chapterId that
          // must never be coerced via parseInt.
          id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
          session: 'Oct/Nov',
          year: 2025,
          paperNumber: '1',
          score: 85,
          hardChapters: [
            {
              chapterId: WAVES_CHAPTER_ID,
              chapterName: 'Waves',
              questionNumbers: ['2', '7'],
            },
          ],
        },
      ],
      studySessions: [
        {
          id: 1001,
          chapterName: 'Mechanics',
          studyDate: '2026-06-01',
          revisions: [
            { id: 'rev-0', date: '2026-06-04', cycle: 'Day 3', completed: true },
            { id: 'rev-1', date: '2026-06-08', cycle: 'Day 7', completed: true },
            // Overdue relative to FIXTURE_TODAY; index 2 is dismissed.
            { id: 'rev-2', date: '2026-06-15', cycle: 'Day 14', completed: false },
            { id: 'rev-3', date: '2026-07-01', cycle: 'Day 30', completed: false },
          ],
          lastRevisionCompleted: 1,
        },
        {
          id: WAVES_SESSION_ID,
          chapterName: 'Waves',
          studyDate: '2026-07-12',
          revisions: [
            // Due exactly on FIXTURE_TODAY.
            { id: 'rev-0', date: '2026-07-15', cycle: 'Day 3', completed: false },
            // Future revisions.
            { id: 'rev-1', date: '2026-07-19', cycle: 'Day 7', completed: false },
            { id: 'rev-2', date: '2026-07-26', cycle: 'Day 14', completed: false },
          ],
          lastRevisionCompleted: -1,
        },
      ],
    },
    {
      id: CHEMISTRY_SUBJECT_ID,
      name: 'Chemistry',
      level: 'A1',
      chapters: [
        { id: 'c2a9e1b7-6d5f-4c3b-8a21-9e0d7f6c5b4a', name: 'Organic', topicalsCompleted: false },
      ],
      pastPapers: [],
      studySessions: [],
    },
  ],
  dismissedRevisions: [DISMISSED_MARKER],
  schemaVersion: 1,
  dataVersion: 3,
  lastUpdatedBy: 'web',
};

/** @returns {object} A fresh deep copy so tests can never share mutations. */
export const buildFixtureUserData = () => structuredClone(fixture);
