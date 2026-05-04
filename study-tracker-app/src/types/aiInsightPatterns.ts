import type { ActionKey } from '@/src/types/aiInsights';

/** A1 — same underlying idea shows up across multiple chapters (server-validated IDs). */
export interface ConceptClusterPattern {
  readonly id: string;
  readonly label: string;
  readonly subject_id: string;
  readonly subject_name_hint: string;
  readonly chapter_ids: readonly string[];
  readonly chapter_name_hints: readonly string[];
  readonly flashcard_ids: readonly string[];
  readonly evidence: string;
}

/** A2 — recurring themes from difficult chapters / past paper notes. */
export interface PaperWeakThemePattern {
  readonly id: string;
  readonly theme: string;
  readonly subject_ids: readonly string[];
  readonly paper_count: number;
  readonly evidence: string;
  readonly action_key: ActionKey;
  readonly primary_subject_id: string | null;
}

/** Stored on `user_ai_insights.insight_patterns` and returned by the Edge Function. */
export interface InsightPatternsPayload {
  readonly concept_clusters: readonly ConceptClusterPattern[];
  readonly paper_recurring_themes: readonly PaperWeakThemePattern[];
}
