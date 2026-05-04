/**
 * Bombshell stat calculation — maps user's onboarding answers to a variant.
 *
 * The bombshell screen shocks the user with a personally-calibrated retention
 * stat based on their confessed revision method(s). Each variant produces:
 * - A big headline number (0–100, always grid-renderable by dividing by 10)
 * - A "forgotten count" out of 10 for the chapter grid visual
 * - Two bar percentages for the retention comparison card
 * - Copy tuned to their specific method
 *
 * Every possible input combo maps to exactly one variant — no gaps.
 */

export interface RetentionBar {
  readonly label: string;
  readonly pct: number;
  readonly tone: 'weak' | 'strong';
}

export interface BombshellVariant {
  readonly key: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly bigNumber: number;
  readonly forgottenCount: number; // 0–10, for the chapter grid
  readonly unitLine: string;
  readonly supportText: string;
  readonly leftBar: RetentionBar;
  readonly rightBar: RetentionBar;
}

type RevisionMethod =
  | 'reread_notes'
  | 'practice_questions'
  | 'flashcards'
  | 'watch_videos'
  | 'no_method';

const KNOWN_METHODS: ReadonlyArray<RevisionMethod> = [
  'reread_notes',
  'practice_questions',
  'flashcards',
  'watch_videos',
  'no_method',
];

function extractKnownMethods(revisionMethods: readonly string[]): ReadonlySet<RevisionMethod> {
  const set = new Set<RevisionMethod>();
  for (const raw of revisionMethods) {
    if (raw === 'other' || raw.startsWith('other: ')) continue;
    if ((KNOWN_METHODS as readonly string[]).includes(raw)) {
      set.add(raw as RevisionMethod);
    }
  }
  return set;
}

const REREAD_DOMINANT: Omit<BombshellVariant, 'subtitle'> = {
  key: 'reread_dominant',
  headline: "Re-reading is the most common way to revise.\nIt's also the least effective.",
  bigNumber: 9,
  forgottenCount: 9,
  unitLine: 'of 10 chapters, forgotten in a month',
  supportText:
    'Re-reading retains roughly 10% of what you study. Spaced revision retains around 80%. Recall handles the spacing for you.',
  leftBar: { label: 'Re-reading', pct: 10, tone: 'weak' },
  rightBar: { label: 'Spaced review', pct: 80, tone: 'strong' },
};

const NO_METHOD_DOMINANT: Omit<BombshellVariant, 'subtitle'> = {
  key: 'no_method_dominant',
  headline: 'Studying without a system\nhas a hidden cost.',
  bigNumber: 9,
  forgottenCount: 9,
  unitLine: 'of 10 chapters, forgotten in a month',
  supportText:
    'Without a review schedule, less than 10% sticks. Recall does the scheduling for you.',
  leftBar: { label: 'No system', pct: 10, tone: 'weak' },
  rightBar: { label: 'Spaced review', pct: 80, tone: 'strong' },
};

const MIXED_WEAK: Omit<BombshellVariant, 'subtitle'> = {
  key: 'mixed_weak',
  headline: 'Mixing re-reading with better methods\nstill leaves you exposed.',
  bigNumber: 9,
  forgottenCount: 9,
  unitLine: 'of 10 re-read chapters still fade',
  supportText:
    'The good methods earn it, re-reading loses it. Recall replaces the weak link with spaced review.',
  leftBar: { label: 'Your mix', pct: 30, tone: 'weak' },
  rightBar: { label: 'Spaced review', pct: 80, tone: 'strong' },
};

const PASSIVE_ONLY: Omit<BombshellVariant, 'subtitle'> = {
  key: 'passive_only',
  headline: 'Watching videos feels productive.\nYour brain disagrees.',
  bigNumber: 8,
  forgottenCount: 8,
  unitLine: 'of 10 ideas, gone within a week',
  supportText:
    'Passive learning retains ~15%. Active recall with spacing retains ~80%. Recall makes the active version effortless.',
  leftBar: { label: 'Videos alone', pct: 15, tone: 'weak' },
  rightBar: { label: 'Active recall', pct: 80, tone: 'strong' },
};

const PRACTICE_ONLY: Omit<BombshellVariant, 'subtitle'> = {
  key: 'practice_only',
  headline: 'Practice questions are\none of the best things you can do.',
  bigNumber: 4,
  forgottenCount: 4,
  unitLine: 'of 10 still fade without review',
  supportText:
    'Practice + spaced review pushes retention past 85%. Recall schedules the review for you.',
  leftBar: { label: 'Practice only', pct: 60, tone: 'weak' },
  rightBar: { label: 'Practice + spacing', pct: 85, tone: 'strong' },
};

const FLASHCARDS_ONLY: Omit<BombshellVariant, 'subtitle'> = {
  key: 'flashcards_only',
  headline: 'Flashcards are powerful.\nBut only half the story.',
  bigNumber: 4,
  forgottenCount: 4,
  unitLine: 'of 10 cards still fade without spacing',
  supportText:
    'Flashcards alone retain ~60%. With the right timing, ~85%. Recall schedules every card.',
  leftBar: { label: 'Cards alone', pct: 60, tone: 'weak' },
  rightBar: { label: 'Cards + spacing', pct: 85, tone: 'strong' },
};

const MIXED_STRONG: Omit<BombshellVariant, 'subtitle'> = {
  key: 'mixed_strong',
  headline: 'Good methods, wrong timing\nis still forgetting.',
  bigNumber: 4,
  forgottenCount: 4,
  unitLine: 'of 10 still leak without a schedule',
  supportText:
    'Even the best techniques fade without spaced review. Recall closes the gap automatically.',
  leftBar: { label: 'Your methods', pct: 55, tone: 'weak' },
  rightBar: { label: 'With spacing', pct: 90, tone: 'strong' },
};

const DEFAULT_VARIANT: Omit<BombshellVariant, 'subtitle'> = {
  key: 'default',
  headline: 'Most students forget 70%\nof what they study within a day.',
  bigNumber: 7,
  forgottenCount: 7,
  unitLine: 'of 10 facts, forgotten in 24 hours',
  supportText:
    'The Ebbinghaus forgetting curve is brutal — unless you fight it with spaced review. Recall fights it for you.',
  leftBar: { label: 'No review', pct: 30, tone: 'weak' },
  rightBar: { label: 'Spaced review', pct: 80, tone: 'strong' },
};

function pickBaseVariant(methods: ReadonlySet<RevisionMethod>): Omit<BombshellVariant, 'subtitle'> {
  if (methods.size === 0) return DEFAULT_VARIANT;

  const hasReread = methods.has('reread_notes');
  const hasNoMethod = methods.has('no_method');
  const hasPractice = methods.has('practice_questions');
  const hasFlashcards = methods.has('flashcards');
  const hasVideos = methods.has('watch_videos');

  // Weak-method dominant: re-reading or no_method pulls the retention down
  // no matter what else is ticked.
  if (hasReread || hasNoMethod) {
    if (hasPractice || hasFlashcards) return MIXED_WEAK;
    return hasReread ? REREAD_DOMINANT : NO_METHOD_DOMINANT;
  }

  // Active-recall combos
  if (hasPractice && hasFlashcards) return MIXED_STRONG;
  if (hasFlashcards) return FLASHCARDS_ONLY;
  if (hasPractice) return PRACTICE_ONLY;
  if (hasVideos) return PASSIVE_ONLY;

  return DEFAULT_VARIANT;
}

function pickSubtitle(examFeeling: string | null, firstName: string | null): string {
  // Vocative form — "Sarah," prefix feels more personal than "Hi Sarah!"
  const v = firstName ? `${firstName}, ` : '';
  switch (examFeeling) {
    case 'stressed':
    case 'worried':
      return firstName
        ? `Take a breath, ${firstName}. Here's what we noticed.`
        : "Take a breath. Here's what we noticed.";
    case 'confident':
    case 'good':
      return firstName
        ? `${firstName}, here's something worth seeing.`
        : "Here's something worth seeing.";
    case 'okay':
    default:
      return `${v}based on what you told us.`.replace(/^b/, firstName ? 'b' : 'B');
  }
}

export function computeBombshell(
  revisionMethods: readonly string[],
  examFeeling: string | null,
  firstName: string | null = null,
): BombshellVariant {
  const methods = extractKnownMethods(revisionMethods);
  const base = pickBaseVariant(methods);
  return {
    ...base,
    subtitle: pickSubtitle(examFeeling, firstName),
  };
}
