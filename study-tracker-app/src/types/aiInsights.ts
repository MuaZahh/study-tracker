// ── Visual data types for AI insight cards ──────────────────────────────────

export interface ProgressBarData {
  readonly value: number; // 0-100
  readonly label: string; // e.g., "65% ready"
}

export interface BarChartData {
  readonly values: readonly number[]; // 7 values for Mon-Sun
  readonly labels: readonly string[]; // ["Mon", "Tue", ...]
}

export interface StatRowData {
  readonly stats: readonly {
    readonly label: string;
    readonly value: string;
    readonly color: 'green' | 'orange' | 'red' | 'purple' | 'default';
  }[];
}

export interface InsightVisual {
  readonly type: 'progress_bar' | 'bar_chart' | 'stat_row' | 'none';
  readonly data: ProgressBarData | BarChartData | StatRowData | null;
}

export interface InsightHighlight {
  readonly value: string;
  readonly label: string;
}

// ── Action keys ─────────────────────────────────────────────────────────────
// Haiku outputs one of these keys. The client maps it to a route + label.

export type ActionKey =
  // Flashcard health & review
  | 'review_weak_cards'
  | 'study_new_cards'
  | 'refresh_stale_cards'
  | 'finish_almost_mastered'
  | 'quick_review'
  | 'deep_practice'
  | 'generate_cards'
  // Study mode variety
  | 'try_learn'
  | 'try_match'
  | 'beat_match_pb'
  | 'start_learn'
  // Navigation
  | 'open_subject'
  | 'study_chapter'
  | 'view_past_papers'
  | 'view_todays_plan'
  | 'start_timer'
  | 'view_home';

export interface ActionKeyConfig {
  readonly label: string;
  readonly route: string;
  readonly needsSubject: boolean;
}

export const ACTION_KEY_MAP: Record<ActionKey, ActionKeyConfig> = {
  // Flashcard health & review
  review_weak_cards:      { label: 'Review Weak Cards',   route: 'study-flashcards', needsSubject: true },
  study_new_cards:        { label: 'Study New Cards',     route: 'study-flashcards', needsSubject: true },
  refresh_stale_cards:    { label: 'Refresh Cards',       route: 'study-flashcards', needsSubject: true },
  finish_almost_mastered: { label: 'Finish Them Off',     route: 'study-flashcards', needsSubject: true },
  quick_review:           { label: 'Quick Review',        route: 'study-flashcards', needsSubject: true },
  deep_practice:          { label: 'Deep Practice',       route: 'study-learn',      needsSubject: true },
  generate_cards:         { label: 'Generate Cards',      route: 'subject',          needsSubject: true },
  // Study mode variety
  try_learn:              { label: 'Try Learn Mode',      route: 'study-learn',      needsSubject: true },
  try_match:              { label: 'Try Match',           route: 'study-match',      needsSubject: true },
  beat_match_pb:          { label: 'Beat Your PB',        route: 'study-match',      needsSubject: true },
  start_learn:            { label: 'Start Learn',         route: 'study-learn',      needsSubject: true },
  // Navigation
  open_subject:           { label: 'Open Subject',        route: 'subject',          needsSubject: true },
  study_chapter:          { label: 'Study Chapter',       route: 'subject',          needsSubject: true },
  view_past_papers:       { label: 'View Past Papers',    route: 'subject',          needsSubject: true },
  view_todays_plan:       { label: "View Today's Plan",   route: 'todays-plan',      needsSubject: false },
  start_timer:            { label: 'Start Timer',         route: 'timer',            needsSubject: false },
  view_home:              { label: 'View Dashboard',      route: 'home',             needsSubject: false },
};

export const VALID_ACTION_KEYS = new Set<string>(Object.keys(ACTION_KEY_MAP));

// ── Core insight types ──────────────────────────────────────────────────────

export interface AIInsightAction {
  readonly action_key: ActionKey;
  readonly subject_id: string | null;
}

export interface AIInsight {
  readonly id: string;
  readonly category: 'exam_readiness' | 'study_pattern' | 'priority' | 'strategy' | 'motivation';
  readonly title: string;
  readonly description: string;
  readonly priority: number;
  readonly action: AIInsightAction | null;
  readonly subject_ids: readonly string[];
  readonly highlight: InsightHighlight | null;
  readonly visual: InsightVisual | null;
}
