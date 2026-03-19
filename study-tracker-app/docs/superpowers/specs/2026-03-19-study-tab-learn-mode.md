# Study Tab & Learn Mode — Design Spec

## Goal

Restructure the subject detail page to separate flashcard study from chapter management, and add a new Learn Mode (multiple choice quiz) as the second study mode.

## Overview

The subject detail page tabs change from **Chapters | Papers | Insights** to **Chapters | Study | Papers**. The Insights tab is removed — its value is replaced by the progress buckets in the Study tab and cross-subject insights on the home page.

The Study tab is a Quizlet-style hub: progress buckets at top, study mode selector, and chapter deck list. Learn Mode is a new study experience that auto-generates multiple choice questions from existing flashcards.

---

## 1. Tab Restructure

### Tab Order
| Position | Tab | Content | Change |
|----------|-----|---------|--------|
| 1 (default) | Chapters | Chapter list, confidence ratings, completion tracking | Unchanged |
| 2 | Study | Flashcard study hub — progress, modes, decks | NEW (replaces Insights) |
| 3 | Papers | Past papers, scores, difficult chapters | Unchanged |

### What's Removed
- **InsightsTab component** — no longer rendered. The per-subject insights (readiness score, weak chapters, problem cards) are removed from the subject detail page.
- The Insights tab icon and label are removed from the tab bar.
- `insightsFlashcards` state and its lazy-loading logic can be removed from `subject/[id].tsx`.

### What's Preserved
- Chapters tab stays as the default landing tab.
- Papers tab is unchanged.
- FAB behavior per tab: Chapters gets "+", Study gets nothing, Papers gets "+".

### Chapters Tab Changes
- **"Study Flashcards (N)" button removed** from the Chapters tab header — this action now lives on the Study tab.
- **FlashcardList drill-in stays** — tapping "View Flashcards" on a chapter still shows the inline FlashcardList for managing cards (add/edit/delete/import/generate). This is the card *management* UI, not the study UI.

---

## 2. Study Tab — Layout

The Study tab is a scrollable view with three sections:

### Section A: Progress Buckets
Three cards showing flashcard mastery distribution:

| Bucket | Color | Source | Count |
|--------|-------|--------|-------|
| Not Studied | gray (`secondaryText`) on `card2` bg | `confidence === 0` | Count of unseen cards |
| Still Learning | orange on `orangeDim` bg | `confidence === 1` | Count of weak cards |
| Mastered | green on `greenDim` bg | `confidence === 2` | Count of strong cards |

Counts are computed from all flashcards in the subject.

### Section B: Study Modes
Three mode cards, each with icon, title, and one-line description:

| Mode | Phosphor Icon | Description | Action |
|------|---------------|-------------|--------|
| Flashcards | `Cards` | "Swipe to sort — know or still learning" | Navigate to `study-flashcards` with `subjectId` |
| Learn | `Brain` | "Multiple choice quiz with spaced repetition" | Navigate to `study-learn` with `subjectId` |
| Match | `Lightning` | "Timed grid game — coming soon" | Disabled (`opacity: 0.4`), no action |

Each mode card studies ALL flashcards in the subject.

### Section C: By Chapter
Flat list of chapters that have flashcards (skip chapters with 0 cards):

| Element | Content |
|---------|---------|
| Left | Chapter name |
| Right | Card count (colored: green if all mastered, orange if mixed, gray if none studied) + chevron |

Tapping a chapter navigates directly to `study-flashcards` with both `subjectId` and `chapterId`.

### Empty State
If the subject has zero flashcards, the Study tab shows a centered empty state:
- Cards icon (gray, light weight)
- "No flashcards yet"
- "Add flashcards from the Chapters tab to start studying"

---

## 3. Learn Mode

### Entry Point
Tapping "Learn" on the Study tab navigates to a new screen: `app/(tabs)/(home)/study-learn.tsx`.

### Minimum Deck Size
Learn Mode requires at least 4 cards (to generate 1 correct + 3 distractors). If fewer than 4 cards exist, the Learn mode card on the Study tab shows "Need 4+ cards" in subtitle and is disabled (`opacity: 0.4`).

### Question Generation
For a given set of flashcards (subject or chapter):

1. Shuffle the cards using `fisherYatesShuffle` (extracted to `src/lib/shuffle.ts`).
2. For each card, generate a question:
   - **Prompt**: Show the card's `back` (answer/definition) prominently at the top.
   - **Correct option**: The card's `front` (question/term).
   - **Distractors**: 3 randomly selected `front` values from OTHER cards in the same deck.
   - Shuffle the 4 options.

> **Note**: The prompt always shows the `back` and options show `front` values. This is a deliberate "reverse quiz" format — testing recall association in the harder direction. A card orientation toggle is out of scope for v1.

### Question Screen
- **Header**: X (close) + "Learn" title + progress counter (e.g., "3 / 17").
- **Progress bar**: Thin bar below header, fills as questions are answered.
- **Prompt area**: Upper portion shows the answer/definition in large centered text, separated by a divider.
- **Options area**: 4 full-width rounded cards (`card` bg, `border` border) stacked vertically.
- Tap an option to answer.
- **Tab bar hidden** during Learn Mode (same as Flashcards mode).

### Feedback

**Correct:**
- Green banner (`greenDim` bg, `green` border) with smiley emoji + "CORRECT" label.
- Shows the correct option text inside the banner.
- Other options dim (`opacity: 0.3`).
- Auto-advances after `CORRECT_DELAY_MS = 1500`.

**Incorrect:**
- Orange banner (`orangeDim` bg, `orange` border) with concerned emoji + "STUDY THIS ONE!" label.
- Shows correct answer (green text) and user's wrong answer (red text) side by side.
- Tap anywhere to continue.
- Card is added to the re-queue list.

### Re-queue (Spaced Repetition Within Session)
- After all cards have been shown once, incorrectly-answered cards are presented again.
- Re-queued cards show a "Let's try again" badge (orange pill, `orangeDim` bg) above the prompt.
- Options are reshuffled (different order, distractors re-randomized from pool).
- **Max 3 attempts per card** — after 3 wrong attempts on the same card, it's marked as wrong and the session moves on. Prevents infinite loops.
- During re-queue phase, the progress bar shows re-queue progress (resets to track remaining re-queue cards).
- The session ends when all re-queued cards are resolved or max attempts reached.

### Grading
Uses a shared `Grade` interface (extracted to `src/types/study.ts`):
- Correct answer → `confidence: 2`, `correct_count += 1`
- Wrong answer → `confidence: 1`, `wrong_count += 1`
- `times_studied += 1` for each attempt
- Final grade (last attempt) determines saved confidence.
- Saves via `updateFlashcardsBulk` with the same retry/backoff logic.

### Completion
Same swipeable summary card pattern as Flashcards mode:
- Donut ring with percentage
- Known / Learning badges
- "Review weak cards" button (if any weak)
- Swipe right = save, swipe left = restart
- Bottom hints: "← Restart | Save →"

---

## 4. Navigation Changes

### New Screen
- `app/(tabs)/(home)/study-learn.tsx` — Learn Mode screen.
- Params: `{ subjectId: string, chapterId?: string }` (same pattern as `study-flashcards.tsx`).

### Layout Registration
Add to `app/(tabs)/(home)/_layout.tsx`:
```typescript
<Stack.Screen name="study-learn" options={{ headerShown: false, animation: 'none' }} />
```

### Study Tab Navigation
- From Study tab "Flashcards" mode → `router.navigate('study-flashcards', { subjectId })`
- From Study tab "Learn" mode → `router.navigate('study-learn', { subjectId })`
- From Study tab chapter row → `router.navigate('study-flashcards', { subjectId, chapterId })`

---

## 5. Data Model

**No database changes.** The existing `Flashcard` type and `confidence` field (0/1/2) map directly to the three progress buckets. Learn Mode uses the same grading path as Flashcards mode.

### Shared Utilities to Extract
- `fisherYatesShuffle` → `src/lib/shuffle.ts` (currently inline in `study-flashcards.tsx`)
- `Grade` interface → `src/types/study.ts` (currently inline in `study-flashcards.tsx`)

### Progress Bucket Computation
```typescript
const buckets = {
  notStudied: flashcards.filter(f => f.confidence === 0).length,
  learning: flashcards.filter(f => f.confidence === 1).length,
  mastered: flashcards.filter(f => f.confidence === 2).length,
};
```

### Distractor Selection
```typescript
function generateQuestion(card: Flashcard, allCards: Flashcard[]) {
  const others = allCards.filter(c => c.id !== card.id);
  const distractors = fisherYatesShuffle(others).slice(0, 3).map(c => c.front);
  const options = fisherYatesShuffle([card.front, ...distractors]);
  return { prompt: card.back, correctAnswer: card.front, options };
}
```

---

## 6. Files to Create/Modify

| Action | File | Purpose |
|--------|------|---------|
| Create | `src/lib/shuffle.ts` | Extract `fisherYatesShuffle` for shared use |
| Create | `src/types/study.ts` | Shared `Grade` interface + question types |
| Create | `src/components/study/StudyTab.tsx` | Study tab content — progress buckets, mode cards, chapter list |
| Create | `app/(tabs)/(home)/study-learn.tsx` | Learn Mode screen |
| Create | `src/components/study/LearnQuestion.tsx` | Question display + option cards + feedback |
| Modify | `app/(tabs)/(home)/subject/[id].tsx` | Replace Insights tab with Study tab, remove "Study Flashcards" button from Chapters header |
| Modify | `app/(tabs)/(home)/_layout.tsx` | Register `study-learn` screen in stack |
| Modify | `app/(tabs)/(home)/study-flashcards.tsx` | Import shared `fisherYatesShuffle` and `Grade` from new locations |

---

## 7. Out of Scope (v1)

- Match Mode (greyed out as "coming soon")
- Tapping progress buckets to filter/study just those cards
- AI-generated distractors for small decks
- Cross-subject insights on home page (separate feature)
- Card orientation toggle for Learn Mode
- Deleting InsightsTab.tsx file (just stop rendering it)
