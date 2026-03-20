# AI-Powered Weekly Insights -- Design Spec

## Overview

Add AI-powered study insights that analyze a student's aggregated study data and return personalized, actionable recommendations. Insights are generated weekly via a Supabase Edge Function calling Claude Haiku, cached for 7 days, and surfaced on the home screen, a dedicated insights screen, and (phase 2) per-subject InsightsTab.

### Goals

1. Provide personalized, data-driven study advice that goes beyond rule-based heuristics
2. Keep costs low by sending aggregated stats (not raw content) and using Claude Haiku
3. Integrate seamlessly with existing credits system (`profiles.ai_credits`)
4. Cache results to avoid redundant API calls
5. Design for zero extra cost per-subject filtering (phase 2)

### Non-Goals

- Real-time or daily insights (weekly cadence only)
- Sending raw flashcard text or personal notes to the API
- Replacing existing rule-based `crossSubjectInsights.ts` or per-subject `InsightsTab`
- Subscription gating (credits-based for now)

---

## 1. Data Aggregation Strategy

The client computes an aggregated payload before sending to the Edge Function. This keeps payloads small (~5-30KB, hard cap 50KB) and avoids sending personal content.

### Aggregation Helper

**New file:** `src/lib/insightDataAggregator.ts`

Pure function, no React. Takes the same data available in `BootContext` / `dataCache`.

```typescript
interface AggregatedStudyData {
  generated_for: string; // ISO date
  subjects: SubjectStats[];
  global: GlobalStats;
}

interface SubjectStats {
  subject_id: string;
  subject_name: string;
  total_chapters: number;
  completed_chapters: number;
  chapters: ChapterStats[];
  flashcard_summary: FlashcardSummary;
  past_papers: PastPaperSummary[];
  timer_hours_total: number;
  timer_hours_last_7d: number;
  last_studied_date: string | null; // YYYY-MM-DD
}

interface ChapterStats {
  chapter_id: string;
  chapter_name: string;
  is_complete: boolean;
  flashcard_count: number;
  confidence_distribution: { 1: number; 2: number; 3: number; 4: number; 5: number };
  pct_correct: number | null; // from study sessions
  study_session_count: number;
  last_revision_date: string | null;
  days_since_last_revision: number | null;
}

interface FlashcardSummary {
  total: number;
  by_confidence: { 1: number; 2: number; 3: number; 4: number; 5: number };
  pct_correct_overall: number | null;
  studied_count: number; // cards studied at least once
  never_studied_count: number;
}

interface PastPaperSummary {
  year: number;
  session: string;
  score_pct: number | null;
  difficult_chapters: string[]; // chapter names
}

interface GlobalStats {
  total_subjects: number;
  total_study_hours_7d: number;
  total_study_hours_30d: number;
  active_revision_streak: number; // consecutive days with at least 1 revision
  days_since_first_session: number;
}
```

### What is computed client-side

| Stat | Source |
|------|--------|
| Confidence distribution per chapter | `flashcards` table via `dataCache` |
| % correct per chapter | `study_sessions` correct/wrong counts |
| Days since last revision | `study_sessions.created_at` |
| Timer hours (7d, 30d, total) | `timer_sessions` via `dataCache` |
| Past paper scores + difficult chapters | `past_papers` table |
| Revision streak | `study_sessions` grouped by date |

### Payload size control

- Cap at 50 subjects, 100 chapters per subject (well beyond realistic usage)
- Omit chapters with zero flashcards and zero sessions (no signal)
- If serialized JSON exceeds 50KB, truncate least-active subjects with a `"truncated": true` flag

---

## 2. Edge Function Design

### Endpoint

`POST /functions/v1/generate-ai-insights`

### Auth

Bearer token (user's Supabase JWT). Unauthenticated requests rejected with 401.

### Request Body

```json
{
  "study_data": { ... }, // AggregatedStudyData (see above)
  "preferences": {
    "exam_date": "2026-06-15" | null,
    "board": "Cambridge" | null
  }
}
```

### Response Body

```json
{
  "generated_at": "2026-03-20T10:30:00Z",
  "insights": [
    {
      "id": "uuid",
      "category": "exam_readiness",
      "title": "Biology chapters need attention before June",
      "description": "3 of your 8 Biology chapters have confidence below 3, and your last revision was 12 days ago. With exams in 87 days, aim for at least 2 Biology sessions per week.",
      "priority": 1,
      "action": {
        "type": "navigate",
        "target": "subject",
        "params": { "subject_id": "uuid-here" },
        "label": "Open Biology"
      },
      "subject_ids": ["uuid-here"]
    }
  ],
  "data_hash": "sha256-hex"
}
```

### Insight Categories

| Category | Description |
|----------|-------------|
| `exam_readiness` | Overall preparedness assessment, countdown-aware if exam date set |
| `study_pattern` | Study habit analysis (consistency, time distribution, streaks) |
| `priority` | What to study next, based on weak areas and neglected subjects |
| `strategy` | Technique recommendations (spaced repetition, active recall, paper practice) |
| `motivation` | Progress celebrations, streak recognition, improvement acknowledgment |

### Insight Schema Contract

Each insight must have:
- `id`: UUID v4 (generated by Edge Function)
- `category`: one of the 5 categories above
- `title`: max 60 chars, specific (mentions subject/chapter names)
- `description`: 2-3 sentences, includes specific numbers from the data
- `priority`: 1 (most urgent) to 5 (least urgent)
- `action`: navigation action or `null` if no direct action
- `subject_ids`: array of subject UUIDs this insight relates to (for phase 2 filtering)

### System Prompt Strategy

```
You are an expert study coach analyzing a student's study data. Generate 5-8 personalized insights.

Rules:
- Be specific: reference actual subject names, chapter names, and numbers from the data
- Be actionable: each insight should tell the student WHAT to do, not just what's wrong
- Be encouraging: balance critical feedback with recognition of progress
- Priority 1-2: urgent issues (exam soon + low confidence, long neglect periods)
- Priority 3: moderate improvements (uneven study distribution, unstudied cards)
- Priority 4-5: positive reinforcement, minor optimizations
- Always include at least 1 motivation/positive insight
- If exam_date is provided, factor urgency into priorities
- For action.target: use "subject" with subject_id, "chapter" with subject_id + chapter_id, or "flashcards" with subject_id + chapter_id
- subject_ids must contain valid UUIDs from the input data

Respond with ONLY valid JSON matching this schema:
{
  "insights": [
    {
      "id": "<generate UUID v4>",
      "category": "exam_readiness | study_pattern | priority | strategy | motivation",
      "title": "<max 60 chars>",
      "description": "<2-3 sentences with specific numbers>",
      "priority": <1-5>,
      "action": { "type": "navigate", "target": "subject|chapter|flashcards", "params": { "subject_id": "...", "chapter_id": "..." }, "label": "<button text>" } | null,
      "subject_ids": ["<uuid>", ...]
    }
  ]
}
```

Few-shot example included in the prompt (1 complete example with realistic data and output).

### Model

`claude-haiku-4-20250514` -- optimized for cost and speed. Aggregated stats are structured data, not complex reasoning.

### Token Limits

- `max_tokens: 2048` (5-8 insights, ~150-200 tokens each)
- Input: ~1000-3000 tokens for typical study data

### Processing Flow

1. Validate JWT, extract `user_id`
2. Validate request body (study_data present, within size limits)
3. Compute SHA-256 hash of `study_data` JSON
4. Check `user_ai_insights` for existing non-expired row with same `data_hash` -- return cached if found (no credit charge)
5. Check credit balance (`profiles.ai_credits >= 3`)
6. Deduct 3 credits atomically (RPC or direct update)
7. Build Claude API request with system prompt + study data as user message
8. Parse JSON response, validate schema
9. Generate `data_hash`, insert into `user_ai_insights`
10. Refund credits on Claude API failure
11. Return response

### Error Handling

| Scenario | Status | Response |
|----------|--------|----------|
| No JWT / invalid JWT | 401 | `{ "error": "Unauthorized" }` |
| Missing study_data | 400 | `{ "error": "Study data is required" }` |
| Payload > 50KB | 400 | `{ "error": "Study data too large" }` |
| Insufficient credits | 402 | `{ "error": "Insufficient credits", "credits_required": 3, "credits_available": N }` |
| Claude API timeout (30s) | 504 | `{ "error": "AI service temporarily unavailable" }` |
| Claude returns malformed JSON | 422 | Retry once, then `{ "error": "Failed to generate insights" }` + refund credits |
| No study data to analyze | 422 | `{ "error": "Not enough study data for insights. Study more to unlock AI insights." }` |

---

## 3. Supabase Migration

### New Table: `user_ai_insights`

```sql
CREATE TABLE public.user_ai_insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  generated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  insights jsonb NOT NULL,
  data_hash text NOT NULL,
  credits_spent integer NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Index for fast lookup by user
CREATE INDEX idx_user_ai_insights_user_id ON public.user_ai_insights(user_id);
CREATE INDEX idx_user_ai_insights_expires ON public.user_ai_insights(expires_at);

-- RLS
ALTER TABLE public.user_ai_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own insights"
  ON public.user_ai_insights FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Service role can insert insights"
  ON public.user_ai_insights FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own insights"
  ON public.user_ai_insights FOR DELETE
  USING (auth.uid() = user_id);
```

### Cleanup

Expired rows (`expires_at < now()`) cleaned up by:
- Edge Function: delete expired rows for current user on each request
- Optional: Supabase cron job for bulk cleanup (low priority)

---

## 4. Client-Side Components

### 4a. AI Insights Service

**New file:** `src/services/aiInsightsService.ts`

Follows the same pattern as `aiService.ts`:

```typescript
interface AIInsight {
  id: string;
  category: 'exam_readiness' | 'study_pattern' | 'priority' | 'strategy' | 'motivation';
  title: string;
  description: string;
  priority: number;
  action: {
    type: 'navigate';
    target: 'subject' | 'chapter' | 'flashcards';
    params: Record<string, string>;
    label: string;
  } | null;
  subject_ids: string[];
}

interface AIInsightsResponse {
  generated_at: string;
  insights: AIInsight[];
  data_hash: string;
  cached: boolean;
}

// Fetches from Edge Function
export async function generateAIInsights(
  studyData: AggregatedStudyData,
  preferences: { examDate?: string; board?: string }
): Promise<AIInsightsResponse>;

// Fetches cached insights from Supabase table (no credit cost)
export async function getCachedInsights(): Promise<AIInsightsResponse | null>;
```

Flow:
1. `getCachedInsights()` -- check `user_ai_insights` for non-expired row
2. If cached and `data_hash` matches current data hash, return cached
3. If no cache or data changed, call `generateAIInsights()` (costs 3 credits)

### 4b. Home Screen: AI Insights Preview Card

**New file:** `src/components/home/AIInsightsCard.tsx`

Renders below the existing InsightCard (rule-based) section on the home screen. Uses `colors.purple` accent for AI branding, consistent with existing AI feature styling.

**Layout:**
- Section title: "AI Insights" in `Typography.h3`, `colors.purple` (matches existing InsightCard section title pattern)
- Card: `colors.card` background, `BorderRadius.lg`, `Shadows.card`
- Top insight: Sparkle icon (purple) + title + description (truncated to 2 lines)
- Footer row: "View all N insights" + CaretRight chevron
- If no insights cached: "Generate AI Insights" button (`colors.purple` bg, `colors.primaryText` text, `BorderRadius.full`) with credit cost label ("3 credits")
- Loading state: Skeleton card (pulse animation, 800ms)

**Navigation:**
- Tap card or "View all" -> navigate to AI Insights screen
- "Generate" button -> trigger generation, show loading, then navigate on success

### 4c. Dedicated AI Insights Screen

**New file:** `app/(tabs)/(home)/ai-insights.tsx`

Accessible from:
- Home screen AI Insights preview card
- Settings menu (add row: "AI Insights" with Sparkle icon)

**Layout:**
- Screen title: "AI Insights" (`Typography.h1`)
- Generated timestamp: "Updated 2 days ago" in `Typography.captionSmall`, `colors.secondaryText`
- Insights list: `ScrollView` with insight cards, sorted by priority (1 first)
- Each insight card:
  - Category pill: outline badge (`borderWidth: 1`, `borderColor: colors.border`, `colors.secondaryText` text, `Typography.overline`)
  - Title: `Typography.bodyLead`, `colors.primaryText`
  - Description: `Typography.bodySmall`, `colors.secondaryText`
  - Action button (if `action` is present): `colors.purpleDim` bg, `colors.purple` text, `BorderRadius.full` -- chip style matching AI button pattern
- Refresh button at bottom: "Refresh Insights (3 credits)" -- `colors.purple` bg, `colors.primaryText`, `BorderRadius.full`, disabled if insufficient credits (`opacity: 0.4`)
- Empty state (no data): illustration + "Study more to unlock AI insights" + "AI insights analyze your study patterns across all subjects"

**Category icons (Phosphor):**

| Category | Icon | Color |
|----------|------|-------|
| `exam_readiness` | `Exam` | `colors.orange` |
| `study_pattern` | `ChartLine` | `colors.purple` |
| `priority` | `Target` | `colors.red` |
| `strategy` | `Lightbulb` | `colors.yellow` |
| `motivation` | `Trophy` | `colors.green` |

### 4d. Navigation Action Handler

**New file:** `src/lib/insightNavigation.ts`

Maps insight `action` objects to Expo Router navigation calls:

```typescript
function navigateToInsightAction(
  action: AIInsight['action'],
  router: Router
): void {
  if (!action) return;
  switch (action.target) {
    case 'subject':
      router.push(`/(tabs)/(home)/subject/${action.params.subject_id}`);
      break;
    case 'chapter':
      router.push(`/(tabs)/(home)/subject/${action.params.subject_id}`);
      // Chapter tab is default, specific chapter scroll handled by param
      break;
    case 'flashcards':
      router.push(`/(tabs)/(home)/subject/${action.params.subject_id}`);
      break;
  }
}
```

### File Summary

| File | Type | Purpose |
|------|------|---------|
| `src/lib/insightDataAggregator.ts` | New | Pure function: boot data -> aggregated stats JSON |
| `src/services/aiInsightsService.ts` | New | Edge Function client + cache reader |
| `src/lib/insightNavigation.ts` | New | Insight action -> router navigation |
| `src/components/home/AIInsightsCard.tsx` | New | Home screen preview card |
| `app/(tabs)/(home)/ai-insights.tsx` | New | Dedicated AI Insights screen |
| `app/(tabs)/(home)/index.tsx` | Modified | Add AIInsightsCard to home scroll |
| `app/(tabs)/settings/index.tsx` | Modified | Add "AI Insights" settings row |
| `supabase/functions/generate-ai-insights/index.ts` | New | Edge Function |

---

## 5. Credits and Caching Logic

### Credit Cost

- **3 credits** per AI insights generation
- First weekly generation is free (Edge Function checks: if no `user_ai_insights` row exists for current calendar week, cost = 0)
- Manual refresh within the same week costs 3 credits
- Credits deducted atomically before Claude API call, refunded on failure

### Free Weekly Logic (Edge Function)

```
week_start = date_trunc('week', now()) -- Monday
has_free_generation = SELECT EXISTS(
  FROM user_ai_insights
  WHERE user_id = $1
    AND created_at >= week_start
    AND credits_spent = 0
)
IF NOT has_free_generation:
  credits_to_charge = 0, credits_spent = 0
ELSE:
  credits_to_charge = 3, credits_spent = 3
```

### Cache Hit Logic (Client)

```
1. On home screen mount (or boot):
   - getCachedInsights() -> check user_ai_insights WHERE expires_at > now()
   - If valid row exists, display cached insights (zero cost)
2. Compute current data hash client-side
3. If cached data_hash matches current hash -> "Up to date" label
4. If hash differs -> show "New data available" badge on refresh button
5. User taps refresh -> generateAIInsights() -> new row inserted, old expired
```

### Cache Invalidation

- Automatic: `expires_at` column (7 days from generation)
- Manual: user taps "Refresh Insights" on the dedicated screen
- On refresh: old row is not deleted immediately (kept for history), new row created

---

## 6. Per-Subject Filtering (Phase 2)

Each AI insight includes `subject_ids: string[]`. This enables zero-cost per-subject filtering.

### Integration with InsightsTab

In the existing `InsightsTab` component (`src/components/subject/InsightsTab.tsx`), add an "AI Insights" section below the existing rule-based sections:

```typescript
// Filter cached insights by current subject
const aiInsights = cachedInsights?.insights.filter(
  (insight) => insight.subject_ids.includes(subjectId)
) ?? [];
```

**UI in InsightsTab:**
- New section: "AI Insights" header with Sparkle icon in `colors.purple`
- Show filtered insights as compact cards (title + description, no category pill)
- "View all insights" link navigates to dedicated screen
- If no cached insights: "Generate AI Insights from Home" helper text

### No Additional API Cost

Filtering is entirely client-side from the cached JSONB. The Edge Function already generates insights that reference specific subjects, so filtering is free.

---

## 7. Error States and Edge Cases

### UI Error States

| State | Display |
|-------|---------|
| No study data at all (new user) | Empty state: "Start studying to unlock AI insights" with book illustration |
| Insufficient credits | Refresh button disabled (`opacity: 0.4`), tooltip: "You need 3 credits" |
| Generation in progress | Skeleton loading cards (pulse animation, 800ms, same as flashcard generation) |
| API error | Alert dialog: "Couldn't generate insights right now. Try again later." via `AlertContext` |
| Network offline | Existing NetworkProvider offline banner; show cached insights if available |
| Cached insights expired, no credits | Show stale insights with "Expired" badge + "Earn credits to refresh" |

### Edge Cases

| Case | Handling |
|------|----------|
| User has only 1 subject with 2 flashcards | Edge Function returns fewer insights (2-3 instead of 5-8); system prompt instructs: "generate fewer insights if data is sparse" |
| Insight references a deleted subject | Client filters out insights where `subject_ids` contains IDs not in current subjects list |
| Multiple rapid refresh taps | Debounce: disable button during generation, re-enable on response |
| User signs out and back in | Cached insights tied to `user_id`, still available after re-auth |
| Data hash collision (different data, same hash) | SHA-256 collision is negligible; hash includes timestamp component as salt |
| Clock skew (client vs server) | `expires_at` checked server-side; client uses `generated_at` for display only |
| Very large study history (power user) | Aggregation caps: 50 subjects, 100 chapters each; payload truncation at 50KB |

### Minimum Data Threshold

The Edge Function rejects requests with insufficient data to generate meaningful insights:
- At least 1 subject with at least 1 chapter
- At least 5 total flashcards across all subjects OR at least 1 past paper OR at least 1 hour of timer sessions
- Below threshold: return 422 with user-friendly message

---

## 8. Cost Estimate

| Item | Cost |
|------|------|
| Claude Haiku per generation | ~$0.001-0.005 (1-3K input tokens, 1-2K output tokens) |
| Weekly free generation per user | ~$0.005/user/week = ~$0.02/user/month |
| At 1000 users, all using free weekly | ~$20/month |
| Manual refreshes (estimated 20% of users, 2x/week) | +$4/month |
| **Total estimated (1000 users)** | **~$24/month** |

---

## 9. Deployment

1. Create Supabase migration for `user_ai_insights` table
2. Deploy Edge Function: `npx supabase functions deploy generate-ai-insights --no-verify-jwt`
3. Set secret: `npx supabase secrets set CLAUDE_API_KEY=sk-ant-...` (already set from flashcard generation)
4. Implement client files in order: aggregator -> service -> home card -> dedicated screen
5. Add route to `app/(tabs)/(home)/ai-insights.tsx`
6. Wire into home screen and settings

---

## 10. Future Considerations

- **Push notifications**: "Your weekly insights are ready" notification on Monday mornings
- **Trend tracking**: Compare current week's insights with previous weeks to show improvement
- **Exam countdown mode**: Increase insight frequency as exam date approaches (daily in final week)
- **Study plan integration**: Auto-generate study plans from priority insights
- **Insight feedback**: thumbs up/down on individual insights to improve future generations
