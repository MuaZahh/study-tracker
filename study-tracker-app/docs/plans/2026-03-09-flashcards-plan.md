# Flashcards Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add chapter-level flashcards with CSV import, shuffled study mode with self-grading, and confidence tracking for weak card prioritization.

**Architecture:** New `flashcards` Supabase table with RLS. Flashcard CRUD follows existing chapter/past-paper patterns (service layer → cache → components). Study mode is a new full-screen route. CSV import reuses `expo-document-picker`. Flashcards are accessed per-chapter (create/edit) and per-subject (study mode).

**Tech Stack:** Supabase (table + RLS), React Native, Expo Router, expo-document-picker, Phosphor icons, existing theme/cache system.

---

### Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/20260309_add_flashcards_table.sql`

**Step 1: Write the migration SQL**

```sql
CREATE TABLE public.flashcards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  front text NOT NULL,
  back text NOT NULL,
  confidence smallint NOT NULL DEFAULT 0,
  times_studied int NOT NULL DEFAULT 0,
  last_studied_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own flashcards"
  ON public.flashcards FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own flashcards"
  ON public.flashcards FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own flashcards"
  ON public.flashcards FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete own flashcards"
  ON public.flashcards FOR DELETE
  USING (user_id = auth.uid());

CREATE INDEX idx_flashcards_chapter ON public.flashcards(chapter_id);
CREATE INDEX idx_flashcards_subject ON public.flashcards(subject_id);
```

**Step 2: Run migration in Supabase dashboard**

Go to SQL Editor → paste and run the migration.

**Step 3: Commit**

```bash
git add supabase/migrations/20260309_add_flashcards_table.sql
git commit -m "feat: add flashcards table migration with RLS"
```

---

### Task 2: TypeScript Types

**Files:**
- Modify: `src/types/database.ts`

**Step 1: Add the Flashcard interface**

After the existing `TimerSession` interface, add:

```typescript
export interface Flashcard {
  id: string;
  chapter_id: string;
  subject_id: string;
  user_id: string;
  front: string;
  back: string;
  confidence: 0 | 1 | 2;  // 0=unseen, 1=weak, 2=strong
  times_studied: number;
  last_studied_at: string | null;
  created_at: string;
}
```

**Step 2: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -10
```

**Step 3: Commit**

```bash
git add src/types/database.ts
git commit -m "feat: add Flashcard type to database types"
```

---

### Task 3: Supabase Service — Flashcard CRUD

**Files:**
- Modify: `src/services/supabaseService.ts`

**Step 1: Add flashcard CRUD functions**

Add after the chapter CRUD section:

```typescript
// ── Flashcards ──────────────────────────────────────────────────────────

export async function fetchFlashcards(chapterId: string): Promise<Flashcard[]> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('*')
    .eq('chapter_id', chapterId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchFlashcardsBySubject(subjectId: string): Promise<Flashcard[]> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('*')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createFlashcard(
  chapterId: string,
  subjectId: string,
  front: string,
  back: string,
): Promise<Flashcard> {
  const { data, error } = await supabase
    .from('flashcards')
    .insert({ chapter_id: chapterId, subject_id: subjectId, front, back })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createFlashcardsBulk(
  cards: { chapter_id: string; subject_id: string; front: string; back: string }[],
): Promise<void> {
  if (cards.length === 0) return;
  // Insert in batches of 100
  for (let i = 0; i < cards.length; i += 100) {
    const batch = cards.slice(i, i + 100);
    const { error } = await supabase.from('flashcards').insert(batch);
    if (error) throw error;
  }
}

export async function updateFlashcard(
  id: string,
  updates: Partial<Pick<Flashcard, 'front' | 'back' | 'confidence' | 'times_studied' | 'last_studied_at'>>,
): Promise<Flashcard> {
  const { data, error } = await supabase
    .from('flashcards')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateFlashcardsBulk(
  updates: { id: string; confidence: number; times_studied: number; last_studied_at: string }[],
): Promise<void> {
  // Batch update after study session — one call per card (Supabase doesn't support bulk update)
  for (const u of updates) {
    const { error } = await supabase
      .from('flashcards')
      .update({ confidence: u.confidence, times_studied: u.times_studied, last_studied_at: u.last_studied_at })
      .eq('id', u.id);
    if (error) console.warn('[updateFlashcardsBulk] update failed for', u.id, error.message);
  }
}

export async function deleteFlashcard(id: string): Promise<void> {
  const { error } = await supabase.from('flashcards').delete().eq('id', id);
  if (error) throw error;
}

export async function countFlashcardsBySubject(subjectId: string): Promise<number> {
  const { count, error } = await supabase
    .from('flashcards')
    .select('*', { count: 'exact', head: true })
    .eq('subject_id', subjectId);
  if (error) throw error;
  return count ?? 0;
}
```

**Step 2: Add Flashcard to imports at the top of the file**

```typescript
import type { ..., Flashcard, ... } from '@/src/types/database';
```

**Step 3: Verify TypeScript**

```bash
npx tsc --noEmit
```

**Step 4: Commit**

```bash
git add src/services/supabaseService.ts
git commit -m "feat: add flashcard CRUD and bulk operations to supabaseService"
```

---

### Task 4: AddFlashcardModal Component

**Files:**
- Create: `src/components/subject/AddFlashcardModal.tsx`

Follow the `AddChapterModal` pattern. Bottom-sheet modal with two text inputs (front, back). Supports both create and edit modes via `editingFlashcard` prop.

**Key details:**
- Props: `{ visible, editingFlashcard: Flashcard | null, onSubmit: (front: string, back: string) => void, onClose: () => void }`
- Two `TextInput` fields: "Front (question)" and "Back (answer)"
- `multiline={true}` for both inputs (flashcards can be longer than chapter names)
- Max 1000 chars per field with character counter
- Submit disabled if either field is empty/whitespace
- Title: "Add Flashcard" or "Edit Flashcard"

**Step 1: Create the component**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add src/components/subject/AddFlashcardModal.tsx
git commit -m "feat: add AddFlashcardModal component"
```

---

### Task 5: FlashcardItem Component

**Files:**
- Create: `src/components/subject/FlashcardItem.tsx`

Follow the `ChapterItem` pattern. Shows truncated front text, confidence badge, long-press for edit/delete menu.

**Key details:**
- Props: `{ flashcard: Flashcard, onEdit: (f: Flashcard) => void, onDelete: (id: string) => void }`
- Left: confidence indicator (colored dot — gray=unseen, orange=weak, green=strong)
- Center: front text (numberOfLines={2}), smaller back text preview (numberOfLines={1}, secondary color)
- Long-press: action sheet with Edit / Delete / Cancel
- Delete confirms: "This will permanently delete this flashcard."
- `React.memo` with custom comparison on `id`, `front`, `back`, `confidence`

**Step 1: Create the component**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add src/components/subject/FlashcardItem.tsx
git commit -m "feat: add FlashcardItem component"
```

---

### Task 6: FlashcardList Component

**Files:**
- Create: `src/components/subject/FlashcardList.tsx`

Follow the `ChapterList` pattern. FlatList of FlashcardItems with empty state, "Add Flashcard" button, and "Import CSV" button.

**Key details:**
- Props: `{ flashcards: Flashcard[], onAdd: () => void, onImport: () => void, onEdit: (f: Flashcard) => void, onDelete: (id: string) => void }`
- Header: card count "12 flashcards" + two buttons (Add, Import CSV)
- Empty state: icon + "No flashcards yet" + "Add your own or import from CSV"
- FlatList with same performance settings as ChapterList

**Step 1: Create the component**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add src/components/subject/FlashcardList.tsx
git commit -m "feat: add FlashcardList component with empty state"
```

---

### Task 7: CSV Import Logic

**Files:**
- Create: `src/lib/flashcardCsvImport.ts`

Pure function module (no React). Handles parsing CSV content into flashcard rows.

**Key details:**
- `parseFlashcardCsv(content: string): { cards: { front: string; back: string }[]; skipped: number; errors: string[] }`
- Auto-detect delimiter: comma, tab, or semicolon (scan first 5 lines)
- Auto-detect header row: skip if first row contains "front", "question", "term" (case-insensitive)
- Handle quoted fields (for commas inside content)
- Trim whitespace, skip empty rows
- Skip rows where front or back is empty after trim
- Truncate fields > 1000 chars, add to errors array
- Return skipped count and error messages for UI

**Step 1: Create the parser**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add src/lib/flashcardCsvImport.ts
git commit -m "feat: add CSV parser for flashcard import"
```

---

### Task 8: CSV Import Flow in UI

**Files:**
- Create: `src/components/subject/ImportFlashcardsModal.tsx`

Modal that shows after file picker returns. Displays preview of parsed cards and confirmation.

**Key details:**
- Uses `expo-document-picker` to pick `.csv` or `.txt` file
- Calls `parseFlashcardCsv` on file content
- Shows preview: "Found 24 flashcards" (with skipped/error count if any)
- Confirm button → calls `createFlashcardsBulk` → closes modal
- Error states: "This doesn't look like a CSV file", "No flashcards found", file read errors

**Step 1: Create the import modal**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add src/components/subject/ImportFlashcardsModal.tsx
git commit -m "feat: add CSV import modal for flashcards"
```

---

### Task 9: Integrate Flashcards into Chapter View

**Files:**
- Modify: `app/(tabs)/(home)/subject/[id].tsx`
- Modify: `src/components/subject/ChapterList.tsx` (or create a new expandable chapter detail)

**Key details:**
- When a chapter is tapped in the Chapters tab, show a section with that chapter's flashcards
- Add state: `flashcards`, `loadingFlashcards`, `selectedChapterForFlashcards`
- Add handlers: `handleAddFlashcard`, `handleEditFlashcard`, `handleDeleteFlashcard`, `handleImportCsv`
- Add modals: `<AddFlashcardModal>` and `<ImportFlashcardsModal>`
- Fetch flashcards when a chapter is selected
- Cache flashcards per chapter: `flashcards:<chapterId>`
- Delete chapter confirmation: include flashcard count in the message

**Step 1: Add flashcard state and handlers to subject detail screen**

**Step 2: Wire up the FlashcardList, AddFlashcardModal, and ImportFlashcardsModal**

**Step 3: Verify TypeScript**

**Step 4: Commit**

```bash
git add app/(tabs)/(home)/subject/[id].tsx src/components/subject/ChapterList.tsx
git commit -m "feat: integrate flashcards into chapter view with CRUD and import"
```

---

### Task 10: Study Mode Screen

**Files:**
- Create: `app/(tabs)/(home)/subject/study-flashcards.tsx`

Full-screen study mode. Navigated to from the subject detail screen.

**Key details:**
- Route params: `{ subjectId: string, chapterId?: string }` (chapter optional — if omitted, study all)
- Fetch cards: `fetchFlashcardsBySubject` or `fetchFlashcards` depending on params
- **Shuffle algorithm:**
  - Duplicate weak cards (confidence=1) in the deck
  - Fisher-Yates shuffle the full deck
- **Card display:**
  - Centered card (80% width, themed background)
  - Tap to flip (Animated rotation or opacity crossfade)
  - Front shown initially, back after flip
  - Progress bar at top: "7 / 24"
- **Grading buttons (shown after flip):**
  - "Didn't get it" ✗ → confidence=1
  - "Got it" ✓ → confidence=2
  - Both increment times_studied and set last_studied_at
  - Debounce: disable buttons until flip animation completes
- **Session end:**
  - Collect all grade results in a ref (array of { id, confidence, times_studied, last_studied_at })
  - Call `updateFlashcardsBulk` to batch-write results
  - Show summary: total studied, correct, weak, weak-by-chapter breakdown
  - "Done" button returns to subject detail
- **Edge cases:**
  - 0 cards → show "No flashcards to study"
  - 1 card → no shuffle, just show it
  - Close mid-session → batch-write graded cards on unmount via useEffect cleanup
  - Blank back → show "No answer added" in gray

**Step 1: Create the study mode screen**

**Step 2: Verify TypeScript and navigation**

**Step 3: Commit**

```bash
git add app/(tabs)/(home)/subject/study-flashcards.tsx
git commit -m "feat: add flashcard study mode with shuffle, grading, and batch write"
```

---

### Task 11: "Study Flashcards" Button on Subject Screen

**Files:**
- Modify: `app/(tabs)/(home)/subject/[id].tsx`

**Key details:**
- Add a "Study Flashcards" button in the Chapters tab header area
- Only visible when subject has > 0 flashcards (use `countFlashcardsBySubject`)
- On press: `router.push({ pathname: '/(tabs)/(home)/subject/study-flashcards', params: { subjectId } })`
- Style: accent-colored pill button with a Cards/Sparkle icon

**Step 1: Add flashcard count state and the study button**

**Step 2: Verify TypeScript**

**Step 3: Commit**

```bash
git add app/(tabs)/(home)/subject/[id].tsx
git commit -m "feat: add Study Flashcards button to subject detail"
```

---

### Task 12: Revision Day Suggestion

**Files:**
- Modify: `src/components/home/RevisionCard.tsx`

**Key details:**
- When a revision is due for a chapter and that chapter has flashcards, show a subtle link: "Study 15 flashcards"
- This requires knowing the flashcard count per chapter — can be fetched during boot or lazily
- Tapping the link navigates to study mode for that specific chapter
- Non-blocking: the revision can still be marked complete without studying

**Step 1: Add flashcard count to revision card data**

**Step 2: Add the "Study flashcards" link to RevisionCard**

**Step 3: Verify TypeScript**

**Step 4: Commit**

```bash
git add src/components/home/RevisionCard.tsx
git commit -m "feat: add flashcard study suggestion to revision cards"
```

---

## Testing Checklist

- [ ] Create a flashcard for a chapter — appears in the list
- [ ] Edit a flashcard — changes persist after refresh
- [ ] Delete a flashcard — removed from list, confirm dialog shows
- [ ] Import a CSV with 10+ cards — all appear in the chapter
- [ ] Import a CSV with tab delimiters — works
- [ ] Import a CSV with header row — header is skipped
- [ ] Import a malformed CSV — shows error count, valid cards still imported
- [ ] Import a non-CSV file — graceful error message
- [ ] Study mode with 1 card — works, shows summary
- [ ] Study mode with 20+ cards — shuffle works, weak cards appear more
- [ ] Grade "Didn't get it" — confidence becomes 1
- [ ] Grade "Got it" — confidence becomes 2
- [ ] Close study mid-session — graded cards are saved
- [ ] Study All from subject level — combines all chapter flashcards
- [ ] Delete a chapter with flashcards — confirm mentions flashcard count, cascade deletes
- [ ] Empty states — correct messages when no flashcards exist
- [ ] TypeScript: `npx tsc --noEmit` passes with 0 errors
