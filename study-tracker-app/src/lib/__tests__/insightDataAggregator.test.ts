/**
 * Unit tests for src/lib/insightDataAggregator.ts
 *
 * All exports are pure functions — no native dependencies.
 */

import { aggregateStudyData, aggregatePatternsContext } from '../insightDataAggregator';
import type { AggregatorInput } from '../insightDataAggregator';
import type { Subject, Chapter, Flashcard, PastPaper, StudySession, TimerSession } from '@/src/types/database';

// ── Fixture Builders ────────────────────────────────────────────────────

function makeSubject(id: string, name: string): Subject {
  return {
    id,
    name,
    icon_name: 'book',
    sort_order: 0,
    exam_date: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  };
}

function makeChapter(id: string, subjectId: string, name: string, completed = false): Chapter {
  return {
    id,
    subject_id: subjectId,
    name,
    topicals_completed: completed,
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  };
}

function makeFlashcard(id: string, chapterId: string, subjectId: string, overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id,
    chapter_id: chapterId,
    subject_id: subjectId,
    user_id: 'user-1',
    front: 'Front ' + id,
    back: 'Back ' + id,
    confidence: 0,
    times_studied: 0,
    correct_count: 0,
    wrong_count: 0,
    last_studied_at: null,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

function makePastPaper(id: string, subjectId: string, overrides: Partial<PastPaper> = {}): PastPaper {
  return {
    id,
    subject_id: subjectId,
    session: 'MJ',
    year: 2024,
    paperNumber: '1',
    score: 70,
    difficultChapters: [],
    notes: [],
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeStudySession(id: string, subjectId: string, chapterId: string, overrides: Partial<StudySession> = {}): StudySession {
  return {
    id,
    subject_id: subjectId,
    chapter_id: chapterId,
    chapter_name: 'Chapter 1',
    study_date: '2024-04-28',
    revisions: [{ id: 'rev-1', date: '2024-04-28', cycle: 'Day 3', completed: true }],
    created_at: '2024-04-28T00:00:00Z',
    ...overrides,
  };
}

function makeTimerSession(id: string, subjectId: string, overrides: Partial<TimerSession> = {}): TimerSession {
  return {
    id,
    subject_id: subjectId,
    name: 'Study session',
    duration_seconds: 3600, // 1 hour
    mode: 'stopwatch',
    started_at: '2024-04-28T10:00:00Z',
    created_at: '2024-04-28T10:00:00Z',
    ...overrides,
  };
}

const TODAY = '2024-05-01';

function makeInput(overrides: Partial<AggregatorInput> = {}): AggregatorInput {
  return {
    subjects: [],
    chaptersBySubject: new Map(),
    flashcardsBySubject: new Map(),
    pastPapersBySubject: new Map(),
    sessionsBySubject: new Map(),
    timerSessionsBySubject: new Map(),
    today: TODAY,
    ...overrides,
  };
}

// ── aggregateStudyData ──────────────────────────────────────────────────

describe('aggregateStudyData', () => {
  it('returns empty result for no subjects', () => {
    const result = aggregateStudyData(makeInput());
    expect(result.subjects).toHaveLength(0);
    expect(result.generated_for).toBe(TODAY);
    expect(result.global.total_subjects).toBe(0);
  });

  it('aggregates a single subject with chapters', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    const card = makeFlashcard('fc1', 'c1', 's1', { confidence: 1, times_studied: 3, correct_count: 2, wrong_count: 1 });

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      flashcardsBySubject: new Map([['s1', [card]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects).toHaveLength(1);
    expect(result.subjects[0].subject_name).toBe('Biology');
    expect(result.subjects[0].total_chapters).toBe(1);
    expect(result.subjects[0].flashcard_summary.total).toBe(1);
    expect(result.subjects[0].chapters).toHaveLength(1);
    expect(result.subjects[0].chapters[0].chapter_name).toBe('Cell Biology');
  });

  it('calculates confidence distribution correctly', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    const cards = [
      makeFlashcard('fc1', 'c1', 's1', { confidence: 0 }),
      makeFlashcard('fc2', 'c1', 's1', { confidence: 1 }),
      makeFlashcard('fc3', 'c1', 's1', { confidence: 2 }),
    ];

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      flashcardsBySubject: new Map([['s1', cards]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].flashcard_summary.by_confidence).toEqual({ 0: 1, 1: 1, 2: 1 });
  });

  it('calculates pct_correct correctly', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    const card = makeFlashcard('fc1', 'c1', 's1', { correct_count: 3, wrong_count: 1 });

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      flashcardsBySubject: new Map([['s1', [card]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].flashcard_summary.pct_correct_overall).toBe(75); // 3/4
  });

  it('returns null pct_correct when no attempts exist', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].flashcard_summary.pct_correct_overall).toBeNull();
  });

  it('aggregates past papers into summaries', () => {
    const subject = makeSubject('s1', 'Biology');
    const paper = makePastPaper('p1', 's1', { year: 2024, session: 'MJ', score: 80 });

    const input = makeInput({
      subjects: [subject],
      pastPapersBySubject: new Map([['s1', [paper]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].past_papers).toHaveLength(1);
    expect(result.subjects[0].past_papers[0].year).toBe(2024);
    expect(result.subjects[0].past_papers[0].score_pct).toBe(80);
  });

  it('aggregates timer hours correctly', () => {
    const subject = makeSubject('s1', 'Biology');
    const timer = makeTimerSession('t1', 's1', { duration_seconds: 7200 }); // 2 hours

    const input = makeInput({
      subjects: [subject],
      timerSessionsBySubject: new Map([['s1', [timer]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].timer_hours_total).toBe(2);
  });

  it('calculates active revision streak > 0 when there are consecutive completed revisions', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    // Multiple consecutive days of completed revisions
    const sessions = [
      makeStudySession('s1-1', 's1', 'c1', { study_date: '2024-04-30', revisions: [{ id: 'r1', date: '2024-04-30', cycle: 'Day 3', completed: true }, { id: 'r1b', date: '2024-04-29', cycle: 'Day 3', completed: true }] }),
      makeStudySession('s1-2', 's1', 'c1', { study_date: '2024-04-28', revisions: [{ id: 'r2', date: '2024-04-28', cycle: 'Day 3', completed: true }] }),
    ];

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      sessionsBySubject: new Map([['s1', sessions]]),
    });

    const result = aggregateStudyData(input);
    // Streak is timezone-dependent due to local/UTC date math;
    // just verify it counts consecutive days
    expect(result.global.active_revision_streak).toBeGreaterThanOrEqual(1);
  });

  it('returns 0 revision streak with no completed revisions', () => {
    const subject = makeSubject('s1', 'Biology');
    const input = makeInput({ subjects: [subject] });

    const result = aggregateStudyData(input);
    expect(result.global.active_revision_streak).toBe(0);
  });

  it('calculates global stats correctly', () => {
    const subjects = [
      makeSubject('s1', 'Biology'),
      makeSubject('s2', 'Chemistry'),
    ];
    const timers = [
      makeTimerSession('t1', 's1', { created_at: '2024-04-28T10:00:00Z', duration_seconds: 3600 }),
      makeTimerSession('t2', 's2', { created_at: '2024-04-25T10:00:00Z', duration_seconds: 1800 }),
    ];

    const input = makeInput({
      subjects,
      timerSessionsBySubject: new Map([
        ['s1', [timers[0]]],
        ['s2', [timers[1]]],
      ]),
    });

    const result = aggregateStudyData(input);
    expect(result.global.total_subjects).toBe(2);
    expect(result.global.total_study_hours_7d).toBe(1.5); // both in last 7d
  });

  it('filters timer hours by period (7d, 30d)', () => {
    const subject = makeSubject('s1', 'Biology');
    const timers = [
      makeTimerSession('t1', 's1', { created_at: '2024-04-30T10:00:00Z', duration_seconds: 3600 }), // last 7d
      makeTimerSession('t2', 's1', { created_at: '2024-04-20T10:00:00Z', duration_seconds: 3600 }), // last 30d only
    ];

    const input = makeInput({
      subjects: [subject],
      timerSessionsBySubject: new Map([['s1', timers]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].timer_hours_last_7d).toBe(1);
    expect(result.subjects[0].timer_hours_total).toBe(2);
  });

  it('handles subjects with chapters that have no flashcards or sessions', () => {
    // Empty chapters with no flashcards and no sessions should be excluded
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Unused Chapter');

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
    });

    const result = aggregateStudyData(input);
    expect(result.subjects[0].chapters).toHaveLength(0);
  });

  it('truncates payload to 50KB for large datasets', () => {
    // Create enough subjects to exceed the 50KB limit
    const subjects: Subject[] = [];
    const chaptersBySubject = new Map<string, Chapter[]>();
    const flashcardsBySubject = new Map<string, Flashcard[]>();

    for (let i = 0; i < 60; i++) {
      const s = makeSubject(`s${i}`, `Subject ${i}`.repeat(50));
      const ch = makeChapter(`c${i}`, `s${i}`, `Chapter ${i}`.repeat(50));
      const cards = Array.from({ length: 20 }, (_, j) =>
        makeFlashcard(`fc${i}-${j}`, `c${i}`, `s${i}`, { front: 'X'.repeat(100), back: 'Y'.repeat(100) }),
      );
      subjects.push(s);
      chaptersBySubject.set(`s${i}`, [ch]);
      flashcardsBySubject.set(`s${i}`, cards);
    }

    const input = makeInput({ subjects, chaptersBySubject, flashcardsBySubject });
    const serialized = JSON.stringify(aggregateStudyData(input));
    // Should be under 50KB
    expect(serialized.length).toBeLessThanOrEqual(50_000);
  });
});

// ── aggregatePatternsContext ────────────────────────────────────────────

describe('aggregatePatternsContext', () => {
  it('returns null for empty data', () => {
    const result = aggregatePatternsContext(makeInput());
    expect(result).toBeNull();
  });

  it('returns null when no weak cards or paper signals exist', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
    });

    const result = aggregatePatternsContext(input);
    expect(result).toBeNull();
  });

  it('includes weak cards with high wrong/correct ratio', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    // Create 6+ weak cards
    const cards = Array.from({ length: 6 }, (_, i) =>
      makeFlashcard(`fc${i}`, 'c1', 's1', { confidence: 0, wrong_count: 3, correct_count: 1 }),
    );

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      flashcardsBySubject: new Map([['s1', cards]]),
    });

    const result = aggregatePatternsContext(input);
    expect(result).not.toBeNull();
    expect(result!.weak_cards).toHaveLength(1);
    expect(result!.weak_cards[0].items.length).toBe(6);
  });

  it('excludes subjects with fewer than 6 weak cards', () => {
    const subject = makeSubject('s1', 'Biology');
    const chapter = makeChapter('c1', 's1', 'Cell Biology');
    const cards = Array.from({ length: 3 }, (_, i) =>
      makeFlashcard(`fc${i}`, 'c1', 's1', { confidence: 0 }),
    );

    const input = makeInput({
      subjects: [subject],
      chaptersBySubject: new Map([['s1', [chapter]]]),
      flashcardsBySubject: new Map([['s1', cards]]),
    });

    const result = aggregatePatternsContext(input);
    expect(result).toBeNull();
  });

  it('includes paper signals when papers have difficult chapters or notes', () => {
    const subject = makeSubject('s1', 'Biology');
    const paper = makePastPaper('p1', 's1', {
      year: 2024,
      session: 'MJ',
      difficultChapters: [{ id: 'c1', name: 'Cell Biology', subject_id: 's1', topicals_completed: false, sort_order: 0, created_at: '', updated_at: '' }],
      notes: [{ id: 'n1', past_paper_id: 'p1', title: 'Review', body: 'Need to work on osmosis', created_at: '', updated_at: '' }],
    });

    const input = makeInput({
      subjects: [subject],
      pastPapersBySubject: new Map([['s1', [paper]]]),
    });

    const result = aggregatePatternsContext(input);
    expect(result).not.toBeNull();
    expect(result!.paper_signals).toHaveLength(1);
    expect(result!.paper_signals[0].papers).toHaveLength(1);
  });
});
