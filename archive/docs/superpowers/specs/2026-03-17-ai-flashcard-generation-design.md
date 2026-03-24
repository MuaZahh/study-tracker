# AI Flashcard Generation — Design Spec

## Overview

Add AI-powered flashcard generation to the study tracker app. Users paste text or upload a PDF, and Claude generates study flashcards that are saved to a chapter's flashcard deck.

## User Flow

1. User opens a chapter's flashcard section
2. Taps "Generate with AI" button (alongside existing "Add" and "Import")
3. `GenerateFlashcardsModal` opens with two tabs:
   - **Paste Text** — multiline text input with character count
   - **Upload PDF** — file picker via `expo-document-picker`, accepts `.pdf`, max 10 pages
4. Taps "Generate Flashcards" (disabled until content provided)
5. Loading state: skeleton cards appearing with stagger animation (50ms delay between items)
6. Results: scrollable list of generated cards, each with:
   - Checkbox (all checked by default)
   - Front text preview
   - Tap to expand → see back text + edit both fields inline
7. Footer: "Add Selected (X)" button
8. On save: cards inserted into the chapter via existing `supabaseService` flashcard functions
9. Modal closes, flashcard list refreshes with new cards

## Architecture

### Backend: Supabase Edge Function

**Endpoint:** `POST /functions/v1/generate-flashcards`

**Auth:** Bearer token (user's Supabase JWT). Unauthenticated requests rejected.

**Request body:**
```json
{
  "type": "text" | "pdf",
  "content": "<pasted text>" | null,
  "images": ["<base64 page image>", ...] | null,
  "subject_name": "Biology",
  "chapter_name": "Cell Division",
  "card_count": 10
}
```

**Response:**
```json
{
  "cards": [
    { "front": "What is mitosis?", "back": "Cell division producing two identical daughter cells..." }
  ]
}
```

**Processing:**
1. Validate JWT (user must be authenticated)
2. Check rate limit: query `ai_generations` for current month count
3. Build Claude API request with system prompt + user content
4. For text: send as user message
5. For PDF: send page images as image content blocks (vision API)
6. Parse JSON response from Claude
7. Insert row into `ai_generations` for tracking
8. Return cards array

**Model:** `claude-sonnet-4-20250514` — best balance of quality, cost, and speed. Handles vision.

**Token limit:** `max_tokens: 4096` (~30 cards max)

### Client: React Native

**New files:**

| File | Purpose |
|------|---------|
| `src/components/subject/GenerateFlashcardsModal.tsx` | Main modal — tabs, text input, PDF picker, loading, results review with checkboxes |
| `src/services/aiService.ts` | Edge Function client — submits text/PDF, parses response |
| `src/lib/pdfToImages.ts` | Converts PDF pages to base64 images for vision API |

**Modified files:**

| File | Change |
|------|--------|
| `src/components/subject/FlashcardList.tsx` | Add "Generate with AI" button |
| `app/(tabs)/(home)/subject/[id].tsx` | Wire modal visibility + save handler |

### PDF Handling

1. User selects PDF via `expo-document-picker`
2. Client converts each page to a base64 image (using a PDF renderer library)
3. Client validates: max 10 pages, reject if extraction fails
4. Base64 images sent in the request body to the Edge Function
5. Edge Function sends images to Claude vision API as image content blocks

## Claude API Prompt

**System prompt (stored in Edge Function):**
```
You are an expert study flashcard creator. Generate flashcards from the provided study material.

Rules:
- Each card should test ONE concept (atomic)
- Front: a clear, specific question
- Back: a concise, complete answer (1-3 sentences max)
- Use the student's own terminology from the source material
- For definitions: front = "What is X?", back = definition
- For processes: front = "What are the steps of X?", back = numbered steps
- For comparisons: front = "How does X differ from Y?", back = key differences
- For formulas: front = "What is the formula for X?", back = formula + what each variable represents
- Do NOT generate cards for trivial/obvious information
- Target {card_count} cards, but generate fewer if the material doesn't warrant more
- Subject: {subject_name}, Chapter: {chapter_name} — use this context to set appropriate difficulty level

Respond with ONLY a JSON array:
[{"front": "...", "back": "..."}, ...]
```

**For text input:** user content as a user message.

**For PDF:** page images as image content blocks with prefix: "Generate flashcards from these pages of study material."

## Data Model

### Existing table change

```sql
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
-- Values: 'manual' | 'ai' | 'import'
```

No user-facing distinction between AI and manual cards. Column exists for internal tracking only.

### New table: rate limiting

```sql
CREATE TABLE public.ai_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_count integer NOT NULL,
  input_type text NOT NULL CHECK (input_type IN ('text', 'pdf')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own generations" ON public.ai_generations
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own generations" ON public.ai_generations
  FOR INSERT WITH CHECK (auth.uid() = user_id);
```

### Rate limit

Flat 20 generations/month for all users. No subscription gating for now.

Edge Function checks: `SELECT count(*) FROM ai_generations WHERE user_id = $1 AND created_at > date_trunc('month', now())`

### Cost estimate

~$0.01-0.05 per generation (10-15 cards). At 20 free generations/month per user, worst case $1/user/month.

## UI Design

Modal follows existing app patterns:
- `BottomSheet` wrapper with handle bar
- `KeyboardAvoidingView` for text input
- Same typography tokens (`Typography`, `FontFamily`, `Spacing`, `BorderRadius`)
- Same color scheme (`colors.card`, `colors.card2`, `colors.accent`)

### Components inside the modal:

1. **Tab switcher** — "Paste Text" / "Upload PDF" pills at top
2. **Text input** — multiline, `colors.card2` background, placeholder text, character count in `Typography.captionSmall`
3. **PDF picker** — touchable row showing selected filename + page count, or "Select PDF" prompt
4. **Generate button** — accent color, disabled until content provided, sparkle/AI icon
5. **Loading state** — skeleton card rows with stagger animation (50ms per item, per Emil Kowalski's design skill)
6. **Results list** — each row: green checkbox (matching ChapterItem style) + front text. Tap to expand: editable front + back fields
7. **Footer** — "Add Selected (X)" accent button

Research Mobbin for proven patterns for:
- AI generation loading states
- Card review/selection lists
- Text input with tab switcher

## Error Handling

| Scenario | Response |
|----------|----------|
| Empty/garbage text | "Couldn't generate cards from this content. Try pasting more detailed notes." |
| PDF > 10 pages | Client-side block: "Select up to 10 pages. For longer documents, generate in batches." |
| PDF unreadable | "This PDF format isn't supported. Try pasting the text instead." |
| Claude API down/timeout | "AI generation is temporarily unavailable. Please try again in a moment." |
| Rate limit hit (20/month) | "You've reached the monthly generation limit (20). Resets on the 1st." |
| Network offline | Existing NetworkProvider offline banner |
| Malformed JSON from Claude | Edge Function retries once, then returns error |
| User closes modal mid-generation | Request result discarded, no partial saves |
| 0 cards generated | "The AI couldn't extract any study-worthy content. Try providing more specific material." |

All errors use `toUserMessage()` pattern — never expose raw API errors.

## Out of Scope

- Subscription/pro gating (add later)
- Upgrade CTAs
- User-facing AI/manual card distinction
- Anki/Quizlet import
- Collaborative decks
- Study modes (Quick/Deep/Cram)
