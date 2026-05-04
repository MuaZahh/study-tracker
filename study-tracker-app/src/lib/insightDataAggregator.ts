// Pure data aggregation for AI insights.
// No React, no side effects. Transforms boot/cache data into a compact
// payload suitable for the generate-ai-insights Edge Function.

import type { Subject, Chapter, Flashcard, PastPaper, StudySession, TimerSession } from '@/src/types/database';

// ── Exported Types ──────────────────────────────────────────────────────────

export interface AggregatedStudyData {
  readonly generated_for: string; // ISO date (YYYY-MM-DD)
  readonly subjects: readonly SubjectStats[];
  readonly global: GlobalStats;
}

export interface SubjectStats {
  readonly subject_id: string;
  readonly subject_name: string;
  readonly total_chapters: number;
  readonly completed_chapters: number;
  readonly chapters: readonly ChapterStats[];
  readonly flashcard_summary: FlashcardSummary;
  readonly past_papers: readonly PastPaperSummary[];
  readonly timer_hours_total: number;
  readonly timer_hours_last_7d: number;
  readonly last_studied_date: string | null;
}

export interface ChapterStats {
  readonly chapter_id: string;
  readonly chapter_name: string;
  readonly is_complete: boolean;
  readonly flashcard_count: number;
  readonly confidence_distribution: ConfidenceDistribution;
  readonly pct_correct: number | null;
  readonly study_session_count: number;
  readonly last_revision_date: string | null;
  readonly days_since_last_revision: number | null;
}

export interface ConfidenceDistribution {
  readonly 0: number; // unseen
  readonly 1: number; // weak
  readonly 2: number; // strong
}

export interface FlashcardSummary {
  readonly total: number;
  readonly by_confidence: ConfidenceDistribution;
  readonly pct_correct_overall: number | null;
  readonly studied_count: number;
  readonly never_studied_count: number;
}

export interface PastPaperSummary {
  readonly year: number;
  readonly session: string;
  readonly score_pct: number | null;
  readonly difficult_chapters: readonly string[];
}

export interface GlobalStats {
  readonly total_subjects: number;
  readonly total_study_hours_7d: number;
  readonly total_study_hours_30d: number;
  readonly active_revision_streak: number;
  readonly days_since_first_session: number;
}

// ── Input ───────────────────────────────────────────────────────────────────

export interface AggregatorInput {
  readonly subjects: readonly Subject[];
  readonly chaptersBySubject: ReadonlyMap<string, readonly Chapter[]>;
  readonly flashcardsBySubject: ReadonlyMap<string, readonly Flashcard[]>;
  readonly pastPapersBySubject: ReadonlyMap<string, readonly PastPaper[]>;
  readonly sessionsBySubject: ReadonlyMap<string, readonly StudySession[]>;
  readonly timerSessionsBySubject: ReadonlyMap<string, readonly TimerSession[]>;
  readonly today: string; // YYYY-MM-DD
}

// ── Constants ───────────────────────────────────────────────────────────────

const MAX_PAYLOAD_BYTES = 50_000;
const MAX_SUBJECTS = 50;
const MAX_CHAPTERS_PER_SUBJECT = 100;

/** Extra payload for AI pattern mining (concept clusters + paper themes); server caps total POST size. */
const MAX_PATTERNS_CONTEXT_BYTES = 42_000;
const MAX_PATTERN_WEAK_CARDS_TOTAL = 120;
const MAX_PATTERN_WEAK_PER_SUBJECT = 45;
const MAX_CARD_FRONT_CHARS = 110;
const MAX_PAPERS_SIGNALS_TOTAL = 32;
const MAX_NOTE_CHARS = 260;

export interface PatternsContextPayload {
  weak_cards: {
    subject_id: string;
    subject_name: string;
    items: {
      id: string;
      chapter_id: string;
      chapter_name: string;
      front_preview: string;
      confidence: 0 | 1 | 2;
      wrong_count: number;
      correct_count: number;
    }[];
  }[];
  paper_signals: {
    subject_id: string;
    subject_name: string;
    papers: {
      year: number;
      session: string;
      difficult_chapters: string[];
      notes_preview: string[];
    }[];
  }[];
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function daysAgo(dateStr: string, todayStr: string): number {
  const d = new Date(dateStr + 'T00:00:00');
  const t = new Date(todayStr + 'T00:00:00');
  return Math.max(0, Math.round((t.getTime() - d.getTime()) / 86_400_000));
}

function nDaysAgoStr(todayStr: string, n: number): string {
  const d = new Date(todayStr + 'T00:00:00');
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function emptyConfidence(): ConfidenceDistribution {
  return { 0: 0, 1: 0, 2: 0 };
}

function buildConfidenceDistribution(cards: readonly Flashcard[]): ConfidenceDistribution {
  let c0 = 0;
  let c1 = 0;
  let c2 = 0;
  for (const card of cards) {
    if (card.confidence === 0) c0++;
    else if (card.confidence === 1) c1++;
    else c2++;
  }
  return { 0: c0, 1: c1, 2: c2 };
}

function computePctCorrect(cards: readonly Flashcard[]): number | null {
  let totalCorrect = 0;
  let totalWrong = 0;
  for (const card of cards) {
    totalCorrect += card.correct_count;
    totalWrong += card.wrong_count;
  }
  const totalAttempts = totalCorrect + totalWrong;
  if (totalAttempts === 0) return null;
  return Math.round((totalCorrect / totalAttempts) * 100);
}

function computeRevisionStreak(
  allSessions: readonly StudySession[],
  todayStr: string,
): number {
  const completedDates = new Set<string>();
  for (const session of allSessions) {
    for (const r of session.revisions) {
      if (r.completed) completedDates.add(r.date);
    }
  }
  if (completedDates.size === 0) return 0;

  // Check yesterday first, then go backwards
  const d = new Date(todayStr + 'T00:00:00');
  // Include today if it has completions
  let streak = 0;
  if (completedDates.has(todayStr)) {
    streak = 1;
    d.setDate(d.getDate() - 1);
  } else {
    d.setDate(d.getDate() - 1);
  }

  while (completedDates.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

function computeTimerHours(
  sessions: readonly TimerSession[],
  sinceDate: string | null,
): number {
  let totalSeconds = 0;
  for (const t of sessions) {
    if (sinceDate !== null) {
      const sessionDate = t.created_at.slice(0, 10);
      if (sessionDate < sinceDate) continue;
    }
    totalSeconds += t.duration_seconds;
  }
  return Math.round((totalSeconds / 3600) * 100) / 100;
}

function findLastStudiedDate(
  sessions: readonly StudySession[],
  timerSessions: readonly TimerSession[],
): string | null {
  let latest: string | null = null;
  for (const s of sessions) {
    for (const r of s.revisions) {
      if (r.completed && (latest === null || r.date > latest)) {
        latest = r.date;
      }
    }
  }
  for (const t of timerSessions) {
    const d = t.created_at.slice(0, 10);
    if (latest === null || d > latest) {
      latest = d;
    }
  }
  return latest;
}

function findDaysSinceFirstSession(
  allSessions: readonly StudySession[],
  allTimerSessions: readonly TimerSession[],
  todayStr: string,
): number {
  let earliest: string | null = null;
  for (const s of allSessions) {
    if (earliest === null || s.study_date < earliest) {
      earliest = s.study_date;
    }
  }
  for (const t of allTimerSessions) {
    const d = t.created_at.slice(0, 10);
    if (earliest === null || d < earliest) {
      earliest = d;
    }
  }
  if (earliest === null) return 0;
  return daysAgo(earliest, todayStr);
}

function findLastRevisionDateForChapter(
  sessions: readonly StudySession[],
  chapterId: string,
): string | null {
  let latest: string | null = null;
  for (const s of sessions) {
    if (s.chapter_id !== chapterId) continue;
    for (const r of s.revisions) {
      if (r.completed && (latest === null || r.date > latest)) {
        latest = r.date;
      }
    }
  }
  return latest;
}

// ── Aggregation ─────────────────────────────────────────────────────────────

function buildChapterStats(
  chapter: Chapter,
  chapterFlashcards: readonly Flashcard[],
  sessions: readonly StudySession[],
  todayStr: string,
): ChapterStats {
  const sessionCount = sessions.filter(s => s.chapter_id === chapter.id).length;
  const lastRevDate = findLastRevisionDateForChapter(sessions, chapter.id);

  return {
    chapter_id: chapter.id,
    chapter_name: chapter.name,
    is_complete: chapter.topicals_completed,
    flashcard_count: chapterFlashcards.length,
    confidence_distribution: buildConfidenceDistribution(chapterFlashcards),
    pct_correct: computePctCorrect(chapterFlashcards),
    study_session_count: sessionCount,
    last_revision_date: lastRevDate,
    days_since_last_revision: lastRevDate !== null ? daysAgo(lastRevDate, todayStr) : null,
  };
}

function buildSubjectStats(
  subject: Subject,
  chapters: readonly Chapter[],
  flashcards: readonly Flashcard[],
  pastPapers: readonly PastPaper[],
  sessions: readonly StudySession[],
  timerSessions: readonly TimerSession[],
  todayStr: string,
): SubjectStats {
  // Group flashcards by chapter
  const flashcardsByChapter = new Map<string, Flashcard[]>();
  for (const card of flashcards) {
    const list = flashcardsByChapter.get(card.chapter_id) ?? [];
    list.push(card);
    flashcardsByChapter.set(card.chapter_id, list);
  }

  // Only include chapters that have flashcards or sessions (signal)
  const cappedChapters = chapters.slice(0, MAX_CHAPTERS_PER_SUBJECT);
  const chapterStats: ChapterStats[] = [];
  for (const ch of cappedChapters) {
    const chCards = flashcardsByChapter.get(ch.id) ?? [];
    const hasSessions = sessions.some(s => s.chapter_id === ch.id);
    if (chCards.length === 0 && !hasSessions) continue;
    chapterStats.push(buildChapterStats(ch, chCards, sessions, todayStr));
  }

  const sevenDaysAgo = nDaysAgoStr(todayStr, 7);

  // Flashcard summary
  const studiedCount = flashcards.filter(c => c.times_studied > 0).length;
  const flashcardSummary: FlashcardSummary = {
    total: flashcards.length,
    by_confidence: buildConfidenceDistribution(flashcards),
    pct_correct_overall: computePctCorrect(flashcards),
    studied_count: studiedCount,
    never_studied_count: flashcards.length - studiedCount,
  };

  // Past paper summaries
  const paperSummaries: PastPaperSummary[] = pastPapers.map(p => ({
    year: p.year,
    session: p.session,
    score_pct: p.score,
    difficult_chapters: p.difficultChapters.map(ch => ch.name),
  }));

  return {
    subject_id: subject.id,
    subject_name: subject.name,
    total_chapters: chapters.length,
    completed_chapters: chapters.filter(ch => ch.topicals_completed).length,
    chapters: chapterStats,
    flashcard_summary: flashcardSummary,
    past_papers: paperSummaries,
    timer_hours_total: computeTimerHours(timerSessions, null),
    timer_hours_last_7d: computeTimerHours(timerSessions, sevenDaysAgo),
    last_studied_date: findLastStudiedDate(sessions, timerSessions),
  };
}

// ── Main Export ─────────────────────────────────────────────────────────────

/**
 * Aggregate study data from boot/cache into a compact payload for AI insights.
 * Pure function — no side effects, no network calls.
 */
export function aggregateStudyData(input: AggregatorInput): AggregatedStudyData {
  const { subjects, chaptersBySubject, flashcardsBySubject, pastPapersBySubject, sessionsBySubject, timerSessionsBySubject, today } = input;

  // Collect all sessions for global stats
  const allSessions: StudySession[] = [];
  const allTimerSessions: TimerSession[] = [];
  for (const s of subjects) {
    const sessions = sessionsBySubject.get(s.id) ?? [];
    const timers = timerSessionsBySubject.get(s.id) ?? [];
    allSessions.push(...sessions);
    allTimerSessions.push(...timers);
  }

  // Build per-subject stats (capped)
  const cappedSubjects = subjects.slice(0, MAX_SUBJECTS);
  let subjectStatsList: SubjectStats[] = cappedSubjects.map(subject =>
    buildSubjectStats(
      subject,
      [...(chaptersBySubject.get(subject.id) ?? [])],
      [...(flashcardsBySubject.get(subject.id) ?? [])],
      [...(pastPapersBySubject.get(subject.id) ?? [])],
      [...(sessionsBySubject.get(subject.id) ?? [])],
      [...(timerSessionsBySubject.get(subject.id) ?? [])],
      today,
    ),
  );

  const sevenDaysAgo = nDaysAgoStr(today, 7);
  const thirtyDaysAgo = nDaysAgoStr(today, 30);

  const global: GlobalStats = {
    total_subjects: subjects.length,
    total_study_hours_7d: computeTimerHours(allTimerSessions, sevenDaysAgo),
    total_study_hours_30d: computeTimerHours(allTimerSessions, thirtyDaysAgo),
    active_revision_streak: computeRevisionStreak(allSessions, today),
    days_since_first_session: findDaysSinceFirstSession(allSessions, allTimerSessions, today),
  };

  let result: AggregatedStudyData = {
    generated_for: today,
    subjects: subjectStatsList,
    global,
  };

  // Hard cap: if serialized > 50KB, truncate least-active subjects
  let serialized = JSON.stringify(result);
  if (serialized.length > MAX_PAYLOAD_BYTES) {
    // Sort by activity: subjects with more recent study dates first
    const sorted = [...subjectStatsList].sort((a, b) => {
      if (a.last_studied_date === null && b.last_studied_date === null) return 0;
      if (a.last_studied_date === null) return 1;
      if (b.last_studied_date === null) return -1;
      return b.last_studied_date.localeCompare(a.last_studied_date);
    });

    // Remove subjects from least active until under limit
    let trimmed = [...sorted];
    while (trimmed.length > 1) {
      trimmed = trimmed.slice(0, trimmed.length - 1);
      const candidate: AggregatedStudyData = {
        generated_for: today,
        subjects: trimmed,
        global,
      };
      serialized = JSON.stringify(candidate);
      if (serialized.length <= MAX_PAYLOAD_BYTES) {
        result = candidate;
        break;
      }
    }

    // If still too large with 1 subject, use what we have
    if (serialized.length > MAX_PAYLOAD_BYTES) {
      result = {
        generated_for: today,
        subjects: trimmed,
        global,
      };
    }
  }

  return result;
}

function isWeakFlashcard(fc: Flashcard): boolean {
  if (fc.confidence === 0 || fc.confidence === 1) return true;
  return fc.confidence === 2 && fc.wrong_count >= 4;
}

function truncateText(s: string, maxLen: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen - 1)}…`;
}

/**
 * Dense context slice for AI pattern threads (weak card fronts + paper scratchpads).
 * Returns null when there is nothing useful to analyse.
 */
export function aggregatePatternsContext(input: AggregatorInput): PatternsContextPayload | null {
  const { subjects, chaptersBySubject, flashcardsBySubject, pastPapersBySubject } = input;

  const chapterNameBySubject = new Map<string, Map<string, string>>();
  for (const s of subjects) {
    const m = new Map<string, string>();
    for (const ch of chaptersBySubject.get(s.id) ?? []) {
      m.set(ch.id, ch.name);
    }
    chapterNameBySubject.set(s.id, m);
  }

  /** Per-subject weak-card buckets (needs ≥6 signals per bucket for clustering). */
  let weak_cards: PatternsContextPayload['weak_cards'] = [];

  for (const subject of subjects.slice(0, MAX_SUBJECTS)) {
    const flashcards = flashcardsBySubject.get(subject.id) ?? [];
    const chMap = chapterNameBySubject.get(subject.id) ?? new Map<string, string>();
    const filtered = flashcards.filter(isWeakFlashcard);
    filtered.sort((a, b) => {
      const wa = a.wrong_count / Math.max(1, a.correct_count + a.wrong_count);
      const wb = b.wrong_count / Math.max(1, b.correct_count + b.wrong_count);
      if (wb !== wa) return wb - wa;
      if (b.wrong_count !== a.wrong_count) return b.wrong_count - a.wrong_count;
      return (a.confidence ?? 99) - (b.confidence ?? 99);
    });
    const items = filtered.slice(0, MAX_PATTERN_WEAK_PER_SUBJECT).map(fc => ({
      id: fc.id,
      chapter_id: fc.chapter_id,
      chapter_name: chMap.get(fc.chapter_id) ?? 'Chapter',
      front_preview: truncateText(fc.front, MAX_CARD_FRONT_CHARS),
      confidence: fc.confidence,
      wrong_count: fc.wrong_count,
      correct_count: fc.correct_count,
    }));

    if (items.length >= 6) {
      weak_cards.push({ subject_id: subject.id, subject_name: subject.name, items });
    }
  }

  const pooledRows = weak_cards.flatMap(b =>
    b.items.map(item => ({
      sid: b.subject_id,
      sname: b.subject_name,
      item,
    })),
  );
  if (pooledRows.length > MAX_PATTERN_WEAK_CARDS_TOTAL) {
    const sortedRows = [...pooledRows];
    sortedRows.sort((a, b) => {
      const ra = a.item.wrong_count / Math.max(1, a.item.correct_count + a.item.wrong_count);
      const rb = b.item.wrong_count / Math.max(1, b.item.correct_count + b.item.wrong_count);
      if (rb !== ra) return rb - ra;
      return b.item.wrong_count - a.item.wrong_count;
    });
    const keep = new Set(
      sortedRows.slice(0, MAX_PATTERN_WEAK_CARDS_TOTAL).map(p => `${p.sid}:${p.item.id}`),
    );
    weak_cards = weak_cards
      .map(b => ({
        ...b,
        items: b.items.filter(it => keep.has(`${b.subject_id}:${it.id}`)),
      }))
      .filter(b => b.items.length >= 6);
  }

  let paper_signals_mut: PatternsContextPayload['paper_signals'] = [];
  let paperCount = 0;
  outer: for (const subject of subjects.slice(0, MAX_SUBJECTS)) {
    if (paperCount >= MAX_PAPERS_SIGNALS_TOTAL) break;
    const papers = pastPapersBySubject.get(subject.id) ?? [];
    const rowPapers: PatternsContextPayload['paper_signals'][0]['papers'] = [];
    for (const p of papers) {
      if (paperCount >= MAX_PAPERS_SIGNALS_TOTAL) break outer;
      const noteBodies = (p.notes ?? [])
        .map(n => truncateText(`${n.title}: ${n.body}`, MAX_NOTE_CHARS))
        .filter(Boolean);
      const diffs = (p.difficultChapters ?? []).map(ch => ch.name);
      if (noteBodies.length === 0 && diffs.length === 0) continue;
      rowPapers.push({
        year: p.year,
        session: p.session,
        difficult_chapters: diffs.slice(0, 8),
        notes_preview: noteBodies.slice(0, 4),
      });
      paperCount++;
    }
    if (rowPapers.length >= 1) {
      paper_signals_mut.push({ subject_id: subject.id, subject_name: subject.name, papers: rowPapers });
    }
  }

  if (weak_cards.length === 0 && paper_signals_mut.length === 0) return null;

  let payload: PatternsContextPayload = { weak_cards, paper_signals: paper_signals_mut };

  for (let iter = 0; iter < 48 && JSON.stringify(payload).length > MAX_PATTERNS_CONTEXT_BYTES; iter++) {
    if (weak_cards.length > 0) {
      const richest = weak_cards.reduce((best, b, bi, arr) =>
        b.items.length > arr[best].items.length ? bi : best,
      0);
      if (weak_cards[richest].items.length > 6) {
        weak_cards = weak_cards.map((b, i) =>
          i === richest ? { ...b, items: b.items.slice(0, -1) } : b,
        );
      } else {
        weak_cards = weak_cards.filter((_, i) => i !== richest);
      }
      weak_cards = weak_cards.filter(b => b.items.length >= 6);
    } else if (paper_signals_mut.length > 1) {
      paper_signals_mut = paper_signals_mut.slice(0, paper_signals_mut.length - 1);
    } else {
      break;
    }
    payload = { weak_cards, paper_signals: paper_signals_mut };
  }

  return payload.weak_cards.length > 0 || payload.paper_signals.length > 0 ? payload : null;
}
