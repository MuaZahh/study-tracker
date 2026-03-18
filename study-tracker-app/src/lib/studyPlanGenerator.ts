/**
 * Pure-function module that generates a prioritised daily study plan.
 *
 * No React, no side-effects — takes data in, returns PlanTask[] out.
 */

import {
  Subject,
  StudySession,
  PastPaper,
  Chapter,
  PlanTask,
} from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';

// ── Scoring constants ───────────────────────────────────────────────────────

const SCORE_REVISION_DUE_TODAY = 40;
const SCORE_REVISION_DUE_THIS_WEEK = 20;
const SCORE_EXAM_UNDER_7_DAYS = 30;
const SCORE_EXAM_UNDER_14_DAYS = 20;
const SCORE_DIFFICULT_3_PLUS = 25;
const SCORE_DIFFICULT_1_TO_2 = 15;
const SCORE_NOT_STUDIED_5_PLUS_DAYS = 20;
const SCORE_LOW_REVISION_RATE = 15;
const SCORE_FLASHCARD_LEECHES = 10;

const MAX_TASKS_PER_SUBJECT = 2;
const MAX_TOTAL_TASKS = 4;

// ── Helpers ─────────────────────────────────────────────────────────────────

interface FlashcardSummary {
  subjectId: string;
  wrongCount: number;
  timesStudied: number;
}

interface CandidateTask {
  score: number;
  task: Omit<PlanTask, 'priority' | 'completed'>;
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(dateA + 'T00:00:00');
  const b = new Date(dateB + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function endOfWeek(today: string): string {
  const d = new Date(today + 'T00:00:00');
  const dayOfWeek = d.getDay(); // 0=Sun
  const daysUntilSun = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  d.setDate(d.getDate() + daysUntilSun);
  return formatLocalDate(d);
}

function assignPriority(score: number): PlanTask['priority'] {
  if (score > 50) return 'urgent';
  if (score >= 25) return 'important';
  return 'maintenance';
}

function makeId(): string {
  return 'task_' + Math.random().toString(36).slice(2, 10);
}

// ── Candidate builders ──────────────────────────────────────────────────────

// Revision candidates removed — revisions are tracked separately in Today's Revisions

function buildDifficultChapterCandidates(
  subject: Subject,
  papers: PastPaper[],
  chapters: Chapter[],
  today: string,
): CandidateTask[] {
  // Count how many times each chapter appears as difficult
  const difficultyCount = new Map<string, number>();
  const chapterNameMap = new Map<string, string>();

  for (const paper of papers) {
    for (const ch of paper.difficultChapters) {
      difficultyCount.set(ch.id, (difficultyCount.get(ch.id) ?? 0) + 1);
      chapterNameMap.set(ch.id, ch.name);
    }
  }

  const candidates: CandidateTask[] = [];

  for (const [chapterId, count] of difficultyCount) {
    if (count === 0) continue;

    const score = count >= 3 ? SCORE_DIFFICULT_3_PLUS : SCORE_DIFFICULT_1_TO_2;
    const chapterName = chapterNameMap.get(chapterId) ?? 'Unknown chapter';

    // Exam proximity bonus
    let examBonus = 0;
    if (subject.exam_date) {
      const daysToExam = daysBetween(today, subject.exam_date);
      if (daysToExam >= 0 && daysToExam < 7) examBonus = SCORE_EXAM_UNDER_7_DAYS;
      else if (daysToExam >= 0 && daysToExam < 14) examBonus = SCORE_EXAM_UNDER_14_DAYS;
    }

    candidates.push({
      score: score + examBonus,
      task: {
        id: makeId(),
        type: 'study_chapter',
        subjectId: subject.id,
        subjectName: subject.name,
        chapterId,
        chapterName,
        title: `Review difficult chapter: ${chapterName}`,
        reason: `Flagged as difficult in ${count} past paper${count > 1 ? 's' : ''}`,
        estimatedMinutes: 30,
      },
    });
  }

  return candidates;
}

function buildNeglectedSubjectCandidate(
  subject: Subject,
  sessions: StudySession[],
  today: string,
): CandidateTask | null {
  if (sessions.length === 0) {
    return {
      score: SCORE_NOT_STUDIED_5_PLUS_DAYS,
      task: {
        id: makeId(),
        type: 'study_chapter',
        subjectId: subject.id,
        subjectName: subject.name,
        title: `Start studying ${subject.name}`,
        reason: 'No study sessions recorded yet',
        estimatedMinutes: 30,
      },
    };
  }

  // Find most recent session date
  const sortedDates = sessions
    .map((s) => s.study_date)
    .sort()
    .reverse();
  const lastStudied = sortedDates[0];
  const daysSince = daysBetween(lastStudied, today);

  if (daysSince >= 5) {
    return {
      score: SCORE_NOT_STUDIED_5_PLUS_DAYS,
      task: {
        id: makeId(),
        type: 'study_chapter',
        subjectId: subject.id,
        subjectName: subject.name,
        title: `Resume studying ${subject.name}`,
        reason: `Not studied for ${daysSince} days`,
        estimatedMinutes: 30,
      },
    };
  }

  return null;
}

function buildLowRevisionRateCandidate(
  subject: Subject,
  sessions: StudySession[],
): CandidateTask | null {
  let totalRevisions = 0;
  let completedRevisions = 0;

  for (const session of sessions) {
    const purged = session.purgedCompletedCount ?? 0;
    completedRevisions += purged;
    for (const rev of session.revisions) {
      totalRevisions += 1;
      if (rev.completed) completedRevisions += 1;
    }
    totalRevisions += purged;
  }

  if (totalRevisions === 0) return null;

  const rate = completedRevisions / totalRevisions;
  if (rate >= 0.6) return null;

  return {
    score: SCORE_LOW_REVISION_RATE,
    task: {
      id: makeId(),
      type: 'study_chapter',
      subjectId: subject.id,
      subjectName: subject.name,
      title: `Focus on ${subject.name} weak areas`,
      reason: `Revision completion rate is only ${Math.round(rate * 100)}% — review difficult topics`,
      estimatedMinutes: 30,
    },
  };
}

function buildFlashcardLeechCandidate(
  subject: Subject,
  flashcards: FlashcardSummary[],
): CandidateTask | null {
  const leeches = flashcards.filter(
    (f) => f.subjectId === subject.id && f.timesStudied >= 3 && f.wrongCount / f.timesStudied > 0.5,
  );

  if (leeches.length === 0) return null;

  return {
    score: SCORE_FLASHCARD_LEECHES,
    task: {
      id: makeId(),
      type: 'review_flashcards',
      subjectId: subject.id,
      subjectName: subject.name,
      title: `Review tricky flashcards in ${subject.name}`,
      reason: `${leeches.length} leech flashcard${leeches.length > 1 ? 's' : ''} detected`,
      estimatedMinutes: 15,
    },
  };
}

// ── Main generator ──────────────────────────────────────────────────────────

export function generateDailyPlan(
  subjects: Subject[],
  allStudySessions: StudySession[],
  allPastPapers: PastPaper[],
  allChapters: Chapter[],
  allFlashcards: FlashcardSummary[],
  today: string,
): PlanTask[] {
  const weekEnd = endOfWeek(today);
  const allCandidates: CandidateTask[] = [];

  for (const subject of subjects) {
    const sessions = allStudySessions.filter((s) => s.subject_id === subject.id);
    const papers = allPastPapers.filter((p) => p.subject_id === subject.id);
    const chapters = allChapters.filter((c) => c.subject_id === subject.id);

    // Revision candidates removed — revisions live in Today's Revisions section, not the plan

    // Difficult chapter candidates
    const difficultCandidates = buildDifficultChapterCandidates(subject, papers, chapters, today);
    allCandidates.push(...difficultCandidates);

    // Neglected subject candidate
    const neglected = buildNeglectedSubjectCandidate(subject, sessions, today);
    if (neglected) allCandidates.push(neglected);

    // Low revision rate candidate
    const lowRate = buildLowRevisionRateCandidate(subject, sessions);
    if (lowRate) allCandidates.push(lowRate);

    // Flashcard leech candidate
    const leech = buildFlashcardLeechCandidate(subject, allFlashcards);
    if (leech) allCandidates.push(leech);
  }

  // Sort by score descending
  const sorted = [...allCandidates].sort((a, b) => b.score - a.score);

  // Dedup: max MAX_TASKS_PER_SUBJECT tasks per subject
  const subjectTaskCount = new Map<string, number>();
  const selected: CandidateTask[] = [];

  for (const candidate of sorted) {
    if (selected.length >= MAX_TOTAL_TASKS) break;

    const count = subjectTaskCount.get(candidate.task.subjectId) ?? 0;
    if (count >= MAX_TASKS_PER_SUBJECT) continue;

    subjectTaskCount.set(candidate.task.subjectId, count + 1);
    selected.push(candidate);
  }

  // Convert to PlanTask with priority labels
  return selected.map(({ score, task }) => ({
    ...task,
    priority: assignPriority(score),
    completed: false,
  }));
}
