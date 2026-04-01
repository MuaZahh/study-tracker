# Enhanced Insights — Design Spec

## Overview

Enrich per-subject insights with more actionable data, and add a cross-subject insights dashboard accessible from the home screen. The cross-subject dashboard is gated behind the $1.99 insights unlock.

## Per-Subject Insights Tab (Enriched)

Existing (keep):
- Score overview (avg/best/worst)
- Score trend (improving/declining)
- Smart recommendations

New additions:
1. **Chapter Mastery Ranking** — ranked list of all chapters by mastery score (composite of: topicals completed, revision completion rate, difficult chapter frequency in papers). Shows a progress bar per chapter.
2. **Retention Rate Per Chapter** — for each chapter that has study sessions, show "X% of revisions completed". Color-coded: green >80%, orange 50-80%, red <50%.
3. **Daily Review Forecast** — "Next 7 days" showing how many revisions are due each day for this subject.

## Cross-Subject Dashboard (NEW — $1.99 gated)

Accessible from a card on the home screen (below the pager). Shows:

1. **Study Time Heatmap** — GitHub-style calendar grid (last 12 weeks). Each day colored by study intensity (timer sessions + study session logs). Uses green intensity scale.
2. **Exam Readiness Per Subject** — horizontal bar chart showing a composite "readiness %" per subject. Based on: chapter completion %, revision rate %, average paper score. Each bar colored by subject accent.
3. **Subject Time Distribution** — simple bar or row chart showing hours studied per subject this week/month.
4. **Daily Review Forecast** — all subjects combined, next 7 days, stacked by subject color.
5. **Revision Consistency** — current streak + longest streak.

## Data Sources (no new tables)

| Insight | Data source |
|---------|------------|
| Study time heatmap | `timer_sessions.created_at` + `study_sessions.study_date` |
| Subject time distribution | `timer_sessions` grouped by `subject_id` |
| Exam readiness | `chapters` (completion) + `revisions` (rate) + `past_papers` (avg score) |
| Chapter mastery | `chapters.topicals_completed` + revision stats + `difficultChapters` frequency |
| Retention rate | `study_sessions.revisions` — completed vs total per chapter |
| Review forecast | `study_sessions.revisions` where `date > today` |
| Streak | Already computed in `crossSubjectInsights.ts` |

## New Files

| File | Purpose |
|------|---------|
| `app/(tabs)/(home)/insights-dashboard.tsx` | Full-screen cross-subject dashboard |
| `src/components/home/InsightsDashboardCard.tsx` | Home screen card (preview + tap to open) |
| `src/components/insights/StudyHeatmap.tsx` | Calendar heatmap component |
| `src/components/insights/ExamReadiness.tsx` | Per-subject readiness bars |
| `src/components/insights/ReviewForecast.tsx` | 7-day forecast chart |
| `src/components/insights/ChapterMastery.tsx` | Ranked chapter mastery list (per-subject) |
| `src/components/insights/RetentionRates.tsx` | Per-chapter retention display |

## Modified Files

| File | Change |
|------|--------|
| `src/components/subject/InsightsTab.tsx` | Add ChapterMastery, RetentionRates, ReviewForecast sections |
| `app/(tabs)/(home)/index.tsx` | Add InsightsDashboardCard below the pager |
| `app/(tabs)/(home)/_layout.tsx` | Add insights-dashboard route |
| `src/lib/bootPreloader.ts` | Compute heatmap data + readiness scores during boot |

## UI Design

### Home Screen Card
- Positioned below the pagination dots, above the existing InsightCard
- Shows: mini heatmap preview (last 4 weeks) + "Exam Readiness" with top subject score
- Purple accent border (AI/premium color)
- Tap → navigates to full dashboard
- Locked state: blurred with "Unlock Insights" overlay (same pattern as InsightsTab)

### Dashboard Screen
- Full screen with back button
- ScrollView with sections: Heatmap → Readiness → Time Distribution → Forecast → Streak
- Each section is a card with header label
- Purple accent on section headers

### Per-Subject Additions
- ChapterMastery: sorted list, each row has chapter name + mastery bar + percentage
- RetentionRates: compact rows with chapter name + "X%" + color dot
- ReviewForecast: 7 small day columns showing count badges

## Gating

- Cross-subject dashboard: gated behind `has_insights` (existing $1.99 unlock)
- Per-subject insights: FREE (already visible, encourage users to want the full picture)
