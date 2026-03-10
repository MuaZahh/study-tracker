# Cross-Subject Insights Engine

## Context

The home screen currently shows a single, basic insight ("Physics needs attention — X revisions overdue") computed from overdue revision counts only. The app has rich data: study sessions with spaced repetition revisions, past papers with scores and difficult chapter links, timer sessions, and chapter completion status. This plan designs a comprehensive insights engine that leverages all of this data to give students genuinely actionable guidance on where to focus their limited study time.

## Architecture

### New file: `src/lib/crossSubjectInsights.ts`
Pure-function module. No React, no hooks — just data in, insights out. Testable and fast.

### New service: `fetchAllPastPapers()` in `supabaseService.ts`
Bulk-fetches all past papers with difficult chapters (junction table) and notes. Mirrors the existing `fetchAllStudySessions()` pattern. Needed because insights require cross-subject past paper analysis.

### Integration: `bootPreloader.ts`
- Add `fetchAllPastPapers()` as a 4th parallel call in the `Promise.all` (currently 3: chapters, sessions, timer sessions)
- Call `computeInsights()` with the full dataset
- Replace the simple `insightData: { title, subtitle, empty }` with `insights: CrossSubjectInsight[]`

### Rotation state: AsyncStorage
Track which insights have been shown to avoid staleness. Key: `insight_rotation_state`.

---

## Data Types

```typescript
// src/lib/crossSubjectInsights.ts

export type InsightPriority = 'critical' | 'warning' | 'info' | 'positive';

export interface CrossSubjectInsight {
  id: string;                    // Deterministic ID for dedup (e.g. "neglected:subject-uuid")
  type: string;                  // Insight type key
  priority: InsightPriority;
  title: string;
  subtitle: string;
  actionType: 'navigate_subject' | 'navigate_insights' | 'show_revisions' | 'none';
  actionPayload?: { subjectId?: string; tab?: string };
  score: number;                 // Higher = more important
}

export interface InsightInput {
  subjects: Subject[];
  allSessions: StudySession[];
  allChapters: Chapter[];
  allPastPapers: PastPaper[];
  allTimerSessions: TimerSession[];
  today: string;
}
```

---

## The 12 Insight Types

### Critical Priority

**1. SUBJECT_AT_RISK**
- **Trigger:** Subject avg score < 50% on last 3 papers, OR revision rate < 30% with 10+ due
- **Title:** `"{subject} needs urgent attention"`
- **Subtitle:** `"Avg {avg}% on recent papers"`
- **Action:** navigate_subject
- **Score:** 120 + (50 - avg)

**2. REVISION_CRISIS**
- **Trigger:** Global revision completion rate < 40% with 10+ due
- **Title:** `"Revision completion is at {rate}%"`
- **Subtitle:** `"{overdueCount} revisions overdue across {subjectCount} subjects"`
- **Action:** show_revisions
- **Score:** 150 - rate

**3. DIFFICULT_CHAPTER_UNREVISED**
- **Trigger:** Chapter in difficultChapters of 2+ past papers AND has 0 sessions or <50% revision completion
- **Title:** `"'{chapter}' keeps coming up as difficult"`
- **Subtitle:** `"Flagged in {count} papers but {never studied / only X% revised}"`
- **Action:** navigate_subject (to that subject)
- **Score:** 90 + (paperCount * 10) + (noSessions ? 30 : 0)

### Warning Priority

**4. NEGLECTED_SUBJECT**
- **Trigger:** Subject has 0 study sessions in last 14 days AND has overdue revisions
- **Title:** `"{subject} hasn't been touched in {days} days"`
- **Subtitle:** `"{overdueCount} revisions overdue"`
- **Action:** navigate_subject
- **Score:** days * overdueCount (capped at 100) + 50

**5. STUDY_IMBALANCE**
- **Trigger:** One subject >60% of study time (last 14 days), 2+ other subjects <10% each
- **Title:** `"Most study time is going to {topSubject}"`
- **Subtitle:** `"{neglected1} and {neglected2} need more time"`
- **Action:** navigate_subject (most neglected)
- **Score:** 80 + (imbalancePercent - 60)

**6. CROSS_SUBJECT_SCORE_DECLINE**
- **Trigger:** Avg score across all subjects dropped >5% (last 3 vs previous 3 papers per subject, need 2+ subjects with 4+ papers)
- **Title:** `"Scores are dropping across subjects"`
- **Subtitle:** `"Average down ~{diff}% — {worstSubject} dropped the most"`
- **Action:** navigate_insights (worst subject)
- **Score:** 70 + abs(diff) * 2

**7. MOMENTUM_LOSING**
- **Trigger:** Days active this week < last week by 2+, AND completed revisions this week < last week by 30%+
- **Title:** `"Study activity is dropping off"`
- **Subtitle:** `"Only {daysThisWeek} active days this week vs {daysLastWeek} last week"`
- **Action:** show_revisions
- **Score:** 75 + (dropPercent * 0.5)

### Info Priority

**8. TOPICALS_OPPORTUNITY**
- **Trigger:** Subject has 3+ chapters with topicals_completed=false AND 2+ past papers logged
- **Title:** `"Complete topicals for {subject}"`
- **Subtitle:** `"{count} chapters without topical practice"`
- **Action:** navigate_subject (chapters tab)
- **Score:** 40 + incompleteCount * 3

**9. NO_PAPERS_LOGGED**
- **Trigger:** Subject has 5+ study sessions but 0 past papers
- **Title:** `"Test yourself in {subject}"`
- **Subtitle:** `"You've studied {count} chapters but haven't tried a past paper"`
- **Action:** navigate_subject (papers tab)
- **Score:** 35 + (sessionCount > 10 ? 15 : 0)

### Positive Priority

**10. EXAM_READY_SUBJECT**
- **Trigger:** Subject avg >= 80% on last 3 papers, revision rate >= 75%, >50% chapters with topicals done
- **Title:** `"{subject} is looking exam-ready!"`
- **Subtitle:** `"Avg {avg}% on recent papers — {revRate}% revision rate"`
- **Action:** navigate_insights
- **Score:** 15 + avg

**11. MOMENTUM_BUILDING**
- **Trigger:** Days active this week > last week, AND revision rate this week > last week by 10%+
- **Title:** `"You're building momentum!"`
- **Subtitle:** `"{daysThisWeek} active days this week vs {daysLastWeek} last week"`
- **Action:** none
- **Score:** 20 + improvementPercent * 0.5

**12. STREAK_MILESTONE**
- **Trigger:** Streak hits 3, 7, 14, or 30 days
- **Title:** `"{streak}-day revision streak!"`
- **Subtitle:** `"Consistency is the key to long-term memory"`
- **Action:** none
- **Score:** 10 + streak

---

## Ranking & Rotation

### Home screen shows 1 insight (the most important)

**Ranking algorithm:**
1. Compute all 12 generators → collect all triggered insights
2. Sort by `score` descending
3. Apply staleness penalty: if insight ID matches `lastShownId` from AsyncStorage AND was shown <6 hours ago, penalize by -200
4. Return top-ranked insight (or null if none triggered)

**Rotation state** (AsyncStorage key `insight_rotation_state`):
```typescript
{ lastShownId: string; lastShownAt: string; }
```
- On each boot, read rotation state, apply penalties, pick top insight, save new state
- Positive insights: max once per 24 hours (additional -200 if shown within 24h)

---

## Implementation Steps

### Step 1: Add `fetchAllPastPapers()` to supabaseService.ts
- Fetch all past_papers for the user (no subjectId filter)
- Bulk-fetch junction table (past_paper_chapters with chapters(*)) for all paper IDs
- Bulk-fetch past_paper_notes for all paper IDs
- Assemble into PastPaper[] with difficultChapters and notes populated
- Also add to cache: `pastPapers:<subject_id>` per subject (so subject detail screens benefit)

### Step 2: Create `src/lib/crossSubjectInsights.ts`
- `computeInsights(input: InsightInput): CrossSubjectInsight[]`
- 12 generator functions, each returns 0 or 1 insight (some return per-subject, so multiple)
- Helper functions for: weekly stats comparison, score trend calculation, revision rate per subject
- `selectTopInsight(insights: CrossSubjectInsight[], rotationState): CrossSubjectInsight | null`

### Step 3: Update `bootPreloader.ts`
- Import PastPaper type, add fetchAllPastPapers to Promise.all (4 parallel calls)
- Filter + cache past papers per subject (like chapters/sessions)
- Call `computeInsights()` with full dataset
- Change BootResult:
  - Remove `insightData: { title, subtitle, empty }`
  - Add `insights: CrossSubjectInsight[]`
- Read rotation state from AsyncStorage, call `selectTopInsight()`

### Step 4: Update `BootContext.tsx`
- Update BootResult type import (already uses it from bootPreloader)
- Update the AsyncStorage restore fallback to include empty insights array

### Step 5: Update `InsightCard.tsx`
- Accept `insight: CrossSubjectInsight | null` instead of title/subtitle/empty
- When null → show empty state
- Map priority to icon: critical=AlertTriangle, warning=AlertCircle, info=Lightbulb, positive=Trophy
- Map priority to icon color: critical=destructiveRed, warning=orange, info=focusBlue, positive=green

### Step 6: Update home screen `index.tsx`
- Replace `insightData` state with `activeInsight: CrossSubjectInsight | null`
- Wire InsightCard onPress → router navigation based on actionType/actionPayload
- Update the boot data consumption effect

---

## Files to Modify

| File | Change |
|------|--------|
| `src/lib/crossSubjectInsights.ts` | **NEW** — Core engine with 12 generators + ranking |
| `src/services/supabaseService.ts` | Add `fetchAllPastPapers()` bulk query |
| `src/lib/bootPreloader.ts` | Add past papers fetch, call insights engine, update BootResult |
| `src/lib/BootContext.tsx` | Update fallback bootData shape |
| `src/components/home/InsightCard.tsx` | Accept CrossSubjectInsight, add priority icons, navigation |
| `app/(tabs)/(home)/index.tsx` | Wire new insight type, handle onPress navigation |
| `src/types/database.ts` | No changes needed (PastPaper type already exists) |

---

## Verification

1. Home screen shows the highest-priority real insight (not mock data)
2. Tapping an insight navigates to the correct subject/tab
3. Re-opening the app within 6 hours rotates to a different insight (if multiple exist)
4. Empty state shows when user has no data
5. Positive insights appear when the student is doing well
6. `npx tsc --noEmit` passes
7. Boot time stays under 2s (one extra Supabase call, but parallel)
