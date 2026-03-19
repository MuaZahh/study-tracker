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

---

## 2. Study Tab — Layout

The Study tab is a scrollable view with three sections:

### Section A: Progress Buckets
Three tappable cards showing flashcard mastery distribution:

| Bucket | Color | Source | Count |
|--------|-------|--------|-------|
| Not Studied | gray (`secondaryText`) on `card2` bg | `confidence === 0` | Count of unseen cards |
| Still Learning | orange on `orangeDim` bg | `confidence === 1` | Count of weak cards |
| Mastered | green on `greenDim` bg | `confidence === 2` | Count of strong cards |

Counts are computed from all flashcards in the subject. Tapping a bucket is informational only (no filtering action in v1).

### Section B: Study Modes
Three tappable mode cards, each with icon, title, and one-line description:

| Mode | Icon | Description | Action |
|------|------|-------------|--------|
| Flashcards | Cards icon | "Swipe to sort — know or still learning" | Navigate to `study-flashcards` with `subjectId` |
| Learn | Brain icon | "Multiple choice quiz with spaced repetition" | Navigate to new `study-learn` screen with `subjectId` |
| Match | Lightning icon | "Timed grid game — coming soon" | Disabled (opacity 0.5), no action |

Each mode card studies ALL flashcards in the subject.

### Section C: By Chapter
Flat list of chapters that have flashcards (skip chapters with 0 cards):

| Element | Content |
|---------|---------|
| Left | Chapter name |
| Right | Card count (colored: green if all mastered, orange if mixed, gray if none studied) |

Tapping a chapter navigates directly to `study-flashcards` with both `subjectId` and `chapterId`.

---

## 3. Learn Mode

### Entry Point
Tapping "Learn" on the Study tab navigates to a new screen: `app/(tabs)/(home)/study-learn.tsx`.

### Question Generation
For a given set of flashcards (subject or chapter):

1. Shuffle the cards.
2. For each card, generate a question:
   - **Prompt**: Show the card's `back` (answer/definition) prominently at the top.
   - **Correct option**: The card's `front` (question/term).
   - **Distractors**: 3 randomly selected `front` values from OTHER cards in the same deck.
   - Shuffle the 4 options.
3. If deck has fewer than 4 cards, Learn Mode is disabled (show message: "Need at least 4 cards for Learn mode").

### Question Screen
- **Header**: X (close) + "Learn" title + gear icon.
- **Progress bar**: Thin bar below header, fills as questions are answered.
- **Prompt area**: Upper portion shows the answer/definition in large centered text.
- **Options area**: 4 full-width rounded cards stacked vertically, each containing a question/term.
- Tap an option to answer.

### Feedback
- **Correct**: Green banner with smiley emoji + "CORRECT" label. Shows the correct option text. Other options dim. Auto-advances after 1.5 seconds.
- **Incorrect**: Orange banner with concerned emoji + "STUDY THIS ONE!" label. Shows both the correct answer (green) and the user's wrong answer (red). Tap anywhere to continue. The card is added to a re-queue list.

### Re-queue (Spaced Repetition Within Session)
- After all cards have been shown once, any incorrectly-answered cards are presented again.
- Re-queued cards show a "Let's try again" badge (orange pill) above the prompt.
- Options are reshuffled (different order, same 3 distractors re-randomized from pool).
- If answered correctly on retry, the card is marked as learned. If wrong again, it stays in the re-queue.
- The session ends when all cards have been answered correctly at least once, OR the user exits.

### Grading
Uses the same `Grade` interface and `updateFlashcardsBulk` as Flashcards mode:
- Correct answer → `confidence: 2`, `correct_count += 1`
- Wrong answer → `confidence: 1`, `wrong_count += 1`
- `times_studied += 1` for each attempt
- Final grade (last attempt) determines saved confidence.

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

### Study Tab Navigation
- From Study tab "Flashcards" mode → `router.navigate('study-flashcards', { subjectId })`
- From Study tab "Learn" mode → `router.navigate('study-learn', { subjectId })`
- From Study tab chapter row → `router.navigate('study-flashcards', { subjectId, chapterId })`

---

## 5. Data Model

**No database changes.** The existing `Flashcard` type and `confidence` field (0/1/2) map directly to the three progress buckets. Learn Mode uses the same grading path as Flashcards mode.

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
| Create | `src/components/study/StudyTab.tsx` | Study tab content — progress buckets, mode cards, chapter list |
| Create | `app/(tabs)/(home)/study-learn.tsx` | Learn Mode screen |
| Create | `src/components/study/LearnQuestion.tsx` | Question display + option cards + feedback |
| Modify | `app/(tabs)/(home)/subject/[id].tsx` | Replace Insights tab with Study tab, update tab bar |
| Remove | Reference to InsightsTab in subject detail (component stays for now, just not rendered) |

---

## 7. Out of Scope (v1)

- Match Mode (greyed out as "coming soon")
- Tapping progress buckets to filter cards
- AI-generated distractors
- Cross-subject insights on home page (separate feature)
- Deleting InsightsTab.tsx file (just stop rendering it)
