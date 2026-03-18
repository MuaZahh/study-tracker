# Daily Study Plan — Design Spec

## Overview

Add a personalized daily study plan to the home screen. The app generates a prioritized list of 3-5 tasks each day based on the student's data — exam dates, weak chapters, due revisions, neglected subjects, and flashcard leeches. Free users get the local algorithm. Premium users can enhance with AI coaching notes.

## User Flow

1. Student opens app → home screen shows "Today's Plan" card at the top (above calendar strip)
2. Card shows 2 tasks collapsed, expandable to see all 4-5
3. Each task: priority dot + title + subject + estimated time + checkbox
4. Tap task → navigates to relevant screen (revisions, subject detail, flashcard study)
5. Tap checkbox → marks complete, strikethrough + green check animation
6. All done → celebration state ("All done for today!")
7. Premium: "Enhance with AI" button sends plan to Claude, returns coaching-quality version

## Plan Generation (Local Algorithm — Free)

### Priority Scoring

Each potential task gets a score. Top 4 tasks are selected.

| Factor | Points | Condition |
|--------|--------|-----------|
| Revision due today | +40 | `revision.date === today && !revision.completed` |
| Revision due this week | +20 | `revision.date` within 7 days |
| Exam in <7 days | +30 | `subject.exam_date - today < 7` |
| Exam in <14 days | +20 | `subject.exam_date - today < 14` |
| Chapter flagged difficult 3+ times | +25 | Appears in `difficultChapters` of 3+ past papers |
| Chapter flagged difficult 1-2 times | +15 | Appears in 1-2 past papers |
| Subject not studied in 5+ days | +20 | No `timer_sessions` or `study_sessions` in last 5 days |
| Low revision completion (<50%) | +15 | `completedRevisions / totalDueRevisions < 0.5` for that subject |
| Flashcard leeches exist | +10 | Subject has cards with `wrong_count/times_studied > 0.5` and `times_studied >= 3` |

### Task Types

| Type | Title format | Estimated time | Navigation target |
|------|-------------|----------------|-------------------|
| `revision` | "Complete X revisions for [Subject]" | 15 min | Home screen revisions |
| `study_chapter` | "Study [Chapter] — [Subject]" | 30 min | Subject detail → chapter |
| `past_paper` | "Do [Paper X Session Year] — [Subject]" | 45 min | Subject detail → papers tab |
| `review_flashcards` | "Review X problem cards — [Subject]" | 10 min | Study flashcards screen |

### Priority Labels

- **Urgent** (red dot): score > 50
- **Important** (orange dot): score 25-50
- **Maintenance** (green dot): score < 25

### Deduplication

- Max 2 tasks per subject (prevent one subject dominating)
- Don't suggest past papers the student has already done
- Don't suggest studying chapters that are fully completed (topicals done + high revision rate)

## AI Enhancement (Premium — 1 credit)

### Edge Function: `enhance-study-plan`

**Request:**
```json
{
  "tasks": [...localPlanTasks],
  "student_context": {
    "subjects": [{ "name", "exam_date", "readiness_pct" }],
    "yesterday_completed": 3,
    "yesterday_total": 4,
    "streak": 5,
    "weakest_subject": "Physics"
  }
}
```

**Response:**
```json
{
  "tasks": [
    {
      ...originalTask,
      "coaching_note": "You improved 5% on Enzymes last week — keep the momentum",
      "study_technique": "Use active recall: close notes and write from memory"
    }
  ],
  "daily_message": "Strong week so far — 4/5 tasks done yesterday. Keep it up!"
}
```

**Prompt:** Claude reorders tasks for cognitive load balance, adds personalized coaching notes and study technique suggestions per task, and generates one daily encouragement message.

**Auth + Credits:** Same pattern as `generate-flashcards` — JWT validation, credit check/deduction, refund on failure.

## Data Model

### New table: `study_plans`

```sql
CREATE TABLE public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_date date NOT NULL,
  tasks jsonb NOT NULL DEFAULT '[]',
  ai_enhanced boolean NOT NULL DEFAULT false,
  daily_message text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, plan_date)
);

ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own plans" ON public.study_plans
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

### Task interface

```typescript
interface PlanTask {
  id: string;
  type: 'revision' | 'study_chapter' | 'past_paper' | 'review_flashcards';
  subjectId: string;
  subjectName: string;
  chapterId?: string;
  chapterName?: string;
  title: string;
  reason: string;
  estimatedMinutes: number;
  priority: 'urgent' | 'important' | 'maintenance';
  completed: boolean;
  // AI enhancement fields (only present when enhanced)
  coachingNote?: string;
  studyTechnique?: string;
}
```

## New Files

| File | Purpose |
|------|---------|
| `src/lib/studyPlanGenerator.ts` | Pure function: takes subjects + sessions + papers + chapters → returns PlanTask[] |
| `src/components/home/TodaysPlanCard.tsx` | Home screen card component |
| `src/services/studyPlanService.ts` | CRUD for study_plans table + AI enhancement call |
| `supabase/functions/enhance-study-plan/index.ts` | Edge Function for AI enhancement |
| `supabase/migrations/20260317_add_study_plans.sql` | Database migration |

## Modified Files

| File | Change |
|------|--------|
| `app/(tabs)/(home)/index.tsx` | Add TodaysPlanCard above calendar strip |
| `src/lib/bootPreloader.ts` | Generate daily plan during boot if none exists for today |

## UI Design

### Card States

**Collapsed (default):**
- "Today's Plan" header + "X of Y done" badge
- First 2 tasks visible
- "See X more" link

**Expanded:**
- All tasks visible
- "Enhance with AI ✨" purple button at bottom (if not enhanced yet)
- "Enhanced ✓" label if already enhanced

**All complete:**
- Green background tint
- "All done for today!" with CheckCircle icon
- Confetti or subtle celebration animation

**Empty (no data):**
- "Set exam dates and log study sessions to get your personalized plan"

### Task Row

- Left: priority dot (red/orange/green) — 8px circle
- Center: task title (Typography.body, semiBold) + reason (Typography.captionSmall, secondaryText)
- Right: estimated time badge ("15m") + checkbox
- If AI enhanced: coaching note shown below title in purple italic text
- Tap row: navigate to relevant screen
- Tap checkbox: toggle completed

### Animations (per Emil's skill)

- Task completion: checkbox fills green (200ms ease-out), text gets strikethrough + opacity 0.5
- Expand/collapse: content height animates (250ms ease-out)
- All-done celebration: scale pulse on the card (subtle)

## Gating

| Feature | Free | Premium |
|---------|------|---------|
| Daily study plan (local algorithm) | ✅ | ✅ |
| Task completion tracking | ✅ | ✅ |
| AI coaching notes + study techniques | ❌ | ✅ (1 credit) |
| Daily encouragement message | ❌ | ✅ |

## Out of Scope

- Week-ahead planning
- Notifications/reminders
- Grade prediction / "what if" scenarios
- Study time-of-day analysis
- Sharing plans with friends
