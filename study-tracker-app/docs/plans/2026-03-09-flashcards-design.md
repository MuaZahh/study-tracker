# Flashcards Feature Design

## Goal
Add chapter-level flashcards with CSV import, shuffle-based study mode with self-grading, and confidence tracking for weak card prioritization.

## Data Model

**New `flashcards` table:**

| Column | Type | Notes |
|---|---|---|
| id | uuid, PK | Auto-generated |
| chapter_id | uuid, FK → chapters | Cascade on delete |
| subject_id | uuid, FK → subjects | Denormalized for fast subject-level queries |
| user_id | uuid, FK → auth.users | RLS |
| front | text (max 1000 chars) | Question/term side |
| back | text (max 1000 chars) | Answer/definition side |
| confidence | smallint, default 0 | 0=unseen, 1=weak, 2=strong |
| times_studied | int, default 0 | Total flip count |
| last_studied_at | timestamptz, nullable | Last review timestamp |
| created_at | timestamptz | Auto |

**RLS:** Users can only read/write their own flashcards (`user_id = auth.uid()`).

## UI Layout

### A. Chapter-level (create/edit)
- Tap a chapter → see flashcards section: "Flashcards (12)"
- List of cards showing truncated front text
- "Add Flashcard" button → modal with front/back inputs
- "Import CSV" button → file picker → 2-column CSV (front,back) → all cards go into this chapter
- Tap card → edit modal (pre-filled)
- Swipe to delete
- Max 500 flashcards per chapter

### B. Subject-level study button
- "Study Flashcards" button on Chapters tab header
- Opens full-screen study mode with ALL flashcards across ALL chapters
- Hidden/disabled when subject has 0 total flashcards

### C. Study mode screen
- Full-screen card view, themed background
- Tap card to flip (front → back)
- After flip: "Got it" ✓ and "Didn't get it" ✗ buttons
- Progress bar at top (card 7 of 24)
- Weak cards (confidence=1) appear ~2x more often in shuffle
- Batch-write all results to Supabase at end of session
- Session summary: cards studied, correct count, weak count, weak chapters

### D. Revision day suggestion
- When a revision is due and that chapter has flashcards, show prompt: "This chapter has 15 flashcards — study them?"
- Non-blocking — user can still mark revision complete without studying

## CSV Import

**Format:** 2-column only (front,back). Import happens from within a chapter.

**Parsing:**
- Auto-detect header row (if first row contains "front" or "question")
- Support comma and tab delimiters (auto-detect by scanning first lines)
- Support semicolons (European locales)
- Quoted fields supported
- UTF-16/BOM handling

**Flow:**
1. Tap "Import CSV" inside a chapter
2. expo-document-picker opens → select .csv or .txt
3. Parse → show preview: "Found 24 flashcards"
4. Confirm → bulk insert
5. Cache invalidated, UI refreshes

**Error handling:**
- Non-CSV file → "This doesn't look like a CSV file"
- Empty file → "No flashcards found"
- Malformed rows (missing back) → skip, show skipped count
- Large files (1000+) → batch insert in groups of 100
- Text > 1000 chars → truncate with warning

## Study Mode Logic

**Shuffle with weighting:**
- Weak cards (confidence=1) duplicated in deck for ~2x frequency
- Unseen (0) and strong (2) at normal frequency
- Shuffle the full deck

**Grading:**
- "Got it" → confidence=2, increment times_studied, update last_studied_at
- "Didn't get it" → confidence=1, same tracking
- Strong→weak transition applies immediately for rest of session

**Batch writes:**
- All card updates collected during session
- Written to Supabase in one batch at session end
- If token expired → store in AsyncStorage, retry on next app open

## Edge Cases

**Study mode:**
- 1 card → works, no shuffle needed
- All strong → pure shuffle, no weighting
- Close mid-session → batch-write progress for graded cards
- Blank back field → show "No answer added" in gray
- Rapid taps during flip → debounce until animation completes
- App backgrounded → session preserved in React state
- Token expired before batch write → AsyncStorage fallback

**CSV import:**
- Wrong file type → graceful error
- Semicolon/tab delimiters → auto-detect
- UTF-16 encoding → handle
- Very long text → truncate at 1000 chars with warning

**Data integrity:**
- Delete chapter → confirm dialog mentions flashcard count
- Whitespace-only front/back → reject
- Offline → show error (no offline support v1)
- Max 500 flashcards per chapter enforced on insert

## Future Considerations (not v1)
- Subject-level CSV import with 3-column chapter matching
- AI-powered weak card analysis and explanation generation
- Auto-generated practice variations for consistently weak cards
- Chapter-level weakness reports
- Smart study ordering (spaced repetition + weakness patterns)
