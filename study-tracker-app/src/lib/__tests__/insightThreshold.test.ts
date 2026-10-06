/**
 * Unit tests for src/lib/insightThreshold.ts
 *
 * All exports are pure functions — no native dependencies.
 */

import {
  checkInsightThreshold,
  extractThresholdTotals,
  MIN_FLASHCARDS,
  MIN_PAST_PAPERS,
  MIN_TIMER_HOURS,
} from '../insightThreshold';
import type { AggregatedStudyData, SubjectStats } from '../insightDataAggregator';

// ── Fixture Builders ────────────────────────────────────────────────────

function makeSubjectStats(overrides: Partial<SubjectStats> = {}): SubjectStats {
  return {
    subject_id: 'subj-1',
    subject_name: 'Biology',
    total_chapters: 5,
    completed_chapters: 2,
    chapters: [],
    flashcard_summary: { total: 0, by_confidence: { 0: 0, 1: 0, 2: 0 }, pct_correct_overall: null, studied_count: 0, never_studied_count: 0 },
    past_papers: [],
    timer_hours_total: 0,
    timer_hours_last_7d: 0,
    last_studied_date: null,
    ...overrides,
  };
}

function makeAggregated(overrides: Partial<AggregatedStudyData> = {}): AggregatedStudyData {
  return {
    generated_for: '2024-05-01',
    subjects: [],
    global: {
      total_subjects: 0,
      total_study_hours_7d: 0,
      total_study_hours_30d: 0,
      active_revision_streak: 0,
      days_since_first_session: 0,
    },
    ...overrides,
  };
}

function subjectWithCards(count: number): SubjectStats {
  return makeSubjectStats({
    total_chapters: 1,
    flashcard_summary: { total: count, by_confidence: { 0: count, 1: 0, 2: 0 }, pct_correct_overall: null, studied_count: 0, never_studied_count: count },
    last_studied_date: '2024-05-01',
  });
}

function subjectWithPapers(count: number): SubjectStats {
  return makeSubjectStats({
    total_chapters: 1,
    past_papers: Array.from({ length: count }, (_, i) => ({
      year: 2024,
      session: 'MJ' as const,
      score_pct: 70,
      difficult_chapters: [],
    })),
    last_studied_date: '2024-05-01',
  });
}

function subjectWithTimer(hours: number): SubjectStats {
  return makeSubjectStats({
    total_chapters: 1,
    timer_hours_total: hours,
    timer_hours_last_7d: hours,
    last_studied_date: '2024-05-01',
  });
}

// ── Constants ───────────────────────────────────────────────────────────

describe('constants', () => {
  it('MIN_FLASHCARDS is 5', () => {
    expect(MIN_FLASHCARDS).toBe(5);
  });

  it('MIN_PAST_PAPERS is 1', () => {
    expect(MIN_PAST_PAPERS).toBe(1);
  });

  it('MIN_TIMER_HOURS is 1', () => {
    expect(MIN_TIMER_HOURS).toBe(1);
  });
});

// ── extractThresholdTotals ──────────────────────────────────────────────

describe('extractThresholdTotals', () => {
  it('returns zeroes for empty subjects', () => {
    const totals = extractThresholdTotals(makeAggregated());
    expect(totals).toEqual({
      subjectsWithChapter: 0,
      flashcards: 0,
      pastPapers: 0,
      timerHours: 0,
    });
  });

  it('counts subjects with at least one chapter', () => {
    const data = makeAggregated({
      subjects: [
        makeSubjectStats({ total_chapters: 3 }),
        makeSubjectStats({ subject_id: 'subj-2', total_chapters: 0 }),
      ],
    });
    expect(extractThresholdTotals(data).subjectsWithChapter).toBe(1);
  });

  it('sums flashcard totals correctly', () => {
    const data = makeAggregated({
      subjects: [
        subjectWithCards(3),
        subjectWithCards(2),
      ],
    });
    expect(extractThresholdTotals(data).flashcards).toBe(5);
  });

  it('sums past paper counts correctly', () => {
    const data = makeAggregated({
      subjects: [
        subjectWithPapers(2),
        subjectWithPapers(1),
      ],
    });
    expect(extractThresholdTotals(data).pastPapers).toBe(3);
  });

  it('sums timer hours correctly', () => {
    const data = makeAggregated({
      subjects: [
        subjectWithTimer(1.5),
        subjectWithTimer(0.5),
      ],
    });
    expect(extractThresholdTotals(data).timerHours).toBe(2.0);
  });
});

// ── checkInsightThreshold ───────────────────────────────────────────────

describe('checkInsightThreshold', () => {
  it('returns ready: false with reason when no subjects have chapters', () => {
    const result = checkInsightThreshold(makeAggregated());
    expect(result.ready).toBe(false);
    expect(result.reason).toContain('Add a subject');
    expect(result.totals.subjectsWithChapter).toBe(0);
  });

  it('returns ready: false with shortfall when below all thresholds', () => {
    const data = makeAggregated({
      subjects: [subjectWithCards(2)], // 2 flashcards, 0 papers, 0 hours
    });
    const result = checkInsightThreshold(data);
    expect(result.ready).toBe(false);
    expect(result.shortfall).toBeDefined();
    expect(result.shortfall!.flashcards).toBe(3); // need 3 more
    expect(result.shortfall!.papers).toBe(1); // need 1 paper
    expect(result.shortfall!.hours).toBe(1); // need 1 hour
  });

  it('returns ready: true when flashcard threshold is met', () => {
    const data = makeAggregated({
      subjects: [subjectWithCards(5)],
    });
    expect(checkInsightThreshold(data).ready).toBe(true);
  });

  it('returns ready: true when past paper threshold is met', () => {
    const data = makeAggregated({
      subjects: [subjectWithPapers(1)],
    });
    expect(checkInsightThreshold(data).ready).toBe(true);
  });

  it('returns ready: true when timer hour threshold is met', () => {
    const data = makeAggregated({
      subjects: [subjectWithTimer(1)],
    });
    expect(checkInsightThreshold(data).ready).toBe(true);
  });

  it('returns ready: true when multiple criteria are met across subjects', () => {
    const data = makeAggregated({
      subjects: [
        subjectWithCards(3),
        subjectWithPapers(1),
      ],
    });
    expect(checkInsightThreshold(data).ready).toBe(true);
  });

  it('returns correct shortfall when partially meeting criteria', () => {
    const data = makeAggregated({
      subjects: [subjectWithTimer(0.3)], // 0.3 hours
    });
    const result = checkInsightThreshold(data);
    expect(result.ready).toBe(false);
    // 0.3 timer hours means still need 1 hour (rounded up)
    expect(result.shortfall!.hours).toBe(1);
    expect(result.shortfall!.flashcards).toBe(5);
    expect(result.shortfall!.papers).toBe(1);
  });

  it('includes totals in the result', () => {
    const data = makeAggregated({
      subjects: [subjectWithCards(3)],
    });
    const result = checkInsightThreshold(data);
    expect(result.totals.flashcards).toBe(3);
    expect(result.totals.subjectsWithChapter).toBe(1);
  });

  it('builds a user-friendly reason message with shortfall', () => {
    const data = makeAggregated({
      subjects: [subjectWithCards(2)],
    });
    const result = checkInsightThreshold(data);
    expect(result.reason).toMatch(/Almost there/);
    expect(result.reason).toContain('3 more flashcards');
    expect(result.reason).toContain('1 past paper');
    expect(result.reason).toContain('1 hour of study time');
  });

  it('returns singular form for single-item shortfalls', () => {
    const data = makeAggregated({
      subjects: [makeSubjectStats({ total_chapters: 1, flashcard_summary: { total: 4, by_confidence: { 0: 4, 1: 0, 2: 0 }, pct_correct_overall: null, studied_count: 0, never_studied_count: 4 } })],
    });
    const result = checkInsightThreshold(data);
    expect(result.reason).toContain('1 more flashcard');
  });

  it('returns "or" for exactly two shortfall categories', () => {
    const data = makeAggregated({
      subjects: [makeSubjectStats({ total_chapters: 1 })],
    });
    const result = checkInsightThreshold(data);
    // 5 flashcards + 1 paper + 1 hour → uses commas and "or" for the last
    expect(result.reason).toContain('5 more flashcards');
    expect(result.reason).toContain('1 past paper');
    expect(result.reason).toContain('or 1 hour');
    expect(result.reason).toContain(', ');
  });

  it('returns correct shortfall when timer hours are fractional', () => {
    const data = makeAggregated({
      subjects: [subjectWithTimer(0.5)],
    });
    const result = checkInsightThreshold(data);
    expect(result.shortfall!.hours).toBe(1); // floor(0.5) = 0, need 1
  });
});
