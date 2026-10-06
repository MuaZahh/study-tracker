# Onboarding Redesign — Design Spec

## Goal

Redesign the onboarding flow for Recall to feel personal and emotionally engaging for students aged 13-18. Key insight: "80% of revenue comes from onboarding" (Arthur Builds Stuff). Personal questions come FIRST to build emotional investment before any functional setup — matching the proven pattern from Noom, Flo, BetterMe, Duolingo, and Headspace.

## Scope

This flow applies to **new users only**. Existing users with `onboarded=true` never see these screens. Onboarding is one-time — users edit subjects, timezone, and goals from Settings after onboarding. There is no "redo onboarding" feature.

## Tone

- **Screens 1-5**: Warm and empathetic. Like a friend who's been through exams.
- **Screen 11**: Shifts to confident tool ("You've got this"). Matches the in-app personality.

## Screen-by-Screen Flow (11 screens)

### Navigation

- **Top row**: Back chevron on the left + continuous progress bar filling the remaining width, all on one line. Screen 1 has no chevron (progress bar spans full width). Headline + subtitle sit below this row.
- Back navigation **preserves all state** in `OnboardingContext`. Tapping back returns to the previous screen with selections intact (editable). No data is cleared on back.
- Progress bar: no step numbers, no labels, no segments — just one bar that fills proportionally (screen 1 = 9.1%, screen 2 = 18.2%, etc.). Animated fill on screen transitions.
- **Skip button**: Every personal question screen (1-5) has a "Skip" text link below the Continue button. Skipping stores `null` / `[]` for that screen's data and advances to the next screen. Functional screens (6-8) do not have skip (except screen 7 subjects which has "Skip for now"). Paywall screen 10 has "Start free" instead of skip. Screens 9 and 11 have no skip.

### "Other" Option Pattern

Screens 2, 3, 4, and 5 include an "Other" pill at the end of the options list. When "Other" is tapped:
- The pill highlights (selected state)
- A text input field appears below the pills (`card2` bg, `BorderRadius.lg`, placeholder "Tell us more...")
- The input is focused automatically
- User can type a custom answer (max 200 chars)
- For single-select screens (3, 4): selecting "Other" deselects other pills and vice versa
- For multi-select screens (2, 5): "Other" can be selected alongside other pills
- Data stored as `other: <custom text>` in the field (e.g. `study_motivation = "other: I want to study abroad"`)

---

### Phase 1 — Get Personal (Screens 1-5)

Build emotional connection. Make the student feel understood. One question per screen.

### Screen 1 — "How are you feeling about your exams?"

- **Copy**: "How are you feeling about your exams?" as headline.
- **UI**: 5 large emoji buttons in a vertical list or horizontal row — Confident, Good, Okay, Worried, Stressed. Each is an outline pill with an emoji + label. Single select. Tapping selects and enables Continue button.
- **Data**: `exam_feeling` stored in `profiles` as lowercase string: `confident`, `good`, `okay`, `worried`, `stressed`. Feel-good only.
- **Skip**: Continue button always enabled (selection optional). If untouched, `exam_feeling = null`.
- **Back**: No back button (first screen).

### Screen 2 — "What's your biggest struggle?"

- **Copy**: "What's your biggest struggle?" as headline. Subheading: "Pick as many as you like."
- **UI**: Multi-select outline pills: "I procrastinate", "I forget what I studied", "I don't know where to start", "I can't stay focused", **"Other"**. Same chip style as app-wide pills. Selecting "Other" reveals a text input below.
- **Data**: `study_struggles` stored in `profiles` as `text[]`: `procrastinate`, `forget_material`, `dont_know_where_to_start`, `cant_stay_focused`, `other: <custom text>`.
- **Skip**: Continue always enabled. If untouched, `study_struggles = []`.
- **Back**: Returns to screen 1.

### Screen 3 — "Why do you want to do well?"

- **Copy**: "Why do you want to do well?" as headline.
- **UI**: Single-select outline pills: "Make my family proud", "Get into my dream uni", "Prove I can do it", "I just want to pass", **"Other"**. Tapping selects and enables Continue. Selecting "Other" reveals text input; selecting "Other" deselects other pills and vice versa.
- **Data**: `study_motivation` stored in `profiles` as lowercase snake_case: `family_proud`, `dream_uni`, `prove_myself`, `just_pass`, `other: <custom text>`. Feel-good only.
- **Skip**: Continue always enabled. If untouched, `study_motivation = null`.
- **Back**: Returns to screen 2.

### Screen 4 — "What does success look like for you?"

- **Copy**: "What does success look like for you?" as headline.
- **UI**: Single-select outline pills: "Get top grades", "Pass everything", "Improve my grades", "Just feel prepared", **"Other"**. Same chip style. Selecting "Other" reveals text input; selecting "Other" deselects other pills and vice versa.
- **Data**: `success_goal` stored in `profiles`: `top_grades`, `pass_everything`, `improve_grades`, `feel_prepared`, `other: <custom text>`. Feel-good only.
- **Skip**: Continue always enabled. If untouched, `success_goal = null`.
- **Back**: Returns to screen 3.

### Screen 5 — "How do you usually revise?"

- **Copy**: "How do you usually revise?" as headline.
- **UI**: Multi-select outline pills: "Re-read my notes", "Practice questions", "Flashcards", "Watch videos", "I don't really have a method", **"Other"**. Same chip style. Multi-select. Selecting "Other" reveals text input (can be selected alongside other pills).
- **Data**: `revision_methods` stored in `profiles` as `text[]`: `reread_notes`, `practice_questions`, `flashcards`, `watch_videos`, `no_method`, `other: <custom text>`. Feel-good only.
- **Skip**: Continue always enabled. If untouched, `revision_methods = []`.
- **Back**: Returns to screen 4.
- **Bridge**: This is the natural transition from personal to functional. "Now we know how you study — let's set up your subjects."

---

### Phase 2 — Functional Setup (Screens 6-8)

Configure the app. The student is emotionally invested — this feels like "making it real."

### Screen 6 — "What are you studying for?"

- **Copy**: "What are you studying for?" as headline. No subheading.
- **UI**: Accordion layout. Each board is a header row (`card` bg, chevron arrow). The active board (Cambridge) is expanded by default showing tier pills underneath (IGCSE, O Level, A Level). Future boards show collapsed with "Coming soon" label, dimmed (opacity 0.4). No descriptions — just names. Tapping a tier pill auto-advances to screen 7.
- **Data**: Maps to `board` + `tier` selection (existing `selectedTiers`).
- **Back**: Returns to screen 5.

### Screen 7 — Pick your subjects

- **Copy**: "Nice — let's set up your subjects."
- **UI**: Wrap chips layout with search bar. Chips use the same outline style as difficult-chapter chips elsewhere in the app (`borderWidth: 1, borderColor: colors.border, borderRadius: BorderRadius.full`). Unselected = outline + `secondaryText`. Selected = `accent` fill + `accentText`. Ordered by popularity (Sciences → Maths → Languages → Tech → Business → Humanities → Creative). No subject codes shown. Search bar filters chips in real-time. Counter shows "{N} subjects selected" with "Clear all" link (appears only when count > 0). Continue button shows count: "Continue (3)". "Skip for now" link at bottom.
- **Data**: Maps to subject + chapter creation (existing `selectedSubjects`).
- **Back**: Returns to screen 6. Subjects remain selected.

### Screen 8 — Timezone + Weekly Hours

- **Copy**: "Almost there — let's get the details right."
- **UI**: Two sections on one screen:
  - **Timezone**: Auto-detected timezone shown prominently. "Change" link opens the existing timezone picker.
  - **Weekly study goal**: Hours stepper with +/- buttons (existing weekly goal component). Default: 10 hours. Range: 1-40. Label: "How many hours a week can you study?"
- **Data**: `timezoneOffset` (existing) + `weekly_goal_hours` (existing).
- **Back**: Returns to screen 7.

---

### Phase 3 — Convert & Complete (Screens 9-11)

### Screen 9 — "Your study plan is ready"

- **Copy**: "Your study plan is ready." as headline. Personalized summary showing what the app has set up: "{N} subjects, {M} chapters, {H} hours/week goal". If 0 subjects: "Add subjects anytime from the home screen."
- **UI**: A summary card showing the student's setup. This is the "personalization output" screen — it mirrors what Noom and Flo show after their quiz (your custom plan). Builds the endowment effect — "this is MY plan, I don't want to lose it."
- **Data**: Read-only — no new data collected.
- **Back**: Returns to screen 8.

### Screen 10 — Recall+ Showcase (Soft Paywall)

- **Copy**: "Unlock the full experience."
- **UI**: Custom screen (not RevenueCat `presentPaywall`) for full design control. Feature list with icons:
  - AI-powered study insights (purple, Sparkle icon)
  - 40 flashcard generations/month (purple, Cards icon)
  - Premium themes (palette icon)
  - Priority support (star icon)
- Price: pulled from RevenueCat offering (`recall_plus_monthly`). If pricing unavailable, hide the price line and keep the CTA.
- Primary CTA: "Start Recall+" (accent bg). Taps trigger `purchasePackage` from `SubscriptionContext`.
- Secondary: "Start free" (equally visible, same size, card bg). Navigates to screen 11.
- **Loading state**: During purchase, both buttons disabled with spinner on primary. Skip re-enables if purchase fails/cancels.
- **Already subscribed**: If `SubscriptionContext` shows an active Recall+ subscription, skip this screen entirely and go to screen 11.
- **After purchase success**: Navigate to screen 11.
- **Back**: Returns to screen 9.
- **Important**: SOFT paywall. Skip button is prominent, not hidden or grayed out.

### Screen 11 — "You're ready."

- **Copy**: "You're ready. Let's crush it."
- **UI**: Rocket icon (existing). Tone shift — confident tool voice. Simple CTA: "Let's crush it!"
- **Data**: `completeOnboarding()` runs on mount. `setOnboarded(true)` on CTA tap.
- **No back button** on this screen.

---

## What Changes From Current Onboarding

| Current | New |
|---------|-----|
| step1: boards + subjects (one screen) | Screens 6-7: board accordion + subject chips (split, moved after personal questions) |
| step2: timezone | Screen 8: combined with weekly hours |
| step3: theme + weekly goal | Screen 8 (weekly goal). Theme picker stays in settings. `themeMode` removed from OnboardingContext. |
| step4: completion | Screens 9+11: personalized summary + completion |
| No personal questions | Screens 1-5: feelings, struggles, motivation, success, revision methods |
| No paywall | Screen 10: soft Recall+ paywall |

## New Data Fields

| Field | Table | Type | Default | Notes |
|-------|-------|------|---------|-------|
| `exam_feeling` | `profiles` | `text` | `NULL` | One of: confident, good, okay, worried, stressed. Nullable. Feel-good only. |
| `study_struggles` | `profiles` | `text[]` | `'{}'` | Array from preset values + optional "other: ..." entry. Feel-good only. |
| `study_motivation` | `profiles` | `text` | `NULL` | One of preset values or "other: ...". Nullable. Feel-good only. |
| `success_goal` | `profiles` | `text` | `NULL` | One of preset values or "other: ...". Nullable. Feel-good only. |
| `revision_methods` | `profiles` | `text[]` | `'{}'` | Array from preset values + optional "other: ..." entry. Feel-good only. |

No indexes needed — these fields are written once during onboarding and rarely queried.

## What's NOT Implemented (Feel-Good Only)

These fields are stored but have no backend logic driving app behavior:
- `exam_feeling`, `study_struggles`, `study_motivation`, `success_goal`, `revision_methods`

They exist purely to make the student feel heard during onboarding. Future iterations can wire them into AI insights or personalized copy.

## OnboardingContext Changes

New fields added to `OnboardingData` interface with defaults:

```typescript
interface OnboardingData {
  // ... existing fields ...
  examFeeling: string | null;      // default: null
  studyStruggles: string[];        // default: []
  studyMotivation: string | null;  // default: null
  successGoal: string | null;      // default: null
  revisionMethods: string[];       // default: []
}
```

Remove `themeMode` from OnboardingData (theme selection moved to settings, already exists there).

These are passed to `completeOnboarding()` which writes them to the `profiles` table.

## Migration

```sql
-- Add onboarding personal fields to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS exam_feeling text,
  ADD COLUMN IF NOT EXISTS study_struggles text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS study_motivation text,
  ADD COLUMN IF NOT EXISTS success_goal text,
  ADD COLUMN IF NOT EXISTS revision_methods text[] DEFAULT '{}';
```

All columns nullable (except arrays which default to empty). Existing users unaffected.

## File Changes

### Onboarding screens (sequential order)
1. `step1-feeling.tsx` — **new**: exam feelings emoji screen
2. `step2-struggles.tsx` — **new**: study struggles multi-select + Other
3. `step3-motivation.tsx` — **new**: why do you want to do well + Other
4. `step4-success.tsx` — **new**: what does success look like + Other
5. `step5-revision.tsx` — **new**: how do you usually revise + Other
6. `step6-boards.tsx` — **rewrite** from current step1-boards: board accordion only, auto-advance
7. `step7-subjects.tsx` — **rewrite**: subject wrap chips with search
8. `step8-setup.tsx` — **new**: timezone + weekly hours combined
9. `step9-summary.tsx` — **new**: personalized study plan summary
10. `step10-paywall.tsx` — **new**: Recall+ soft paywall
11. `step11-complete.tsx` — **rename** from current step4-complete

### Supporting files
- `app/(auth)/onboarding/_layout.tsx` — update for 11 screens, continuous progress bar, back chevron, update routes
- `src/components/onboarding/OnboardingContext.tsx` — add new fields, remove `themeMode`
- `src/components/onboarding/OnboardingProgressBar.tsx` — **new**: single continuous progress bar
- `src/components/onboarding/OnboardingScreenWrapper.tsx` — **new**: shared screen wrapper (chevron + progress bar + continue + skip)
- `src/components/onboarding/OnboardingChip.tsx` — **new**: reusable chip component
- `src/services/supabaseService.ts` — update `completeOnboarding()` to write new profile fields

### Deleted files
- `app/(auth)/onboarding/step1-boards.tsx` — replaced by step6-boards.tsx
- `app/(auth)/onboarding/step2-subjects.tsx` — replaced by step7-subjects.tsx
- `app/(auth)/onboarding/step3-timezone.tsx` — merged into step8-setup.tsx
- `app/(auth)/onboarding/step4-complete.tsx` — replaced by step11-complete.tsx
- `src/components/onboarding/StepProgressBar.tsx` — replaced by OnboardingProgressBar.tsx

### Settings screens to update (consistency)
- `app/(tabs)/settings/manage-subjects.tsx` — adopt accordion board layout + wrap chips subject picker from onboarding
- `app/(tabs)/settings/customization.tsx` — adopt hours stepper layout from onboarding screen 8

### Post-implementation
- Update `CLAUDE.md` onboarding section to reflect 11-screen flow
