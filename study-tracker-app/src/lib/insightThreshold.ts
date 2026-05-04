// Pure pre-flight threshold check for AI Insights.
// Mirrors the server-side requirement enforced by the generate-ai-insights
// Edge Function so we can short-circuit before spending a network round-trip
// (and avoid a spurious 422 / credit check hit).
//
// Requirement (per CLAUDE.md + Edge Function):
//   1+ subject with 1+ chapter
//   AND
//   (5+ flashcards OR 1+ past paper OR 1+ timer hour across all subjects)
//
// No React, no side effects — easy to unit test.

import type { AggregatedStudyData } from '@/src/lib/insightDataAggregator';

// ── Constants ───────────────────────────────────────────────────────────────

export const MIN_FLASHCARDS = 5;
export const MIN_PAST_PAPERS = 1;
export const MIN_TIMER_HOURS = 1;

// ── Types ───────────────────────────────────────────────────────────────────

export interface ThresholdShortfall {
  readonly flashcards: number; // cards still needed to reach MIN_FLASHCARDS
  readonly papers: number;     // papers still needed to reach MIN_PAST_PAPERS
  readonly hours: number;      // whole hours still needed to reach MIN_TIMER_HOURS
}

export interface ThresholdCheckResult {
  readonly ready: boolean;
  readonly reason?: string;
  readonly shortfall?: ThresholdShortfall;
  readonly totals: ThresholdTotals;
}

export interface ThresholdTotals {
  readonly subjectsWithChapter: number;
  readonly flashcards: number;
  readonly pastPapers: number;
  readonly timerHours: number;
}

// ── Totals extraction ───────────────────────────────────────────────────────

/**
 * Pull the counts relevant to the threshold out of an AggregatedStudyData
 * payload. Pure — does not mutate input.
 */
export function extractThresholdTotals(aggregated: AggregatedStudyData): ThresholdTotals {
  let subjectsWithChapter = 0;
  let flashcards = 0;
  let pastPapers = 0;
  let timerHours = 0;

  for (const subject of aggregated.subjects) {
    if (subject.total_chapters > 0) subjectsWithChapter += 1;
    flashcards += subject.flashcard_summary.total;
    pastPapers += subject.past_papers.length;
    timerHours += subject.timer_hours_total;
  }

  return { subjectsWithChapter, flashcards, pastPapers, timerHours };
}

// ── Message shaping ─────────────────────────────────────────────────────────

function buildShortfallReason(shortfall: ThresholdShortfall): string {
  const parts: string[] = [];
  if (shortfall.flashcards > 0) {
    parts.push(
      `${shortfall.flashcards} more flashcard${shortfall.flashcards === 1 ? '' : 's'}`,
    );
  }
  if (shortfall.papers > 0) {
    parts.push(
      `${shortfall.papers} past paper${shortfall.papers === 1 ? '' : 's'}`,
    );
  }
  if (shortfall.hours > 0) {
    parts.push(
      `${shortfall.hours} hour${shortfall.hours === 1 ? '' : 's'} of study time`,
    );
  }

  if (parts.length === 0) {
    // Should not happen when a shortfall object exists, but keep the message safe.
    return 'Add a little more study data to unlock personalised insights.';
  }

  const joined =
    parts.length === 1
      ? parts[0]
      : parts.slice(0, -1).join(', ') + ' or ' + parts[parts.length - 1];

  return `Almost there! Add ${joined} to unlock personalised insights.`;
}

// ── Main check ──────────────────────────────────────────────────────────────

/**
 * Run the pre-flight threshold check.
 *
 * @returns `{ ready: true, totals }` when the data meets the server
 * requirement, otherwise `{ ready: false, reason, shortfall, totals }`.
 */
export function checkInsightThreshold(aggregated: AggregatedStudyData): ThresholdCheckResult {
  const totals = extractThresholdTotals(aggregated);

  // Gate 1: at least one subject must have at least one chapter.
  if (totals.subjectsWithChapter === 0) {
    return {
      ready: false,
      reason: 'Add a subject with at least one chapter to unlock personalised insights.',
      totals,
    };
  }

  // Gate 2: any one of (5+ flashcards, 1+ past paper, 1+ timer hour).
  const hasFlashcards = totals.flashcards >= MIN_FLASHCARDS;
  const hasPapers = totals.pastPapers >= MIN_PAST_PAPERS;
  const hasHours = totals.timerHours >= MIN_TIMER_HOURS;

  if (hasFlashcards || hasPapers || hasHours) {
    return { ready: true, totals };
  }

  const shortfall: ThresholdShortfall = {
    flashcards: Math.max(0, MIN_FLASHCARDS - totals.flashcards),
    papers: Math.max(0, MIN_PAST_PAPERS - totals.pastPapers),
    // Round up — if the user has 0.3h they still need 1 more whole hour.
    hours: Math.max(0, MIN_TIMER_HOURS - Math.floor(totals.timerHours)),
  };

  return {
    ready: false,
    reason: buildShortfallReason(shortfall),
    shortfall,
    totals,
  };
}
