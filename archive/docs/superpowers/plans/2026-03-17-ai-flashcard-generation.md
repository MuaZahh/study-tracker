# AI Flashcard Generation — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add AI-powered flashcard generation — users paste text or upload a PDF, Claude generates study flashcards saved to a chapter.

**Architecture:** Supabase Edge Function (Deno) proxies Claude API. React Native client sends text or PDF page images, receives generated cards, lets user review/edit/select before bulk-saving to existing flashcards table.

**Tech Stack:** Claude Sonnet API (vision), Supabase Edge Functions (Deno), expo-document-picker, react-native-pdf-lib or expo-file-system for PDF handling, existing Reanimated for animations.

**Spec:** `docs/superpowers/specs/2026-03-17-ai-flashcard-generation-design.md`

---

## File Map

### New Files
| File | Responsibility |
|------|---------------|
| `supabase/functions/generate-flashcards/index.ts` | Edge Function: auth, rate limit, Claude API call, JSON response |
| `src/services/aiService.ts` | Client: call Edge Function, handle errors, parse response |
| `src/lib/pdfToImages.ts` | Convert PDF pages to base64 images for Claude vision |
| `src/components/subject/GenerateFlashcardsModal.tsx` | Modal UI: tabs, text input, PDF picker, loading, results review |
| `supabase/migrations/20260317_add_ai_generation_tables.sql` | Migration: `ai_generations` table + `source` column on flashcards |

### Modified Files
| File | Change |
|------|--------|
| `src/components/subject/FlashcardList.tsx` | Add "Generate with AI" button alongside existing Add/Import |
| `app/(tabs)/(home)/subject/[id].tsx` | Wire GenerateFlashcardsModal visibility + save handler |
| `src/types/database.ts` | Add `source` field to Flashcard interface |
| `src/services/supabaseService.ts` | Update `createFlashcardsBulk` to accept optional `source` param |

---

## Chunk 1: Database & Types

### Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/20260317_add_ai_generation_tables.sql`

- [ ] **Step 1: Write the migration SQL**

```sql
-- Add source column to flashcards (tracks origin: manual, ai, import)
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

-- Rate limiting table for AI generations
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

- [ ] **Step 2: Apply migration to Supabase**

Run via Supabase MCP `execute_sql` or `apply_migration` tool.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260317_add_ai_generation_tables.sql
git commit -m "feat: add ai_generations table and source column on flashcards"
```

### Task 2: Update TypeScript Types

**Files:**
- Modify: `src/types/database.ts` (Flashcard interface)

- [ ] **Step 1: Add source field to Flashcard interface**

In `src/types/database.ts`, add to the `Flashcard` interface:
```typescript
source?: 'manual' | 'ai' | 'import';
```

- [ ] **Step 2: Update createFlashcardsBulk to accept source**

In `src/services/supabaseService.ts`, update the `createFlashcardsBulk` function signature:
```typescript
export async function createFlashcardsBulk(
  cards: { chapter_id: string; subject_id: string; front: string; back: string; source?: string }[],
): Promise<void> {
```

No other changes needed — the existing insert passes through all fields.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: clean

- [ ] **Step 4: Commit**

```bash
git add src/types/database.ts src/services/supabaseService.ts
git commit -m "feat: add source field to Flashcard type and createFlashcardsBulk"
```

---

## Chunk 2: Supabase Edge Function

### Task 3: Create the Edge Function

**Files:**
- Create: `supabase/functions/generate-flashcards/index.ts`

- [ ] **Step 1: Create the Edge Function file**

```typescript
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CLAUDE_API_KEY = Deno.env.get("CLAUDE_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const RATE_LIMIT = 20; // generations per month

const SYSTEM_PROMPT = `You are an expert study flashcard creator. Generate flashcards from the provided study material.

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
[{"front": "...", "back": "..."}, ...]`;

interface RequestBody {
  type: "text" | "pdf";
  content?: string;
  images?: string[];
  subject_name: string;
  chapter_name: string;
  card_count?: number;
}

Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  // Auth
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  // Rate limit check
  const { count, error: countError } = await supabase
    .from("ai_generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString());

  if (countError) {
    return new Response(JSON.stringify({ error: "Rate limit check failed" }), { status: 500 });
  }
  if ((count ?? 0) >= RATE_LIMIT) {
    return new Response(
      JSON.stringify({ error: "You've reached the monthly generation limit (20). Resets on the 1st." }),
      { status: 429 },
    );
  }

  // Parse body
  const body: RequestBody = await req.json();
  const { type, content, images, subject_name, chapter_name, card_count = 12 } = body;

  if (!subject_name || !chapter_name) {
    return new Response(JSON.stringify({ error: "Missing subject_name or chapter_name" }), { status: 400 });
  }
  if (type === "text" && (!content || content.trim().length < 20)) {
    return new Response(JSON.stringify({ error: "Text content too short. Provide more material." }), { status: 400 });
  }
  if (type === "pdf" && (!images || images.length === 0)) {
    return new Response(JSON.stringify({ error: "No PDF images provided" }), { status: 400 });
  }
  if (type === "pdf" && images && images.length > 10) {
    return new Response(JSON.stringify({ error: "Maximum 10 pages allowed" }), { status: 400 });
  }

  // Build Claude messages
  const systemPrompt = SYSTEM_PROMPT
    .replace("{card_count}", String(card_count))
    .replace("{subject_name}", subject_name)
    .replace("{chapter_name}", chapter_name);

  const userContent: any[] = [];

  if (type === "text") {
    userContent.push({ type: "text", text: content! });
  } else {
    userContent.push({ type: "text", text: "Generate flashcards from these pages of study material." });
    for (const img of images!) {
      userContent.push({
        type: "image",
        source: { type: "base64", media_type: "image/png", data: img },
      });
    }
  }

  // Call Claude API
  let claudeResponse: Response;
  try {
    claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: "user", content: userContent }],
      }),
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "AI generation is temporarily unavailable. Please try again in a moment." }),
      { status: 503 },
    );
  }

  if (!claudeResponse.ok) {
    return new Response(
      JSON.stringify({ error: "AI generation is temporarily unavailable. Please try again in a moment." }),
      { status: 503 },
    );
  }

  const claudeData = await claudeResponse.json();
  const textBlock = claudeData.content?.find((b: any) => b.type === "text");
  if (!textBlock?.text) {
    return new Response(
      JSON.stringify({ error: "The AI couldn't extract any study-worthy content. Try providing more specific material." }),
      { status: 422 },
    );
  }

  // Parse JSON from Claude response
  let cards: { front: string; back: string }[];
  try {
    // Claude sometimes wraps JSON in markdown code fences
    const cleaned = textBlock.text.replace(/```json?\n?/g, "").replace(/```\n?/g, "").trim();
    cards = JSON.parse(cleaned);
  } catch {
    // Retry once asking Claude to fix the JSON
    try {
      const retryResponse = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": CLAUDE_API_KEY,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 4096,
          messages: [
            { role: "user", content: userContent },
            { role: "assistant", content: textBlock.text },
            { role: "user", content: "Your response was not valid JSON. Return ONLY a valid JSON array of {front, back} objects with no other text." },
          ],
          system: systemPrompt,
        }),
      });
      const retryData = await retryResponse.json();
      const retryText = retryData.content?.find((b: any) => b.type === "text")?.text ?? "";
      const retryCleaned = retryText.replace(/```json?\n?/g, "").replace(/```\n?/g, "").trim();
      cards = JSON.parse(retryCleaned);
    } catch {
      return new Response(
        JSON.stringify({ error: "Failed to parse AI response. Please try again." }),
        { status: 422 },
      );
    }
  }

  if (!Array.isArray(cards) || cards.length === 0) {
    return new Response(
      JSON.stringify({ error: "The AI couldn't extract any study-worthy content. Try providing more specific material." }),
      { status: 422 },
    );
  }

  // Validate card structure
  cards = cards.filter((c) => typeof c.front === "string" && typeof c.back === "string" && c.front.trim() && c.back.trim());

  if (cards.length === 0) {
    return new Response(
      JSON.stringify({ error: "The AI couldn't extract any study-worthy content. Try providing more specific material." }),
      { status: 422 },
    );
  }

  // Log generation for rate limiting
  await supabase.from("ai_generations").insert({
    user_id: user.id,
    card_count: cards.length,
    input_type: type,
  });

  return new Response(JSON.stringify({ cards }), {
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
});
```

- [ ] **Step 2: Set the CLAUDE_API_KEY secret on Supabase**

```bash
supabase secrets set CLAUDE_API_KEY=sk-ant-...
```

- [ ] **Step 3: Deploy the Edge Function**

```bash
supabase functions deploy generate-flashcards
```

- [ ] **Step 4: Test with curl**

```bash
curl -X POST https://xsapgtmbbtszqisaktpu.supabase.co/functions/v1/generate-flashcards \
  -H "Authorization: Bearer <user-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"type":"text","content":"Mitosis is a type of cell division...","subject_name":"Biology","chapter_name":"Cell Division"}'
```

Expected: `{"cards":[{"front":"...","back":"..."},...]}`

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/generate-flashcards/
git commit -m "feat: add generate-flashcards Edge Function with Claude API"
```

---

## Chunk 3: Client Service Layer

### Task 4: AI Service Client

**Files:**
- Create: `src/services/aiService.ts`

- [ ] **Step 1: Create the AI service**

```typescript
import { supabase } from '@/src/lib/supabase';

export interface GeneratedCard {
  front: string;
  back: string;
}

interface GenerateRequest {
  type: 'text' | 'pdf';
  content?: string;
  images?: string[];
  subjectName: string;
  chapterName: string;
  cardCount?: number;
}

export async function generateFlashcards(req: GenerateRequest): Promise<GeneratedCard[]> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-flashcards`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: req.type,
      content: req.content,
      images: req.images,
      subject_name: req.subjectName,
      chapter_name: req.chapterName,
      card_count: req.cardCount ?? 12,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? 'AI generation failed. Please try again.');
  }

  const data = await response.json();
  return data.cards;
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/services/aiService.ts
git commit -m "feat: add AI service client for flashcard generation"
```

### Task 5: PDF to Images Utility

**Files:**
- Create: `src/lib/pdfToImages.ts`

- [ ] **Step 1: Install expo-document-picker if not present**

```bash
npx expo install expo-document-picker
```

- [ ] **Step 2: Create the PDF utility**

Note: React Native doesn't have native PDF rendering. Use `expo-file-system` to read the file as base64 and send the raw PDF to the Edge Function (which can handle it). Alternatively, for true page-image extraction, use `react-native-pdf-renderer` or send raw PDF bytes to Claude (which accepts PDF as a document type).

Updated approach: send the PDF as a base64 document to Claude (Claude supports PDF input directly as of 2025), avoiding the need for page-by-page image conversion.

```typescript
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

export interface PdfPickResult {
  base64: string;
  name: string;
  size: number;
}

const MAX_SIZE_MB = 20;

export async function pickAndReadPdf(): Promise<PdfPickResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const fileSizeMB = (asset.size ?? 0) / (1024 * 1024);

  if (fileSizeMB > MAX_SIZE_MB) {
    throw new Error(`PDF is too large (${fileSizeMB.toFixed(1)}MB). Maximum is ${MAX_SIZE_MB}MB.`);
  }

  const base64 = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  return {
    base64,
    name: asset.name,
    size: asset.size ?? 0,
  };
}
```

- [ ] **Step 3: Update Edge Function to accept PDF as document**

Update the Edge Function's PDF handling to send the PDF as a `document` content block (Claude's native PDF support) instead of per-page images:

```typescript
// In the Edge Function, replace the image content blocks with:
if (type === "pdf") {
  userContent.push({ type: "text", text: "Generate flashcards from this study material PDF." });
  userContent.push({
    type: "document",
    source: { type: "base64", media_type: "application/pdf", data: body.pdf_base64! },
  });
}
```

Update the `RequestBody` interface to include `pdf_base64?: string`.

- [ ] **Step 4: Update aiService.ts to send pdf_base64**

```typescript
// In generateFlashcards, for PDF type:
body: JSON.stringify({
  type: req.type,
  content: req.content,
  pdf_base64: req.pdfBase64,
  subject_name: req.subjectName,
  chapter_name: req.chapterName,
  card_count: req.cardCount ?? 12,
}),
```

Update `GenerateRequest` to include `pdfBase64?: string`.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 6: Commit**

```bash
git add src/lib/pdfToImages.ts src/services/aiService.ts supabase/functions/generate-flashcards/index.ts
git commit -m "feat: add PDF picker and update Edge Function for native PDF support"
```

---

## Chunk 4: Generate Flashcards Modal UI

### Task 6: Research UI Patterns on Mobbin

Before building the modal, search Mobbin for design inspiration:

- [ ] **Step 1: Search Mobbin for AI generation loading states**

Use `search_mobbin_flows` for apps like ChatGPT, Notion, to see how they handle AI generation loading UX.

- [ ] **Step 2: Search Mobbin for card selection/review lists**

Search for selection list patterns in Todoist, Things 3, or similar task apps.

- [ ] **Step 3: Document findings**

Note which patterns to follow in the modal implementation.

### Task 7: Build GenerateFlashcardsModal

**Files:**
- Create: `src/components/subject/GenerateFlashcardsModal.tsx`

- [ ] **Step 1: Create the modal component**

The modal has 4 states: `input` → `generating` → `review` → (saved/closed)

Build with these sections:
1. **Tab switcher** — "Paste Text" / "Upload PDF" pills
2. **Text input** — multiline with character count
3. **PDF picker** — touchable row with file info
4. **Generate button** — accent, disabled until content
5. **Loading state** — skeleton rows with stagger (50ms per Emil's skill)
6. **Results list** — checkboxes + front preview, tap to expand/edit
7. **Footer** — "Add Selected (X)" button

Follow existing modal patterns: `BottomSheet` wrapper, `KeyboardAvoidingView`, `ScrollView`, handle bar, same spacing/typography tokens.

Use green checkboxes (matching ChapterItem style) for the results list.
Use white checkboxes for the tab switcher if applicable.

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/subject/GenerateFlashcardsModal.tsx
git commit -m "feat: add GenerateFlashcardsModal with text/PDF input and review UI"
```

### Task 8: Wire Modal into Subject Detail Screen

**Files:**
- Modify: `src/components/subject/FlashcardList.tsx`
- Modify: `app/(tabs)/(home)/subject/[id].tsx`

- [ ] **Step 1: Add "Generate with AI" button to FlashcardList**

Add a new prop `onGenerate` to `FlashcardListProps`. Add a button alongside the existing "Import CSV" button:

```tsx
<TouchableOpacity style={styles.generateButton} onPress={onGenerate} activeOpacity={0.8}>
  <SparkleIcon />
  <Text style={styles.generateButtonText}>Generate with AI</Text>
</TouchableOpacity>
```

- [ ] **Step 2: Wire modal in subject/[id].tsx**

Add state: `const [generateModalVisible, setGenerateModalVisible] = useState(false);`

Add handler that calls `createFlashcardsBulk` with `source: 'ai'`, refreshes flashcard cache, closes modal.

Pass `onGenerate={() => setGenerateModalVisible(true)}` to FlashcardList.

Render `<GenerateFlashcardsModal>` with subject/chapter context.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Test manually**

Open a chapter → tap flashcards icon → tap "Generate with AI" → paste some text → generate → review → add selected → verify cards appear in the list.

- [ ] **Step 5: Commit**

```bash
git add src/components/subject/FlashcardList.tsx app/(tabs)/(home)/subject/[id].tsx
git commit -m "feat: wire GenerateFlashcardsModal into subject detail screen"
```

---

## Chunk 5: Error Handling & Polish

### Task 9: Error States & Edge Cases

- [ ] **Step 1: Add error handling to GenerateFlashcardsModal**

Map all error scenarios from the spec:
- Empty text → show inline error message
- PDF too large → show error after picker
- Rate limit → show friendly message with reset date
- Network error → show retry option
- 0 cards → show "try more specific material" message
- User closes mid-generation → discard result

All errors use existing `useAlert()` for critical errors, inline messages for input validation.

- [ ] **Step 2: Add loading animation per Emil's skill**

Skeleton card rows appearing with 50ms stagger delay. Use `Easing.bezier(0.23, 1, 0.32, 1)` for all animations. Loading → results transition should use opacity fade (200ms ease-out).

- [ ] **Step 3: Type-check and test**

Run: `npx tsc --noEmit`
Test all error paths manually.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add error handling and polish to AI flashcard generation"
```

### Task 10: Update CLAUDE.md

- [ ] **Step 1: Add AI generation docs to CLAUDE.md**

Add under a new section:
```markdown
## AI Flashcard Generation
- Supabase Edge Function `generate-flashcards` proxies Claude Sonnet API
- Client: `src/services/aiService.ts` calls Edge Function with user's JWT
- PDF: sent as base64 document, Claude handles natively
- Rate limit: 20 generations/month per user, tracked in `ai_generations` table
- `flashcards.source` column: 'manual' | 'ai' | 'import' (internal tracking only)
- Modal: `GenerateFlashcardsModal` — text/PDF input → loading → review with checkboxes → bulk save
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add AI flashcard generation to CLAUDE.md"
```
