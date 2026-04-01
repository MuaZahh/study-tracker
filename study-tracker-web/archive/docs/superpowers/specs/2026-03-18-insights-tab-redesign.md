# Insights Tab Redesign — Per-Subject

**Date:** 2026-03-18
**Status:** Approved

## Problem

The current Insights tab has 8+ cards that each look at a single data source in isolation. Focus Areas showed generic low-revision chapters instead of paper-difficulty data. Revision adherence appeared in three redundant forms (discipline %, overdue alert, streak). Session quality and consistency dots are vanity metrics that don't drive action. The tab was noisy and lacked clear hierarchy.

## Goal

A student opening the Insights tab should answer two questions:
1. **"Am I on track overall?"** — readiness health check
2. **"What are my weak spots?"** — chapter-level risk analysis with composite evidence

## Design

### Section 1: Health Dashboard (1 card)

**Layout:** Readiness ring (left) + three stat rows (right), inside a single card.

| Element | Source | Logic |
|---------|--------|-------|
| Readiness score (ring, 0-100) | chapters + revisions + papers | 40pts chapter completion + 30pts revision adherence + 30pts avg paper score. Existing `readiness` computation preserved exactly. |
| Mastery | `chapterMastery.mastered` / `chapterMastery.total` | Numerator = chapters at "mastered" tier only (topicals done + ≥80% revision rate + ≥70% flashcard accuracy) |
| Score Trend | pastPapers (≥4 required) | First-half avg vs second-half avg. Threshold: diff > 2 = up, diff < -2 = down, else stable. Existing `momentum.scoreTrend` logic preserved. |
| Discipline | studySessions.revisions | % of due revisions completed on time. Existing `revisionAdherence.rate` preserved. |

**Exam countdown:** Dropped — would require adding `examDate` prop and changing parent. Not worth the prop change for this iteration.

**Readiness ring:** Large ring (140px), 6px stroke. Color follows existing thresholds: >70 green, ≥40 orange, <40 red (preserving existing `readiness` logic — a score of exactly 70 is "Needs Work"). Score number centered inside ring. Label ("On Track" / "Needs Work" / "Behind") below.

**Stats layout:** Three rows beside the ring, each with label (left, `colors.secondaryText`) and value (right, colored by threshold). Mastery shows "X / Y" format. Score Trend shows "↑ X%" in green, "↓ X%" in red, or "Stable" in gray. Discipline shows "X%" colored by existing thresholds (≥80 green, ≥50 orange, <50 red). If no papers (scoreTrend null), show "—". If no revisions (revisionAdherence null), show "—".

### Section 2: Weak Chapters — Composite Risk Analysis (1 card, hero)

Build a composite risk score for each chapter by cross-referencing ALL available data sources.

**Risk scoring (per chapter, additive):**

| Signal | Points | Condition |
|--------|--------|-----------|
| Paper difficulty | +3 per paper appearance | Chapter in `paper.difficultChapters` |
| Flashcard error rate | +4 if >60%, +2 if >40% | Aggregated as `SUM(wrong_count) / SUM(times_studied)` across all chapter flashcards with `times_studied > 0`. Skip if no studied flashcards. |
| Overdue revisions | +3 per overdue revision | `r.date < today && !r.completed` — strictly before today (today's revisions are not yet overdue) |
| Low revision adherence | +2 if <50% completed | Chapter's `completed / scheduled` for revisions where `r.date <= today` |
| Low confidence | +2 if ≤2 out of 5 | From `confidenceMap.get(chapter.id)`. If `confidenceMap` is undefined or chapter has no entry, contribute 0 points (do not treat missing as low). |
| Overconfidence | +3 if confidence ≥4 AND paper count ≥2 | Same `confidenceMap` guard — skip if undefined or no entry. |
| Topicals not done | +1 | `!chapter.topicals_completed` |
| No study sessions | +1 | Chapter has zero study sessions |

**Evidence strings:** For each signal that contributed points, generate a human-readable reason:
- Paper difficulty: `"Struggled in X papers"`
- Flashcard error rate: `"X% flashcard accuracy"` (inverted: `100 - errorRate*100`)
- Overdue revisions: `"X overdue revisions"`
- Low revision adherence: `"Only X% revised"`
- Low confidence: `"Confidence X/5"`
- Overconfidence: `"Rated X/5 but struggled in Y papers"`
- Topicals not done: `"Topicals not done"`
- No study sessions: `"Not started"`

**Rendering:**
- Card header: "Weak Chapters"
- Show top chapters by risk score, max 4, minimum threshold of 3 points
- Each item: chapter name (bold), severity border-left (red if score ≥6, orange if ≥3)
- Evidence line below name: all contributing reasons joined with " · " separator

**Empty state:** If no chapters score ≥3, show green checkmark + "All chapters on track"

**What this replaces:** Focus Areas, Overdue Revisions alert, Flashcard Focus Areas, standalone Discipline card. All folded into per-chapter composite evidence.

### Section 3: Conditional Alerts (0-2 cards)

**Leech Alert** — renders only if flashcards exist with `times_studied ≥ 3` AND `wrong_count / times_studied > 0.5`. Shows warning icon, count of problem cards, "Cards you keep getting wrong — consider rewriting them", and up to 3 card fronts. Keep existing logic unchanged.

**Neglect Warning** — renders only if no study activity (sessions or timer) for ≥5 days AND incomplete chapters exist. Shows days since last activity + count of incomplete chapters. Keep existing logic unchanged.

### What's Cut

| Removed | Reason |
|---------|--------|
| Session quality (deep sessions, avg minutes) | Vanity metric, doesn't help exam prep |
| Consistency dots (4/7 days) | Feel-good visual, doesn't drive action |
| Standalone overdue revisions card | Folded into chapter risk evidence |
| Standalone discipline % card | Moved to health dashboard stat row |
| Revision streak | Demotivating when 0; misleading (skips days with no due revisions) |
| Score trajectory callout | Already removed; data lives in health dashboard trend |
| Half-row momentum strip | Replaced by health dashboard stats |

### Dead Code to Remove

| Computed value | Reason |
|----------------|--------|
| `smartSuggestion` | Computed but never rendered |
| `studyConsistency` | Dots card removed |
| `sessionQuality` | Card removed |
| `flashcardFocusAreas` + `allFocusAreas` | Replaced by composite risk scoring |
| `focusAreas` (old) | Replaced by composite risk scoring |
| `momentum.revisionStreak` | Streak removed; simplify momentum to return only `scoreTrend` |
| `momentum.dueThisWeek` | Due count removed |
| `overdueRevisions` (standalone) | Folded into chapter risk; remove standalone computation |

### What Stays Unchanged

- `readiness` computation — still used for ring (thresholds preserved exactly: >70, ≥40, <40)
- `momentum.scoreTrend` — still used in health dashboard (threshold preserved: ±2)
- `leechCards` — still used for leech alert
- `neglectWarning` — still used for neglect alert
- `chapterMastery` — still used for mastery stat (all four tiers computed, only `mastered` shown in stat row)
- `revisionAdherence` — still used for discipline stat
- Locked state (dark scrim overlay + unlock card) — unchanged
- Empty state (`EmptyInsightsState`) — unchanged
- `onScroll` passthrough — unchanged
- Ring constants (`RING_SIZE`, `CIRCUMFERENCE`, etc.) — unchanged

## Data Flow

```
Props in (UNCHANGED):
  pastPapers, studySessions, chapters, confidenceMap?, flashcards?, timerSessions?

Computations:
  readiness          → ring score + label + color (EXISTING)
  chapterMastery     → mastery fraction for stat row (EXISTING)
  scoreTrend         → score trend for stat row (SIMPLIFIED from momentum)
  revisionAdherence  → discipline % for stat row (EXISTING)
  chapterRiskScores  → NEW: composite risk per chapter → top 4 weak chapters
  leechCards         → conditional alert (EXISTING)
  neglectWarning     → conditional alert (EXISTING)

Render order:
  1. Health Dashboard card (ring + stats)
  2. Weak Chapters card (risk list)
  3. Leech Alert (if any)
  4. Neglect Warning (if applicable)
```

## File Changes

| File | Change |
|------|--------|
| `src/components/subject/InsightsTab.tsx` | Rewrite: new layout, composite risk scoring, remove dead computations, simplify momentum |
| No other files affected | Props interface and parent component unchanged |
