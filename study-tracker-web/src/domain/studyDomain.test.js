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
  getCalendarEvents,
  getSubjectProgress,
  getAverageScore,
  applyStudyCommand,
  StudyDomainError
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

describe('getCalendarEvents', () => {
  test('returns study and revision events inside the inclusive range', () => {
    const state = normalizeStudyState(buildState());
    const events = getCalendarEvents(state, { startDate: '2026-07-01', endDate: '2026-07-08' });

    assert.deepEqual(
      events.map(event => [event.type, event.date]),
      [
        ['study', '2026-07-01'],
        ['revision', '2026-07-04'],
        ['revision', '2026-07-08']
      ]
    );
  });

  test('rejects an inverted range', () => {
    const state = normalizeStudyState(buildState());
    assert.throws(
      () => getCalendarEvents(state, { startDate: '2026-07-08', endDate: '2026-07-01' }),
      error => error instanceof StudyDomainError && error.code === 'INVALID_ARGUMENT'
    );
  });
});

const assertDomainError = (fn, code) => {
  assert.throws(fn, error => {
    assert.ok(error instanceof StudyDomainError, `expected StudyDomainError, got ${error.constructor.name}: ${error.message}`);
    assert.equal(error.code, code);
    return true;
  });
};

describe('applyStudyCommand', () => {
  test('rejects unknown command types', () => {
    assertDomainError(() => applyStudyCommand(buildState(), { type: 'subject.rename' }), 'INVALID_ARGUMENT');
  });

  test('never mutates the input state', () => {
    const state = normalizeStudyState(buildState());
    const frozen = JSON.stringify(state);

    applyStudyCommand(state, { type: 'subject.add', id: 'uuid-new', name: 'Biology', level: 'A1' });
    applyStudyCommand(state, { type: 'chapter.setCompleted', subject: 'Physics', chapter: 'Waves', completed: true });
    applyStudyCommand(state, { type: 'revision.setCompleted', subject: 'Physics', sessionId: 900, revisionId: 'rev-0', completed: true });

    assert.equal(JSON.stringify(state), frozen);
  });

  describe('subject.add', () => {
    test('creates a subject with empty child collections', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'subject.add',
        id: 'uuid-bio',
        name: '  Biology ',
        level: 'A2'
      });

      assert.equal(result.changed, true);
      const subject = state.subjects.find(candidate => candidate.id === 'uuid-bio');
      assert.equal(subject.name, 'Biology');
      assert.equal(subject.level, 'A2');
      assert.deepEqual(subject.chapters, []);
      assert.deepEqual(subject.pastPapers, []);
      assert.deepEqual(subject.studySessions, []);
    });

    test('rejects duplicate names case-insensitively', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'subject.add', id: 'uuid-x', name: 'physics', level: 'A1' }),
        'ALREADY_EXISTS'
      );
    });

    test('requires a caller-generated ID', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'subject.add', name: 'Biology', level: 'A1' }),
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('subject.delete', () => {
    test('removes the subject and its dismissal markers', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0', 'other-1'] }),
        { type: 'subject.delete', subject: 'Physics' }
      );

      assert.equal(result.changed, true);
      assert.deepEqual(state.subjects, []);
      assert.deepEqual(state.dismissedRevisions, ['other-1']);
    });

    test('errors when the subject does not exist', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'subject.delete', subject: 'History' }),
        'NOT_FOUND'
      );
    });

    test('errors when a name is ambiguous', () => {
      const twin = buildSubject({ id: 999, studySessions: [] });
      assertDomainError(
        () => applyStudyCommand(buildState({ subjects: [buildSubject(), twin] }), { type: 'subject.delete', subject: 'Physics' }),
        'AMBIGUOUS_MATCH'
      );
    });
  });

  describe('subject.setLevel', () => {
    test('sets a new level', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'subject.setLevel',
        subject: 'Physics',
        level: 'A1'
      });
      assert.equal(result.changed, true);
      assert.equal(state.subjects[0].level, 'A1');
    });

    test('is a no-op when already at the requested level', () => {
      const { result } = applyStudyCommand(buildState(), { type: 'subject.setLevel', subject: 'Physics', level: 'A2' });
      assert.equal(result.changed, false);
    });

    test('rejects levels outside A1/A2', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'subject.setLevel', subject: 'Physics', level: 'AS' }),
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('chapter.add', () => {
    test('adds a unique chapter', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'chapter.add',
        subject: 'Physics',
        id: 'uuid-mech',
        name: 'Mechanics'
      });
      assert.equal(result.changed, true);
      assert.equal(state.subjects[0].chapters.at(-1).name, 'Mechanics');
      assert.equal(state.subjects[0].chapters.at(-1).topicalsCompleted, false);
    });

    test('rejects duplicate chapter names', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'chapter.add', subject: 'Physics', id: 'uuid-x', name: 'waves' }),
        'ALREADY_EXISTS'
      );
    });
  });

  describe('chapter.delete', () => {
    test('deletes an unreferenced chapter', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'chapter.delete',
        subject: 'Physics',
        chapter: 'Waves'
      });
      assert.equal(result.changed, true);
      assert.equal(state.subjects[0].chapters.length, 2);
      assert.deepEqual(result.deletedSessionIds, []);
    });

    test('conflicts when sessions reference the chapter', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'chapter.delete', subject: 'Physics', chapter: 'Vectors' }),
        'CONFLICT'
      );
    });

    test('deletes related sessions and markers when explicitly allowed', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0'] }),
        { type: 'chapter.delete', subject: 'Physics', chapter: 'Vectors', deleteRelatedSessions: true }
      );
      assert.equal(result.changed, true);
      assert.deepEqual(result.deletedSessionIds, [900]);
      assert.deepEqual(state.subjects[0].studySessions, []);
      assert.deepEqual(state.dismissedRevisions, []);
    });
  });

  describe('chapter.setCompleted', () => {
    test('sets explicit completion', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'chapter.setCompleted',
        subject: 'Physics',
        chapter: 'Waves',
        completed: true
      });
      assert.equal(result.changed, true);
      assert.equal(state.subjects[0].chapters[1].topicalsCompleted, true);
    });

    test('repeating the same state is a safe no-op', () => {
      const { result } = applyStudyCommand(buildState(), {
        type: 'chapter.setCompleted',
        subject: 'Physics',
        chapter: 'Vectors',
        completed: true
      });
      assert.equal(result.changed, false);
    });

    test('rejects non-boolean completed values', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'chapter.setCompleted', subject: 'Physics', chapter: 'Waves', completed: 'yes' }),
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('chapter.reorder', () => {
    test('reorders using the complete ID set', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'chapter.reorder',
        subject: 'Physics',
        chapterIds: [557, 555, 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a']
      });
      assert.equal(result.changed, true);
      assert.deepEqual(
        state.subjects[0].chapters.map(chapter => chapter.name),
        ['Electricity', 'Vectors', 'Waves']
      );
    });

    test('rejects incomplete ID sets', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'chapter.reorder', subject: 'Physics', chapterIds: [555] }),
        'INVALID_ARGUMENT'
      );
    });

    test('same order is a no-op', () => {
      const { result } = applyStudyCommand(buildState(), {
        type: 'chapter.reorder',
        subject: 'Physics',
        chapterIds: [555, 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a', 557]
      });
      assert.equal(result.changed, false);
    });
  });

  describe('session.add', () => {
    test('adds a session with the canonical revision schedule', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'session.add',
        subject: 'Physics',
        chapter: 'Waves',
        id: 'uuid-session',
        studyDate: '2026-07-15'
      });
      assert.equal(result.changed, true);
      const session = state.subjects[0].studySessions.at(-1);
      assert.equal(session.chapterName, 'Waves');
      assert.equal(session.lastRevisionCompleted, -1);
      assert.deepEqual(
        session.revisions.slice(0, 4).map(revision => revision.date),
        ['2026-07-18', '2026-07-22', '2026-07-29', '2026-08-14']
      );
      assert.deepEqual(
        result.revisions.slice(0, 4).map(revision => revision.id),
        ['rev-0', 'rev-1', 'rev-2', 'rev-3']
      );
    });

    test('requires an existing chapter', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'session.add', subject: 'Physics', chapter: 'Optics', id: 'x', studyDate: '2026-07-15' }),
        'NOT_FOUND'
      );
    });

    test('rejects malformed study dates', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'session.add', subject: 'Physics', chapter: 'Waves', id: 'x', studyDate: '15/07/2026' }),
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('session.delete', () => {
    test('deletes the session and its dismissal markers', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0', '900-2', 'zzz-9'] }),
        { type: 'session.delete', subject: 'Physics', sessionId: 900 }
      );
      assert.equal(result.changed, true);
      assert.deepEqual(state.subjects[0].studySessions, []);
      assert.deepEqual(state.dismissedRevisions, ['zzz-9']);
    });

    test('errors for unknown sessions', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'session.delete', subject: 'Physics', sessionId: 12345 }),
        'NOT_FOUND'
      );
    });
  });

  describe('revision.setCompleted', () => {
    test('completes a revision and clears its dismissal marker', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0'] }),
        { type: 'revision.setCompleted', subject: 'Physics', sessionId: 900, revisionId: 'rev-0', completed: true }
      );
      assert.equal(result.changed, true);
      const session = state.subjects[0].studySessions[0];
      assert.equal(session.revisions[0].completed, true);
      assert.equal(session.lastRevisionCompleted, 0);
      assert.deepEqual(state.dismissedRevisions, []);
    });

    test('un-completing keeps dismissal markers intact', () => {
      const base = buildState({ dismissedRevisions: ['900-1'] });
      base.subjects[0].studySessions[0].revisions[0].completed = true;
      const { state } = applyStudyCommand(base, {
        type: 'revision.setCompleted',
        subject: 'Physics',
        sessionId: 900,
        revisionId: 'rev-0',
        completed: false
      });
      assert.equal(state.subjects[0].studySessions[0].revisions[0].completed, false);
      assert.deepEqual(state.dismissedRevisions, ['900-1']);
    });

    test('repeating the same explicit state is a no-op', () => {
      const { result } = applyStudyCommand(buildState(), {
        type: 'revision.setCompleted',
        subject: 'Physics',
        sessionId: 900,
        revisionId: 'rev-0',
        completed: false
      });
      assert.equal(result.changed, false);
    });

    test('errors for unknown revision IDs', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'revision.setCompleted', subject: 'Physics', sessionId: 900, revisionId: 'rev-99', completed: true }),
        'NOT_FOUND'
      );
    });
  });

  describe('revision.completeOverdue', () => {
    test('completes every revision strictly before today and clears markers', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0'] }),
        { type: 'revision.completeOverdue', subject: 'Physics', today: TODAY }
      );
      assert.equal(result.changed, true);
      assert.equal(result.completedCount, 2);
      const revisions = state.subjects[0].studySessions[0].revisions;
      assert.deepEqual(
        revisions.map(revision => revision.completed),
        [true, true, false, false]
      );
      assert.deepEqual(state.dismissedRevisions, []);
    });

    test('is a no-op with nothing overdue', () => {
      const { result } = applyStudyCommand(buildState(), {
        type: 'revision.completeOverdue',
        subject: 'Physics',
        today: '2026-07-01'
      });
      assert.equal(result.changed, false);
    });
  });

  describe('revision.dismissOverdue', () => {
    test('adds markers for current overdue revisions', () => {
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'revision.dismissOverdue',
        subject: 'Physics',
        today: TODAY
      });
      assert.equal(result.changed, true);
      assert.deepEqual(state.dismissedRevisions.sort(), ['900-0', '900-1']);
    });

    test('already-dismissed markers are not duplicated', () => {
      const { state, result } = applyStudyCommand(
        buildState({ dismissedRevisions: ['900-0', '900-1'] }),
        { type: 'revision.dismissOverdue', subject: 'Physics', today: TODAY }
      );
      assert.equal(result.changed, false);
      assert.deepEqual(state.dismissedRevisions, ['900-0', '900-1']);
    });
  });

  describe('paper.add', () => {
    test('adds a paper preserving UUID chapter IDs verbatim', () => {
      const uuid = 'b9a7c3d2-1e2f-4a5b-8c6d-0f1e2d3c4b5a';
      const { state, result } = applyStudyCommand(buildState(), {
        type: 'paper.add',
        subject: 'Physics',
        id: 'uuid-paper',
        session: 'ON',
        year: 2025,
        paperNumber: '2',
        score: 72,
        hardChapters: [{ chapterId: uuid, chapterName: 'Waves', questionNumbers: ['Q3', 'Q5a'] }]
      });
      assert.equal(result.changed, true);
      const paper = state.subjects[0].pastPapers.at(-1);
      assert.equal(paper.hardChapters[0].chapterId, uuid);
      assert.deepEqual(paper.hardChapters[0].questionNumbers, ['Q3', 'Q5a']);
    });

    test('rejects out-of-range scores', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'paper.add', subject: 'Physics', id: 'x', session: 'ON', year: 2025, paperNumber: 2, score: 105 }),
        'INVALID_ARGUMENT'
      );
    });

    test('rejects non-integer years', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'paper.add', subject: 'Physics', id: 'x', session: 'ON', year: '2025', paperNumber: 2, score: 60 }),
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('paper.delete', () => {
    test('deletes one paper by ID', () => {
      const withPaper = buildState({
        subjects: [
          buildSubject({
            pastPapers: [{ id: 42, session: 'MJ', year: 2025, paperNumber: 2, score: '66', hardChapters: [] }]
          })
        ]
      });
      const { state, result } = applyStudyCommand(withPaper, { type: 'paper.delete', subject: 'Physics', paperId: 42 });
      assert.equal(result.changed, true);
      assert.deepEqual(state.subjects[0].pastPapers, []);
    });

    test('errors for unknown paper IDs', () => {
      assertDomainError(
        () => applyStudyCommand(buildState(), { type: 'paper.delete', subject: 'Physics', paperId: 42 }),
        'NOT_FOUND'
      );
    });
  });
});
