import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeStudyState,
  normalizeLevel,
  addDaysToDateOnly,
  calculateRevisionDates,
  resolveSubject,
  resolveChapter,
  getDueRevisions,
  getTodaySummary,
  getSubjectProgress,
  getAverageScore
} from './studyDomain.js';

// Fixed "today" for every assertion; the domain never reads the wall clock here.
const TODAY = '2026-07-15';

const buildSession = (overrides = {}) => ({
  id: 900,
  chapterName: 'Vectors',
  studyDate: '2026-07-01',
  revisions: [
    { id: 'rev-0', date: '2026-07-04', cycle: 'Day 3', completed: false },
    { id: 'rev-1', date: '2026-07-08', cycle: 'Day 7', completed: false },
    { id: 'rev-2', date: '2026-07-15', cycle: 'Day 14', completed: false },
    { id: 'rev-3', date: '2026-07-31', cycle: 'Day 30', completed: false }
  ],
  lastRevisionCompleted: -1,
  ...overrides
});

const buildSubject = (overrides = {}) => ({
  id: 1712345,
  name: 'Physics',
  level: 'A2',
  chapters: [
    { id: 555, name: 'Vectors', topicalsCompleted: true },
    { id: 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a', name: 'Waves', topicalsCompleted: false },
    { id: 557, name: 'Electricity', topicalsCompleted: false }
  ],
  pastPapers: [],
  studySessions: [buildSession()],
  ...overrides
});

const buildState = (overrides = {}) => ({
  subjects: [buildSubject()],
  dismissedRevisions: [],
  ...overrides
});

describe('normalizeLevel', () => {
  test('defaults undefined to A1', () => {
    assert.equal(normalizeLevel(undefined), 'A1');
  });

  test('keeps A2', () => {
    assert.equal(normalizeLevel('A2'), 'A2');
  });

  test('coerces unknown values to A1', () => {
    assert.equal(normalizeLevel('AS'), 'A1');
  });
});

describe('addDaysToDateOnly', () => {
  test('adds days without timezone drift', () => {
    assert.equal(addDaysToDateOnly('2026-01-01', 3), '2026-01-04');
    assert.equal(addDaysToDateOnly('2026-02-27', 3), '2026-03-02');
  });

  test('handles leap-year boundaries', () => {
    assert.equal(addDaysToDateOnly('2028-02-28', 1), '2028-02-29');
    assert.equal(addDaysToDateOnly('2028-02-29', 1), '2028-03-01');
  });
});

describe('calculateRevisionDates', () => {
  test('creates the initial 3/7/14/30 day offsets', () => {
    const revisions = calculateRevisionDates('2026-01-01');
    const initial = revisions.slice(0, 4);

    assert.deepEqual(
      initial.map(revision => revision.date),
      ['2026-01-04', '2026-01-08', '2026-01-15', '2026-01-31']
    );
    assert.deepEqual(
      initial.map(revision => revision.cycle),
      ['Day 3', 'Day 7', 'Day 14', 'Day 30']
    );
    assert.ok(initial.every(revision => revision.completed === false));
    assert.deepEqual(
      initial.map(revision => revision.id),
      ['rev-0', 'rev-1', 'rev-2', 'rev-3']
    );
  });

  test('generates 30-day maintenance revisions after the Day 30 revision', () => {
    const revisions = calculateRevisionDates('2026-01-01');
    const maintenance = revisions.slice(4);

    assert.equal(maintenance[0].date, '2026-03-02'); // study date + 60 days
    assert.equal(maintenance[0].cycle, 'Maintenance (30 days)');
    assert.equal(maintenance[1].date, '2026-04-01'); // + 90 days
    assert.equal(maintenance[0].id, 'rev-4');
  });

  test('includes a maintenance revision landing exactly on 2028-12-31', () => {
    // 2028-11-01 + 60 days = 2028-12-31, exactly on the boundary.
    const revisions = calculateRevisionDates('2028-11-01');
    const maintenance = revisions.slice(4);

    assert.equal(maintenance.length, 1);
    assert.equal(maintenance[0].date, '2028-12-31');
  });

  test('stops generating maintenance revisions past 2028-12-31', () => {
    // 2028-11-02 + 60 days = 2029-01-01, past the boundary.
    const revisions = calculateRevisionDates('2028-11-02');

    assert.equal(revisions.length, 4);
  });
});

describe('normalizeStudyState', () => {
  test('normalizes absent collections to empty collections', () => {
    const state = normalizeStudyState({
      subjects: [
        {
          id: 1,
          name: 'Chemistry'
          // no level, chapters, pastPapers, studySessions
        }
      ]
      // no dismissedRevisions
    });

    const subject = state.subjects[0];
    assert.deepEqual(subject.chapters, []);
    assert.deepEqual(subject.pastPapers, []);
    assert.deepEqual(subject.studySessions, []);
    assert.equal(subject.level, 'A1');
    assert.deepEqual(state.dismissedRevisions, []);
  });

  test('normalizes a fully absent document to an empty state', () => {
    const state = normalizeStudyState(undefined);

    assert.deepEqual(state.subjects, []);
    assert.deepEqual(state.dismissedRevisions, []);
  });

  test('normalizes sessions without revisions to empty revision lists', () => {
    const state = normalizeStudyState({
      subjects: [
        {
          id: 1,
          name: 'Chemistry',
          studySessions: [{ id: 2, chapterName: 'Bonding', studyDate: '2026-07-01' }]
        }
      ]
    });

    assert.deepEqual(state.subjects[0].studySessions[0].revisions, []);
  });

  test('defaults document metadata for legacy documents', () => {
    const state = normalizeStudyState({ subjects: [] });

    assert.equal(state.schemaVersion, 1);
    assert.equal(state.dataVersion, 0);
    assert.equal(state.lastUpdatedBy, 'unknown');
  });

  test('preserves legacy free-form string hardChapters', () => {
    const state = normalizeStudyState({
      subjects: [
        {
          id: 1,
          name: 'Physics',
          pastPapers: [
            { id: 10, session: 'MJ', year: 2025, paperNumber: 2, score: '66', hardChapters: 'waves, optics' }
          ]
        }
      ]
    });

    assert.equal(state.subjects[0].pastPapers[0].hardChapters, 'waves, optics');
  });

  test('preserves UUID chapter IDs in structured hardChapters verbatim', () => {
    const uuid = 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a';
    const state = normalizeStudyState({
      subjects: [
        {
          id: 1,
          name: 'Physics',
          pastPapers: [
            {
              id: 10,
              session: 'ON',
              year: 2025,
              paperNumber: 2,
              score: 72,
              hardChapters: [
                { chapterId: uuid, chapterName: 'Waves', questionNumbers: ['Q3'] },
                { chapterId: 557, chapterName: 'Electricity', questionNumbers: [] }
              ]
            }
          ]
        }
      ]
    });

    const [waves, electricity] = state.subjects[0].pastPapers[0].hardChapters;
    assert.equal(waves.chapterId, uuid);
    assert.equal(electricity.chapterId, 557);
  });
});

describe('record resolution', () => {
  test('resolves subjects and chapters by legacy numeric ID', () => {
    const state = normalizeStudyState(buildState());
    const subject = resolveSubject(state, 1712345);

    assert.equal(subject.name, 'Physics');

    const chapter = resolveChapter(subject, 555);
    assert.equal(chapter.name, 'Vectors');
  });

  test('resolves chapters by UUID string ID', () => {
    const state = normalizeStudyState(buildState());
    const subject = resolveSubject(state, 'Physics');
    const chapter = resolveChapter(subject, 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a');

    assert.equal(chapter.name, 'Waves');
  });

  test('resolves by trimmed case-insensitive exact name', () => {
    const state = normalizeStudyState(buildState());
    const subject = resolveSubject(state, '  physics ');

    assert.equal(subject.id, 1712345);
  });
});

describe('due and overdue selection', () => {
  test('every incomplete revision on or before today is due, oldest first', () => {
    const state = normalizeStudyState(buildState());
    const due = getDueRevisions(state, { today: TODAY });

    assert.deepEqual(
      due.map(revision => revision.dueDate),
      ['2026-07-04', '2026-07-08', '2026-07-15']
    );
    assert.deepEqual(
      due.map(revision => revision.isOverdue),
      [true, true, false]
    );
  });

  test('completed revisions are never due', () => {
    const session = buildSession();
    const completedRevisions = session.revisions.map(revision => ({ ...revision, completed: true }));
    const state = normalizeStudyState(
      buildState({
        subjects: [buildSubject({ studySessions: [{ ...session, revisions: completedRevisions }] })]
      })
    );

    assert.deepEqual(getDueRevisions(state, { today: TODAY }), []);
  });

  test('separates overdue from due-today and reports today sessions', () => {
    const subject = buildSubject({
      studySessions: [
        buildSession(),
        buildSession({ id: 901, chapterName: 'Waves', studyDate: TODAY, revisions: [] })
      ]
    });
    const state = normalizeStudyState(buildState({ subjects: [subject] }));

    const summary = getTodaySummary(state, { today: TODAY });

    assert.deepEqual(
      summary.overdue.map(revision => revision.dueDate),
      ['2026-07-04', '2026-07-08']
    );
    assert.deepEqual(
      summary.dueToday.map(revision => revision.dueDate),
      ['2026-07-15']
    );
    assert.deepEqual(
      summary.sessionsToday.map(session => session.chapterName),
      ['Waves']
    );
  });

  test('annotates dismissed overdue revisions without hiding them', () => {
    const state = normalizeStudyState(
      buildState({ dismissedRevisions: ['900-0'] })
    );

    const summary = getTodaySummary(state, { today: TODAY });

    assert.equal(summary.overdue.length, 2);
    assert.deepEqual(
      summary.overdue.map(revision => revision.dismissed),
      [true, false]
    );
  });
});

describe('progress and scores', () => {
  test('chapter completion percentage rounds to whole percent', () => {
    const subject = normalizeStudyState(buildState()).subjects[0];
    // 1 of 3 chapters completed.
    assert.equal(getSubjectProgress(subject), 33);
  });

  test('progress is 0 with no chapters', () => {
    const subject = normalizeStudyState(
      buildState({ subjects: [buildSubject({ chapters: [] })] })
    ).subjects[0];

    assert.equal(getSubjectProgress(subject), 0);
  });

  test('average paper score parses string scores and rounds', () => {
    const subject = normalizeStudyState(
      buildState({
        subjects: [
          buildSubject({
            pastPapers: [
              { id: 1, session: 'MJ', year: 2025, paperNumber: 2, score: '72', hardChapters: [] },
              { id: 2, session: 'ON', year: 2025, paperNumber: 2, score: 81, hardChapters: [] }
            ]
          })
        ]
      })
    ).subjects[0];

    assert.equal(getAverageScore(subject), 77);
  });

  test('average score is 0 with no papers', () => {
    const subject = normalizeStudyState(buildState()).subjects[0];
    assert.equal(getAverageScore(subject), 0);
  });
});
