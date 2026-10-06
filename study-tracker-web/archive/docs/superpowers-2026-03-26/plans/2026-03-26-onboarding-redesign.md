# Onboarding Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 4-screen onboarding with an 11-screen personal-first flow that builds emotional connection before functional setup, ending with a soft paywall.

**Architecture:** Personal question screens (1-5) are lightweight components using shared `OnboardingScreenWrapper` + `OnboardingChip`. Screens 2-5 include an "Other" chip that reveals a text input when selected. Functional screens (6-8) reuse existing board/subject/timezone logic with new UI. A shared `OnboardingProgressBar` and `OnboardingScreenWrapper` handle the top row (back chevron + progress bar) and bottom area (Continue + Skip). The `completeOnboarding()` service function is extended to write 5 new profile columns.

**Tech Stack:** React Native 0.81, Expo 54, TypeScript 5.9, Reanimated 4.1, Supabase, RevenueCat

**Spec:** `docs/superpowers/specs/2026-03-26-onboarding-redesign-design.md`

---

## Task 1: Database Migration

**Files:** Create: `supabase/migrations/20260326_onboarding_personal_fields.sql`

- [ ] Apply migration adding 5 columns to profiles: `exam_feeling text`, `study_struggles text[] DEFAULT '{}'`, `study_motivation text`, `success_goal text`, `revision_methods text[] DEFAULT '{}'`
- [ ] Verify columns exist
- [ ] Commit

---

## Task 2: Update OnboardingContext

**Files:** Modify: `src/components/onboarding/OnboardingContext.tsx`

- [ ] Add new fields to `OnboardingData`: `examFeeling: string | null`, `studyStruggles: string[]`, `studyMotivation: string | null`, `successGoal: string | null`, `revisionMethods: string[]`
- [ ] Add defaults: `examFeeling: null`, `studyStruggles: []`, `studyMotivation: null`, `successGoal: null`, `revisionMethods: []`
- [ ] Remove `themeMode` from interface and defaults
- [ ] Verify no remaining `themeMode` references: `grep -r "themeMode" src/ app/`
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 3: Update completeOnboarding()

**Files:** Modify: `src/services/supabaseService.ts`

- [ ] Add `OnboardingPersonalData` interface with 5 fields
- [ ] Add optional `personalData?: OnboardingPersonalData` param to `completeOnboarding()`
- [ ] Write personal fields to `profileUpdate` object when `personalData` is provided
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 4: Create Shared Components

**Files:**
- Create: `src/components/onboarding/OnboardingProgressBar.tsx`
- Create: `src/components/onboarding/OnboardingScreenWrapper.tsx`
- Create: `src/components/onboarding/OnboardingChip.tsx`

- [ ] Create `OnboardingProgressBar`: single continuous bar, props `progress: number` (0-1), animated fill with Reanimated `withTiming`, 3px height, `colors.track` bg, `colors.accent` fill
- [ ] Create `OnboardingScreenWrapper`: shared wrapper with props for `progress`, `headline`, `subtitle?`, `showBack?`, `onBack?`, `continueLabel?`, `continueDisabled?`, `continueLoading?`, `onContinue`, `showSkip?`, `skipLabel?`, `onSkip?`. Layout: top row = `[‹ chevron] [progress bar]`, then headline + subtitle, then `{children}` (flex 1, scrollable), then Continue button + optional Skip link
- [ ] Create `OnboardingChip`: reusable pill with props `label`, `selected`, `onPress`, `emoji?`, `testID?`. Style matches app-wide chips: `borderWidth: 1, borderColor: colors.border, borderRadius: BorderRadius.full`. Selected = `accent` fill + `accentText`. Scale animation on press (0.96)
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 5: Create Personal Screens 1-5

**Files:**
- Create: `app/(auth)/onboarding/step1-feeling.tsx`
- Create: `app/(auth)/onboarding/step2-struggles.tsx`
- Create: `app/(auth)/onboarding/step3-motivation.tsx`
- Create: `app/(auth)/onboarding/step4-success.tsx`
- Create: `app/(auth)/onboarding/step5-revision.tsx`

All screens use `OnboardingScreenWrapper` + `OnboardingChip`. Screens 2-5 include an "Other" chip — when selected, reveals a `TextInput` below pills (`card2` bg, `BorderRadius.lg`, placeholder "Tell us more...", max 200 chars, auto-focused). For single-select screens (3, 4): "Other" deselects preset pills. For multi-select screens (2, 5): "Other" can coexist with presets. "Other" data stored as `"other: <text>"`.

- [ ] Create step1-feeling.tsx — Screen 1/11. Headline: "How are you feeling about your exams?". 5 emoji pills (😌 Confident, 🙂 Good, 😐 Okay, 😟 Worried, 😰 Stressed). Single select. Progress: 1/11. No back. Skip stores null.
- [ ] Create step2-struggles.tsx — Screen 2/11. Headline: "What's your biggest struggle?". Subheading: "Pick as many as you like." Multi-select: "I procrastinate", "I forget what I studied", "I don't know where to start", "I can't stay focused", "Other". Progress: 2/11. Back → step1. Skip stores [].
- [ ] Create step3-motivation.tsx — Screen 3/11. Headline: "Why do you want to do well?". Single-select: "Make my family proud", "Get into my dream uni", "Prove I can do it", "I just want to pass", "Other". Progress: 3/11. Back → step2. Skip stores null.
- [ ] Create step4-success.tsx — Screen 4/11. Headline: "What does success look like for you?". Single-select: "Get top grades", "Pass everything", "Improve my grades", "Just feel prepared", "Other". Progress: 4/11. Back → step3. Skip stores null.
- [ ] Create step5-revision.tsx — Screen 5/11. Headline: "How do you usually revise?". Multi-select: "Re-read my notes", "Practice questions", "Flashcards", "Watch videos", "I don't really have a method", "Other". Progress: 5/11. Back → step4. Skip stores []. Bridge screen — last personal question before functional setup.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 6: Create Screen 6 — Board Accordion

**Files:** Create: `app/(auth)/onboarding/step6-boards.tsx`

- [ ] Accordion layout: board headers (`card` bg + chevron). Cambridge expanded by default with tier pills (IGCSE, O Level, A Level). Future boards dimmed with "Coming soon". Tapping tier auto-advances to step7. Progress: 6/11. Back → step5. No skip.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 7: Create Screen 7 — Subject Wrap Chips

**Files:** Create: `app/(auth)/onboarding/step7-subjects.tsx`

- [ ] Wrap chips with search bar. Ordered by popularity. No subject codes. Counter + "Clear all". Continue shows count. "Skip for now" link. Uses `OnboardingChip`. Progress: 7/11. Back → step6.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 8: Create Screen 8 — Timezone + Weekly Hours

**Files:** Create: `app/(auth)/onboarding/step8-setup.tsx`

- [ ] Two sections: timezone (auto-detect + "Change" link) and hours stepper (+/- buttons, default 10, range 1-40). Overline labels. Progress: 8/11. Back → step7. No skip.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 9: Create Screen 9 — Summary

**Files:** Create: `app/(auth)/onboarding/step9-summary.tsx`

- [ ] Headline: "Your study plan is ready." Summary pills: "{N} subjects", "{M} chapters", "{H} hrs/week". If 0 subjects: "Add subjects anytime from the home screen." Read-only. Progress: 9/11. Back → step8. No skip.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 10: Create Screen 10 — Paywall

**Files:** Create: `app/(auth)/onboarding/step10-paywall.tsx`

- [ ] Custom paywall with feature list (Sparkle, Cards, Palette, Star icons). Price from RevenueCat. Primary CTA "Start Recall+", secondary "Start free". Loading state during purchase. Skip if already subscribed. Subscription context safety: if offering undefined, show disabled button with spinner. Progress: 10/11. Back → step9.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 11: Create Screen 11 — Completion

**Files:** Create: `app/(auth)/onboarding/step11-complete.tsx`

- [ ] Adapted from existing step4-complete. Headline: "You're ready. Let's crush it." Rocket icon. Calls `completeOnboarding()` with personal data from OnboardingContext on mount. CTA calls `setOnboarded(true)` + `setPendingOAuthFlow(false)` + navigate to tabs. No back button. Progress: 11/11.
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 12: Update Layout + Delete Old Screens

**Files:**
- Modify: `app/(auth)/onboarding/_layout.tsx`
- Delete: `app/(auth)/onboarding/step1-boards.tsx`
- Delete: `app/(auth)/onboarding/step2-subjects.tsx`
- Delete: `app/(auth)/onboarding/step3-timezone.tsx`
- Delete: `app/(auth)/onboarding/step4-complete.tsx`
- Delete: `src/components/onboarding/StepProgressBar.tsx`

- [ ] Rewrite `_layout.tsx`: register 11 Stack.Screen entries (step1-feeling through step11-complete). Remove StepProgressBar import. Keep `gestureEnabled: false`, `animation: 'fade'`.
- [ ] Delete old screens and StepProgressBar
- [ ] Update route references in `app/(auth)/auth.tsx`: change `step1-boards` → `step1-feeling` in handleCreateAccount (~line 283) and handleGoogleConfirm (~line 346)
- [ ] Verify no stale references: `grep -r "step1-boards\|step2-subjects\|step3-timezone\|step4-complete\|StepProgressBar" app/ src/`
- [ ] Regenerate Expo Router types (start dev server briefly or run type generation)
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 13: Update Settings Screens

**Files:**
- Modify: `app/(tabs)/settings/manage-subjects.tsx`
- Modify: `app/(tabs)/settings/customization.tsx`

- [ ] Update manage-subjects: adopt accordion board layout + wrap chips subject picker, reuse `OnboardingChip`
- [ ] Update customization: adopt hours stepper layout with large number display + circle outline buttons
- [ ] Type-check: `npx tsc --noEmit`
- [ ] Commit

---

## Task 14: Update CLAUDE.md + Final Verification

**Files:** Modify: `CLAUDE.md`

- [ ] Update onboarding section for 11-screen flow with new file names and screen descriptions
- [ ] Full type-check: `npx tsc --noEmit`
- [ ] Manual smoke test: walk through all 11 screens, verify back nav, skip, search, paywall, completion
- [ ] Commit
