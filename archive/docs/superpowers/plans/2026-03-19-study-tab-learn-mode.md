# Study Tab & Learn Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Insights tab with a Quizlet-style Study hub and add a Learn Mode (multiple choice quiz with spaced repetition).

**Architecture:** Two phases. Phase 1 creates the Study tab (progress buckets, study mode cards, chapter deck list) by modifying the subject detail page's tab system. Phase 2 adds the Learn Mode screen with question generation from existing flashcard data, inline feedback, and re-queue for wrong answers. Both phases share extracted utilities (`fisherYatesShuffle`, `Grade` interface).

**Tech Stack:** React Native 0.81, Expo Router, Reanimated 4.1, phosphor-react-native icons, existing Supabase service layer, existing design tokens.

**Spec:** `docs/superpowers/specs/2026-03-19-study-tab-learn-mode.md`

---

## File Structure

| Action | File | Responsibility |
|--------|------|---------------|
| Create | `src/lib/shuffle.ts` | Extract `fisherYatesShuffle` for shared use |
| Create | `src/types/study.ts` | Shared `Grade` interface, `LearnQuestion` type |
| Create | `src/components/study/StudyTab.tsx` | Study tab content: progress buckets, mode cards, chapter list, empty state |
| Create | `src/lib/learnEngine.ts` | Question generation + re-queue logic (pure functions, no React) |
| Create | `src/components/study/LearnQuestion.tsx` | Single question display: prompt, 4 options, correct/incorrect feedback |
| Create | `app/(tabs)/(home)/study-learn.tsx` | Learn Mode screen: orchestrates questions, progress, grading, summary |
| Modify | `app/(tabs)/(home)/study-flashcards.tsx` | Import shared shuffle + Grade from new locations |
| Modify | `app/(tabs)/(home)/subject/[id].tsx` | Replace Insights tab with Study tab, remove "Study Flashcards" button |
| Modify | `app/(tabs)/(home)/_layout.tsx` | Register `study-learn` screen |

---

## Phase 1: Study Tab

### Task 1: Extract shared utilities

**Files:**
- Create: `src/lib/shuffle.ts`
- Create: `src/types/study.ts`
- Modify: `app/(tabs)/(home)/study-flashcards.tsx`

- [ ] **Step 1: Create `src/lib/shuffle.ts`**

```typescript
// src/lib/shuffle.ts
export function fisherYatesShuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
```

- [ ] **Step 2: Create `src/types/study.ts`**

```typescript
// src/types/study.ts
export interface Grade {
  id: string;
  confidence: 0 | 1 | 2;
  times_studied: number;
  correct_count: number;
  wrong_count: number;
  last_studied_at: string;
}

export interface LearnQuestion {
  card: import('./database').Flashcard;
  prompt: string;           // card.back (the answer/definition)
  correctAnswer: string;    // card.front (the question/term)
  options: string[];         // 4 shuffled options including correctAnswer
}
```

- [ ] **Step 3: Update study-flashcards.tsx to use shared imports**

In `app/(tabs)/(home)/study-flashcards.tsx`:
- Replace the inline `fisherYatesShuffle` function with: `import { fisherYatesShuffle } from '@/src/lib/shuffle';`
- Replace the inline `Grade` interface with: `import { Grade } from '@/src/types/study';`
- Delete the inline `fisherYatesShuffle` function (lines 38-56) and `Grade` interface (lines 27-34).

- [ ] **Step 4: Type-check**

Run: `cd study-tracker-app && npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/lib/shuffle.ts src/types/study.ts app/(tabs)/(home)/study-flashcards.tsx
git commit -m "refactor: extract fisherYatesShuffle and Grade to shared modules"
```

---

### Task 2: Create StudyTab component

**Files:**
- Create: `src/components/study/StudyTab.tsx`

This is the main content for the new Study tab. It receives flashcards, chapters, and flashcard counts as props (data loading stays in the parent `subject/[id].tsx`).

- [ ] **Step 1: Create the component**

The component has three sections:
- **Progress Buckets**: 3 cards showing Not Studied / Still Learning / Mastered counts
- **Study Modes**: 3 tappable rows (Flashcards, Learn, Match)
- **By Chapter**: flat list of chapters with card counts

Props needed:
```typescript
interface StudyTabProps {
  subjectId: string;
  flashcards: Flashcard[];              // all flashcards for this subject
  chapters: Chapter[];                   // all chapters
  chapterFlashcardCounts: Map<string, number>;  // per-chapter counts
  onScroll?: (e: any) => void;           // for header parallax
}
```

The component uses `useRouter` to navigate to study screens. It computes progress buckets from the flashcards array. Learn mode is disabled if total cards < 4. Match mode is always disabled with "Coming soon".

**Empty state**: If `flashcards.length === 0`, show centered Cards icon + "No flashcards yet" + subtitle.

Full code should follow the existing component patterns:
- `useMemo(() => createStyles(colors), [colors])` for styles
- Phosphor icons: `Cards`, `Brain`, `Lightning`, `CaretRight`
- Design tokens from `@/src/constants/theme`
- `ScrollView` as the container (not FlatList, since we have 3 distinct sections)

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/study/StudyTab.tsx
git commit -m "feat: add StudyTab component — progress buckets, mode cards, chapter list"
```

---

### Task 3: Wire Study tab into subject detail page

**Files:**
- Modify: `app/(tabs)/(home)/subject/[id].tsx`

This is the integration task. Changes:
1. Change `Tab` type from `'chapters' | 'pastPapers' | 'insights'` to `'chapters' | 'study' | 'pastPapers'`
2. Update `TABS` array: replace Insights with Study (use `GraduationCap` or `Books` icon from Phosphor)
3. Remove `insightsFlashcards` state and its `useEffect` lazy-loader
4. Remove InsightsTab rendering block (`activeTab === 'insights'`)
5. Add StudyTab rendering block for `activeTab === 'study'`
6. Remove the "Study Flashcards (N)" button from the ChapterList `headerComponent`
7. Update FAB logic: Study tab gets no FAB action (same as old Insights tab)

- [ ] **Step 1: Update Tab type and TABS array**

```typescript
type Tab = 'chapters' | 'study' | 'pastPapers';

const TABS: { key: Tab; label: string; icon: any }[] = [
  { key: 'chapters', label: 'Chapters', icon: BookOpen },
  { key: 'study', label: 'Study', icon: Books },  // import Books from phosphor
  { key: 'pastPapers', label: 'Papers', icon: FileText },
];
```

- [ ] **Step 2: Remove Insights-related state and effects**

Delete:
- `const [insightsFlashcards, setInsightsFlashcards] = useState<Flashcard[] | undefined>(undefined);`
- The `useEffect` that fetches flashcards when `activeTab === 'insights'`
- The `activeTab === 'insights'` rendering block (the entire `InsightsTab` render section)

- [ ] **Step 3: Add Study tab rendering**

In the tab content section, add:
```tsx
{activeTab === 'study' && (
  <StudyTab
    subjectId={subject.id}
    flashcards={flashcards}
    chapters={chapters}
    chapterFlashcardCounts={chapterFlashcardCounts}
    onScroll={handleContentScroll}
  />
)}
```

Note: `flashcards` state already exists on the parent (loaded when drilling into a chapter). For the Study tab, we need ALL flashcards for the subject. Add a `useEffect` that fetches all flashcards when the Study tab is active, similar to how `insightsFlashcards` was lazy-loaded:

```typescript
const [allFlashcards, setAllFlashcards] = useState<Flashcard[]>([]);

useEffect(() => {
  if (activeTab !== 'study' || !id) return;
  let cancelled = false;
  db.fetchFlashcardsBySubject(id).then((cards) => {
    if (!cancelled) setAllFlashcards(cards);
  }).catch(() => {});
  return () => { cancelled = true; };
}, [activeTab, id]);
```

Pass `allFlashcards` to StudyTab instead of `flashcards`.

- [ ] **Step 4: Remove "Study Flashcards" button from ChapterList header**

Change the `headerComponent` prop on `ChapterList` from the button to `null`:
```tsx
headerComponent={null}
```

Remove the `studyFlashcardsBtn` and `studyFlashcardsBtnText` styles.

- [ ] **Step 5: Update FAB logic**

In the FAB `useEffect`, update the condition:
```typescript
if (activeTab === 'chapters') {
  // existing add chapter logic
} else if (activeTab === 'pastPapers') {
  // existing add paper logic
} else {
  setFABAction(null); // Study tab — no FAB
}
```

- [ ] **Step 6: Update imports**

Add: `import { StudyTab } from '@/src/components/study/StudyTab';`
Add: `import { Books } from 'phosphor-react-native';` (check it exists, fallback to `BookOpenText`)
Remove: InsightsTab import (or keep it but don't render)

- [ ] **Step 7: Type-check and manual test**

Run: `npx tsc --noEmit`

Manual test checklist:
1. Open any subject → Chapters tab is default
2. Tap "Study" tab → see progress buckets, mode cards, chapter list
3. Tap "Flashcards" mode → navigates to flashcard swipe screen with all cards
4. Tap a chapter → navigates to flashcard swipe for that chapter
5. "Learn" shows as enabled if 4+ cards, disabled otherwise
6. "Match" shows as disabled with "Coming soon"
7. Subject with no flashcards → empty state message
8. Chapters tab no longer has "Study Flashcards (N)" button
9. "View Flashcards" drill-in on chapters still works for card management

- [ ] **Step 8: Commit**

```bash
git add app/(tabs)/(home)/subject/[id].tsx
git commit -m "feat: replace Insights tab with Study tab on subject detail page"
```

---

## Phase 2: Learn Mode

### Task 4: Create learn engine (pure logic)

**Files:**
- Create: `src/lib/learnEngine.ts`

Pure functions with no React — generates questions from flashcards and manages re-queue logic.

- [ ] **Step 1: Create the engine**

```typescript
// src/lib/learnEngine.ts
import { fisherYatesShuffle } from './shuffle';
import type { Flashcard } from '@/src/types/database';
import type { LearnQuestion } from '@/src/types/study';

/**
 * Generate multiple-choice questions from a deck of flashcards.
 * Each question shows card.back as prompt, card.front as correct answer,
 * and 3 random other card.front values as distractors.
 */
export function generateQuestions(cards: Flashcard[]): LearnQuestion[] {
  if (cards.length < 4) return [];
  const shuffled = fisherYatesShuffle(cards);
  return shuffled.map((card) => {
    const others = cards.filter((c) => c.id !== card.id);
    const distractors = fisherYatesShuffle(others).slice(0, 3).map((c) => c.front);
    const options = fisherYatesShuffle([card.front, ...distractors]);
    return {
      card,
      prompt: card.back,
      correctAnswer: card.front,
      options,
    };
  });
}

/**
 * Build re-queue questions for cards that were answered wrong.
 * Re-randomizes distractors and shuffles options.
 */
export function buildRequeue(
  wrongCards: Flashcard[],
  allCards: Flashcard[],
): LearnQuestion[] {
  return wrongCards.map((card) => {
    const others = allCards.filter((c) => c.id !== card.id);
    const distractors = fisherYatesShuffle(others).slice(0, 3).map((c) => c.front);
    const options = fisherYatesShuffle([card.front, ...distractors]);
    return {
      card,
      prompt: card.back,
      correctAnswer: card.front,
      options,
    };
  });
}

/** Max times a card can be re-queued before giving up */
export const MAX_ATTEMPTS = 3;

/** Delay before auto-advancing on correct answer */
export const CORRECT_DELAY_MS = 1500;
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/lib/learnEngine.ts
git commit -m "feat: add learnEngine — question generation and re-queue logic"
```

---

### Task 5: Create LearnQuestion component

**Files:**
- Create: `src/components/study/LearnQuestion.tsx`

Displays a single question: prompt at top, 4 option cards below. Handles tap → feedback display (correct/incorrect). Calls `onAnswer(correct: boolean)` when done.

- [ ] **Step 1: Create the component**

Props:
```typescript
interface LearnQuestionProps {
  question: LearnQuestion;
  isRetry: boolean;             // shows "Let's try again" badge
  onAnswer: (correct: boolean) => void;
}
```

States:
- `selectedOption: string | null` — which option was tapped
- `answered: boolean` — whether feedback is showing

Behavior:
- Tap an option → set `selectedOption`, set `answered = true`
- If correct: green banner, dim other options, auto-advance after `CORRECT_DELAY_MS`
- If incorrect: orange banner showing correct + wrong answer, tap anywhere to continue
- On advance/continue: call `onAnswer(isCorrect)`

Styling follows existing patterns:
- `card` bg for option cards, `border` border
- `greenDim`/`green` for correct banner, `orangeDim`/`orange` for incorrect
- `Typography.bodyLead` for prompt text, `Typography.body` for option text

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/study/LearnQuestion.tsx
git commit -m "feat: add LearnQuestion component — options, feedback, auto-advance"
```

---

### Task 6: Create study-learn screen

**Files:**
- Create: `app/(tabs)/(home)/study-learn.tsx`
- Modify: `app/(tabs)/(home)/_layout.tsx`

The main Learn Mode screen. Orchestrates: loading → questions → re-queue → summary.

- [ ] **Step 1: Register screen in layout**

In `app/(tabs)/(home)/_layout.tsx`, add after the `study-flashcards` line:
```tsx
<Stack.Screen name="study-learn" />
```

- [ ] **Step 2: Create the screen**

Structure follows `study-flashcards.tsx` closely:

```
States:
- loading, loadError
- questions: LearnQuestion[]     // generated from deck
- currentIndex: number           // current question position
- phase: 'initial' | 'requeue'  // which pass we're on
- grades: Grade[]                // accumulated grades
- wrongCards: Flashcard[]        // cards to re-queue
- attemptCounts: Map<string, number>  // per-card attempt count
- knowCount, learningCount       // running counters
- finished: boolean
- saving: boolean

Flow:
1. Fetch flashcards (by subject or chapter)
2. generateQuestions(cards)
3. Show LearnQuestion for each
4. On answer: update grades, track wrong cards
5. When initial pass done: if wrongCards.length > 0, buildRequeue()
6. Re-queue phase: same flow, but "Let's try again" badge shown
7. Max 3 attempts per card (tracked in attemptCounts)
8. When all resolved: finished = true → show summary card
```

The summary uses the same SwipeableCard pattern (swipe right = save, left = restart).

Header: X (close) + "Learn" + counter (e.g., "3 / 17")
Progress bar: same animated pattern as study-flashcards
Tab bar: hidden (same mechanism)

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Manual test**

1. Open subject with 4+ flashcards → Study tab → tap "Learn"
2. See question with prompt (back of card) + 4 options
3. Tap correct → green banner, auto-advances
4. Tap wrong → orange banner, shows correct/wrong, tap to continue
5. After all questions: wrong cards re-appear with "Let's try again"
6. After re-queue resolved: summary card (swipe right = save, left = restart)
7. Verify grades saved to DB (check flashcard confidence updated)
8. Test with exactly 4 cards (minimum)
9. Test exit mid-session (back button saves partial grades)

- [ ] **Step 5: Commit**

```bash
git add app/(tabs)/(home)/study-learn.tsx app/(tabs)/(home)/_layout.tsx
git commit -m "feat: add Learn Mode screen — multiple choice quiz with re-queue"
```

---

## Summary of Changes

| Before | After |
|--------|-------|
| Tabs: Chapters \| Papers \| Insights | Tabs: Chapters \| Study \| Papers |
| Flashcards accessed via chapter drill-in | Study hub with mode selection + chapter list |
| Only one study mode (swipe flashcards) | Two modes: Flashcards + Learn |
| Per-subject Insights tab (premium) | Removed — progress buckets replace it |
| "Study Flashcards" button on Chapters | Moved to Study tab |
| `fisherYatesShuffle` + `Grade` inline | Extracted to shared `src/lib/shuffle.ts` + `src/types/study.ts` |
