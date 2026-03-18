# Responsive Scaling Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the entire app scale properly across all phone sizes (iPhone SE 320px → iPhone 15 Pro Max 430px) by making the design system responsive at the source and fixing ~100+ hardcoded pixel values.

**Architecture:** The highest-leverage change is making `theme.ts` responsive — Typography font sizes use `ms()`, Spacing values use `ms()` with a low factor. This automatically scales every component that consumes the theme (all of them). Then fix remaining hardcoded values in individual files that bypass the theme.

**Tech Stack:** React Native, `responsive.ts` utilities (`sw()`, `sh()`, `ms()`), `theme.ts` design tokens

---

## File Structure

| File | Responsibility | Change Type |
|------|---------------|-------------|
| `src/constants/responsive.ts` | Responsive scaling utilities | Modify — add `rs()` responsive spacing helper |
| `src/constants/theme.ts` | Design system tokens | Modify — wrap Typography/Spacing/BorderRadius in responsive functions |
| `src/components/subject/ChapterItem.tsx` | Chapter card with expand | Modify — fix hardcoded sizes |
| `src/components/subject/FlashcardItem.tsx` | Flashcard card | Modify — fix ring size, font sizes |
| `src/components/subject/PastPaperItem.tsx` | Past paper card | Modify — fix font sizes (18, 28) |
| `src/components/subject/FlashcardList.tsx` | Flashcard list + buttons | Modify — fix button padding/gap |
| `src/components/subject/AddChapterModal.tsx` | Add chapter modal | Modify — fix handle bar, button padding |
| `src/components/subject/AddFlashcardModal.tsx` | Add flashcard modal | Modify — fix handle bar, input height |
| `src/components/subject/AddPastPaperModal.tsx` | Add past paper modal | Modify — fix handle bar, chips, checkbox |
| `src/components/subject/AddStudySessionModal.tsx` | Add session modal | Modify — fix handle bar, button padding |
| `src/components/subject/PastPaperNoteModal.tsx` | Past paper notes modal | Modify — fix handle bar, scroll height, input |
| `src/components/subjects/AddSubjectModal.tsx` | Add subject modal | Modify — fix icon cells, color picker, preview |
| `src/components/home/RevisionCard.tsx` | Today's revisions | Modify — fix progress bar, small margins |
| `src/components/home/InsightCard.tsx` | Insight card | Modify — fix small margins |
| `src/components/home/WeeklyAnalyticsCard.tsx` | Weekly stats card | Modify — fix small margins |
| `src/components/common/TabBar.tsx` | Tab bar | Modify — fix highlight radius |
| `app/(tabs)/(home)/subject/[id].tsx` | Subject detail screen | Modify — fix tab buttons, icon sizes |
| `app/(tabs)/(timer)/index.tsx` | Timer screen | Modify — fix pomo dots, chip padding, margins |
| `app/(tabs)/(home)/study-flashcards.tsx` | Flashcard study screen | Modify — fix pill badges, progress bar |
| `app/(tabs)/settings/performance.tsx` | Dev perf screen | Modify — fix button sizes, chip padding |
| `app/(tabs)/settings/manage-subjects.tsx` | Manage subjects screen | Modify — fix icon circle, badge, checkbox, button |

---

## Chunk 1: Make Theme Responsive at the Source

This is the highest-leverage task. By making `theme.ts` values responsive, every component that spreads `Typography.body` or uses `Spacing.md` automatically scales. No per-file changes needed for those values.

### Task 1: Add `rs()` helper to responsive.ts

**Files:**
- Modify: `src/constants/responsive.ts`

**Why:** We need a spacing-specific scale function. `sw()` scales linearly with width (too aggressive for spacing). `ms()` with factor 0.3 is ideal for spacing — it scales gently so 16px padding becomes ~15px on iPhone SE and ~17px on Pro Max, not 13px or 18px.

- [ ] **Step 1: Add the `rs()` function**

In `src/constants/responsive.ts`, add after the existing `ms()` function:

```typescript
/**
 * Responsive spacing — moderate scale with low factor (0.3).
 * Use for: spacing tokens, padding, margins, gaps.
 * Gentler than sw() to prevent layout from feeling too cramped/loose.
 */
export function rs(size: number): number {
  return Math.round(size + (widthScale - 1) * size * 0.3);
}
```

- [ ] **Step 2: Verify no type errors**

Run: `cd study-tracker-app && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/constants/responsive.ts
git commit -m "feat: add rs() responsive spacing utility"
```

---

### Task 2: Make Typography responsive

**Files:**
- Modify: `src/constants/theme.ts`

**Key decision:** Font sizes use `ms(size, 0.3)` — this means on iPhone SE (320px), a 15px body font becomes ~14px. On Pro Max (430px), it becomes ~16px. The 0.3 factor keeps fonts readable on small screens without ballooning on large ones.

- [ ] **Step 1: Add responsive import to theme.ts**

At the top of `src/constants/theme.ts`, add:

```typescript
import { ms, rs } from './responsive';
```

- [ ] **Step 2: Make Typography font sizes responsive**

Replace the entire `Typography` export with:

```typescript
export const Typography = {
  display: {
    fontSize: ms(48, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * ms(48, 0.3),
  },
  h1: {
    fontSize: ms(32, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * ms(32, 0.3),
  },
  h2: {
    fontSize: ms(24, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.01 * ms(24, 0.3),
  },
  h3: { fontSize: ms(18, 0.3), fontFamily: FontFamily.bold, letterSpacing: 0 },
  bodyLead: { fontSize: ms(16, 0.3), fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  body: { fontSize: ms(15, 0.3), fontFamily: FontFamily.medium, letterSpacing: 0 },
  bodySmall: { fontSize: ms(14, 0.3), fontFamily: FontFamily.regular, letterSpacing: 0 },
  caption: { fontSize: ms(13, 0.3), fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  captionSmall: {
    fontSize: ms(12, 0.3),
    fontFamily: FontFamily.medium,
    letterSpacing: 0.01 * ms(12, 0.3),
  },
  overline: {
    fontSize: ms(11, 0.3),
    fontFamily: FontFamily.bold,
    textTransform: "uppercase" as const,
    letterSpacing: 0.05 * ms(11, 0.3),
  },
  bodyBold: { fontSize: ms(15, 0.3), fontFamily: FontFamily.semiBold },
  bodySmallBold: { fontSize: ms(13, 0.3), fontFamily: FontFamily.semiBold },
  button: { fontSize: ms(16, 0.3), fontFamily: FontFamily.semiBold },
  tabLabel: { fontSize: ms(12, 0.3), fontFamily: FontFamily.medium },
};
```

**IMPORTANT:** Remove the `as const` assertion from Typography. The values are now computed (not literals), so `as const` will cause type narrowing issues.

- [ ] **Step 3: Make Spacing responsive**

Replace the entire `Spacing` export with:

```typescript
export const Spacing = {
  xs: rs(4),
  sm: rs(8),
  smd: rs(12),
  md: rs(16),
  mld: rs(20),
  lg: rs(24),
  xl: rs(32),
  "2xl": rs(40),
  xxl: rs(48),
  "3xl": rs(64),
};
```

**IMPORTANT:** Remove the `as const` assertion.

- [ ] **Step 4: Make BorderRadius responsive**

Replace the entire `BorderRadius` export with:

```typescript
export const BorderRadius = {
  sm: ms(8, 0.2),
  md: ms(12, 0.2),
  lg: ms(16, 0.2),
  xl: ms(20, 0.2),
  xxl: ms(24, 0.2),
  full: 9999,
};
```

**IMPORTANT:** Remove the `as const` assertion. Keep `full: 9999` unscaled (it's a "fully rounded" sentinel).

- [ ] **Step 5: Fix type errors from removing `as const`**

The `as const` removal changes types from literal (`4`) to `number`. Check if any code depends on literal types. Run:

```bash
cd study-tracker-app && npx tsc --noEmit 2>&1 | head -60
```

If there are type errors from `Typography`, `Spacing`, or `BorderRadius` being used where literal types are expected, fix by widening the consuming type (e.g., change `typeof Spacing` usage to accept `Record<string, number>`).

- [ ] **Step 6: Commit**

```bash
git add src/constants/theme.ts
git commit -m "feat: make Typography, Spacing, BorderRadius responsive"
```

---

## Chunk 2: Fix Modal Handle Bars (7 files, identical pattern)

Every modal has the same hardcoded handle bar: `width: 40, height: 4, borderRadius: 2`. These should use responsive utilities.

### Task 3: Fix all modal handle bars

**Files:**
- Modify: `src/components/subject/ChapterItem.tsx` (lines ~246-248)
- Modify: `src/components/subject/AddChapterModal.tsx` (lines ~104-109)
- Modify: `src/components/subject/AddFlashcardModal.tsx` (lines ~133-140)
- Modify: `src/components/subject/AddPastPaperModal.tsx` (lines ~267-273)
- Modify: `src/components/subject/AddStudySessionModal.tsx` (lines ~134-140)
- Modify: `src/components/subject/PastPaperNoteModal.tsx` (lines ~218-226)
- Modify: `src/components/subjects/AddSubjectModal.tsx` (if it has a handle bar)

**Pattern:** In each file's `createStyles`, find the handle bar style and replace hardcoded values:

```typescript
// BEFORE (in each file)
handle: {
  width: 40,
  height: 4,
  borderRadius: 2,
  ...
}

// AFTER
handle: {
  width: sw(40),
  height: sh(4),
  borderRadius: ms(2, 0.2),
  ...
}
```

- [ ] **Step 1: For each file, add responsive imports if missing**

Each file needs: `import { sw, sh, ms } from '@/src/constants/responsive';`

Check each file — some already import these, some don't.

- [ ] **Step 2: Update the handle bar style in all 6-7 files**

Apply the pattern above to each file's `handle` (or `handleBar`) style.

- [ ] **Step 3: Verify no type errors**

Run: `cd study-tracker-app && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/subject/*.tsx src/components/subjects/AddSubjectModal.tsx
git commit -m "fix: make modal handle bars responsive"
```

---

## Chunk 3: Fix Modal Button Padding (5 files, identical pattern)

Multiple modals use `paddingVertical: 14` for buttons. Now that Spacing is responsive, use `Spacing.smd` (12→rs(12)) or use `sh(14)`.

### Task 4: Fix modal button padding

**Files:**
- Modify: `src/components/subject/ChapterItem.tsx` (lines ~304-305)
- Modify: `src/components/subject/AddChapterModal.tsx` (lines ~132)
- Modify: `src/components/subject/AddFlashcardModal.tsx` (lines ~175)
- Modify: `src/components/subject/AddStudySessionModal.tsx` (lines ~172)

**Pattern:**
```typescript
// BEFORE
paddingVertical: 14,

// AFTER
paddingVertical: sh(14),
```

- [ ] **Step 1: Update button padding in all files**
- [ ] **Step 2: Verify no type errors**

Run: `cd study-tracker-app && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/subject/*.tsx
git commit -m "fix: make modal button padding responsive"
```

---

## Chunk 4: Fix Hardcoded Font Sizes in Components

Several components use inline `fontSize` values instead of Typography scale. These bypass the now-responsive theme.

### Task 5: Fix PastPaperItem font sizes

**Files:**
- Modify: `src/components/subject/PastPaperItem.tsx`

The PastPaperItem has the biggest hardcoded fonts — `fontSize: 18` for title and `fontSize: 28` for score.

```typescript
// BEFORE (line ~139)
title: {
  fontSize: 18,
  fontFamily: FontFamily.bold,
  color: colors.primaryText,
},
score: {
  fontSize: 28,
  fontFamily: FontFamily.extraBold,
  letterSpacing: -1,
},

// AFTER
title: {
  fontSize: ms(18, 0.3),
  fontFamily: FontFamily.bold,
  color: colors.primaryText,
},
score: {
  fontSize: ms(28, 0.3),
  fontFamily: FontFamily.extraBold,
  letterSpacing: -1,
},
```

- [ ] **Step 1: Add responsive import to PastPaperItem.tsx**

```typescript
import { ms } from '@/src/constants/responsive';
```

- [ ] **Step 2: Replace hardcoded font sizes with ms()**

Update `title.fontSize` (18→ms(18, 0.3)) and `score.fontSize` (28→ms(28, 0.3)).

- [ ] **Step 3: Commit**

```bash
git add src/components/subject/PastPaperItem.tsx
git commit -m "fix: make PastPaperItem font sizes responsive"
```

### Task 6: Fix FlashcardItem hardcoded sizes

**Files:**
- Modify: `src/components/subject/FlashcardItem.tsx`

FlashcardItem has `RING_SIZE = 36` (hardcoded), `fontSize: 11`, `fontSize: 15`, and `marginBottom: 10`.

- [ ] **Step 1: Add responsive imports if missing**
- [ ] **Step 2: Fix RING_SIZE constant**

```typescript
// BEFORE
const RING_SIZE = 36;

// AFTER
const RING_SIZE = ms(36, 0.3);
```

- [ ] **Step 3: Fix inline font sizes and margins**

Find all hardcoded `fontSize` and `marginBottom` values and wrap with `ms()` or `sh()`.

- [ ] **Step 4: Commit**

```bash
git add src/components/subject/FlashcardItem.tsx
git commit -m "fix: make FlashcardItem sizes responsive"
```

---

## Chunk 5: Fix Checkbox and Icon Sizes

### Task 7: Fix AddPastPaperModal checkbox and chips

**Files:**
- Modify: `src/components/subject/AddPastPaperModal.tsx`

```typescript
// Checkbox: width: 20, height: 20, borderRadius: 6
// AFTER: width: ms(20, 0.3), height: ms(20, 0.3), borderRadius: ms(6, 0.2)

// Chip padding: paddingHorizontal: 14, paddingVertical: 8
// AFTER: paddingHorizontal: sw(14), paddingVertical: sh(8)

// Chapter row: paddingVertical: 10, gap: 12
// AFTER: paddingVertical: sh(10), gap: sw(12)

// Session row gap: gap: 8
// AFTER: gap: sw(8)
```

- [ ] **Step 1: Add responsive imports if missing**
- [ ] **Step 2: Fix all hardcoded values listed above**
- [ ] **Step 3: Commit**

```bash
git add src/components/subject/AddPastPaperModal.tsx
git commit -m "fix: make AddPastPaperModal sizing responsive"
```

### Task 8: Fix AddSubjectModal (most hardcoded values)

**Files:**
- Modify: `src/components/subjects/AddSubjectModal.tsx`

This file has ~15 hardcoded values across icon cells, color picker, preview circle, and hue bar. Fix all:

```typescript
// Icon cell: width: 40, height: 40, borderRadius: 10
// AFTER: width: ms(40, 0.3), height: ms(40, 0.3), borderRadius: ms(10, 0.2)

// Preview circle: width: 72, height: 72, borderRadius: 36
// AFTER: width: ms(72, 0.3), height: ms(72, 0.3), borderRadius: ms(36, 0.2)

// Color swatch: width: 34, height: 34, borderRadius: 17
// AFTER: width: ms(34, 0.3), height: ms(34, 0.3), borderRadius: ms(17, 0.2)

// Hue bar: height: 24, borderRadius: 12
// AFTER: height: sh(24), borderRadius: ms(12, 0.2)

// Hue thumb: width: 28, height: 28, borderRadius: 14
// AFTER: width: ms(28, 0.3), height: ms(28, 0.3), borderRadius: ms(14, 0.2)

// Hex preview: width: 32, height: 32, borderRadius: 16
// AFTER: width: ms(32, 0.3), height: ms(32, 0.3), borderRadius: ms(16, 0.2)

// Color scroll maxHeight: 44
// AFTER: maxHeight: sh(44)
```

- [ ] **Step 1: Add responsive imports if missing**
- [ ] **Step 2: Fix all hardcoded values listed above**
- [ ] **Step 3: Verify no type errors**

Run: `cd study-tracker-app && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/subjects/AddSubjectModal.tsx
git commit -m "fix: make AddSubjectModal sizing responsive"
```

---

## Chunk 6: Fix Screen-Level Hardcoded Values

### Task 9: Fix subject detail screen

**Files:**
- Modify: `app/(tabs)/(home)/subject/[id].tsx`

```typescript
// Tab buttons: width: 40, height: 40 → ms(40, 0.3), ms(40, 0.3)
// Icon: width: 32, height: 32 → ms(32, 0.3), ms(32, 0.3)
// Padding: paddingVertical: 3 → sh(3)
// Padding: paddingVertical: 10 → sh(10)
// Margin: marginBottom: 2 → sh(2)
```

- [ ] **Step 1: Add responsive imports if missing**
- [ ] **Step 2: Fix all hardcoded values**
- [ ] **Step 3: Commit**

```bash
git add "app/(tabs)/(home)/subject/[id].tsx"
git commit -m "fix: make subject detail screen responsive"
```

### Task 10: Fix timer screen

**Files:**
- Modify: `app/(tabs)/(timer)/index.tsx`

```typescript
// Pomo dots: width: 8, height: 8, borderRadius: 4, gap: 8
// AFTER: width: ms(8, 0.3), height: ms(8, 0.3), borderRadius: ms(4, 0.2), gap: sw(8)

// Chip: paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, gap: 6
// AFTER: paddingVertical: sh(6), paddingHorizontal: sw(12), borderRadius: ms(20, 0.2), gap: sw(6)

// Margins: marginBottom: 18 → sh(18), marginTop: 1 → sh(1), marginTop: 4 → sh(4), marginTop: 16 → sh(16), marginTop: 8 → sh(8)
```

- [ ] **Step 1: Fix all hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add "app/(tabs)/(timer)/index.tsx"
git commit -m "fix: make timer screen responsive"
```

### Task 11: Fix flashcard study screen

**Files:**
- Modify: `app/(tabs)/(home)/study-flashcards.tsx`

```typescript
// Pill badges: paddingVertical: 2, gap: 4
// AFTER: paddingVertical: sh(2), gap: sw(4)

// Progress bar: height: 4, borderRadius: 2
// AFTER: height: sh(4), borderRadius: ms(2, 0.2)

// Line height: lineHeight: 24 → ms(24, 0.3)
// Tap hint: height: 20 → sh(20)
// Stat gap: gap: 4 → sw(4)
```

- [ ] **Step 1: Fix all hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add "app/(tabs)/(home)/study-flashcards.tsx"
git commit -m "fix: make flashcard study screen responsive"
```

### Task 12: Fix performance screen (dev only)

**Files:**
- Modify: `app/(tabs)/settings/performance.tsx`

```typescript
// Back button: width: 40, height: 40 → ms(40, 0.3)
// Header button: width: 40, height: 40 → ms(40, 0.3)
// Chip: paddingHorizontal: 12, paddingVertical: 6, gap: 6 → sw(12), sh(6), sw(6)
// Entry margins: marginBottom: 6, marginBottom: 2, marginTop: 2 → sh(6), sh(2), sh(2)
// Gap: gap: 4 → sw(4)
```

- [ ] **Step 1: Fix all hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add app/(tabs)/settings/performance.tsx
git commit -m "fix: make performance screen responsive"
```

### Task 13: Fix manage subjects screen

**Files:**
- Modify: `app/(tabs)/settings/manage-subjects.tsx`

```typescript
// Empty icon circle: width: 72, height: 72, borderRadius: 36 → ms(72, 0.3), ms(72, 0.3), ms(36)
// Badge: paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 → sw(8), sh(2), keep 999
// Subject row: paddingVertical: 14 → sh(14)
// Checkmark: width: 20, height: 20, borderRadius: 10 → ms(20, 0.3), ms(20, 0.3), ms(10)
// Button: height: 56 → sh(56)
// Misc: marginBottom: 4 → sh(4), gap: 6 → sw(6), marginTop: 2 → sh(2), lineHeight: 22 → ms(22, 0.3)
```

- [ ] **Step 1: Fix all hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add app/(tabs)/settings/manage-subjects.tsx
git commit -m "fix: make manage subjects screen responsive"
```

---

## Chunk 7: Fix Remaining Components

### Task 14: Fix FlashcardList button sizing

**Files:**
- Modify: `src/components/subject/FlashcardList.tsx`

```typescript
// Button gap: gap: 8 → sw(8)
// Button padding: paddingHorizontal: 14, paddingVertical: 6 → sw(14), sh(6)
```

- [ ] **Step 1: Fix hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add src/components/subject/FlashcardList.tsx
git commit -m "fix: make FlashcardList button sizing responsive"
```

### Task 15: Fix PastPaperNoteModal sizes

**Files:**
- Modify: `src/components/subject/PastPaperNoteModal.tsx`

```typescript
// Scroll maxHeight: 400 → sh(400)
// Title input: fontSize: 22 → ms(22, 0.3)
// Body input: minHeight: 160 → sh(160)
```

- [ ] **Step 1: Fix hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add src/components/subject/PastPaperNoteModal.tsx
git commit -m "fix: make PastPaperNoteModal sizes responsive"
```

### Task 16: Fix ChapterItem expanded content sizes

**Files:**
- Modify: `src/components/subject/ChapterItem.tsx`

```typescript
// Checkbox: width: 22, height: 22 → ms(22, 0.3), ms(22, 0.3)
// Close button: width: 32, height: 32 → ms(32, 0.3), ms(32, 0.3)
// Font: fontSize: 15 → use Typography.body (already responsive after Task 2)
// Padding: paddingVertical: 16 → sh(16)
```

- [ ] **Step 1: Fix hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add src/components/subject/ChapterItem.tsx
git commit -m "fix: make ChapterItem sizes responsive"
```

### Task 17: Fix RevisionCard progress bar

**Files:**
- Modify: `src/components/home/RevisionCard.tsx`

```typescript
// Progress bar: height: 5, borderRadius: 2.5 → sh(5), ms(2.5, 0.2)
// Margin: marginTop: 2 → sh(2)
// Checkbox borderWidth: 1.5 → keep as-is (border widths should not scale)
```

- [ ] **Step 1: Fix hardcoded values**
- [ ] **Step 2: Commit**

```bash
git add src/components/home/RevisionCard.tsx
git commit -m "fix: make RevisionCard progress bar responsive"
```

### Task 18: Fix TabBar highlight radius

**Files:**
- Modify: `src/components/common/TabBar.tsx`

```typescript
// Highlight borderRadius: 24 → ms(24, 0.2)
```

- [ ] **Step 1: Fix the hardcoded borderRadius**
- [ ] **Step 2: Commit**

```bash
git add src/components/common/TabBar.tsx
git commit -m "fix: make TabBar highlight radius responsive"
```

---

## Chunk 8: Fix Small Margins Across All Components

### Task 19: Sweep all remaining hardcoded small margins

Many components have `marginTop: 2`, `marginTop: 4`, `marginBottom: 4`, `gap: 4` etc. These are low-impact individually but add up.

**Files to check (search for pattern `:\s+[2-6],?\s*$` in createStyles):**
- `src/components/home/InsightCard.tsx` — `marginTop: 4`
- `src/components/home/WeeklyAnalyticsCard.tsx` — `marginTop: 3`, `marginTop: 4`
- `src/components/subject/InsightsTab.tsx` — check for hardcoded values
- `src/components/subjects/SubjectCard.tsx` — `marginTop: 2`

**Pattern:** Replace `marginTop: N` with `sh(N)` and `gap: N` with `sw(N)`.

- [ ] **Step 1: Search all component files for remaining hardcoded small values**

Use grep: `:\s+[1-9]\b` in `createStyles` blocks.

- [ ] **Step 2: Fix remaining values in each file**
- [ ] **Step 3: Run full type check**

```bash
cd study-tracker-app && npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "fix: make remaining small margins responsive across all components"
```

---

## Chunk 9: Final Verification

### Task 20: Full type check and visual review

- [ ] **Step 1: Run type check**

```bash
cd study-tracker-app && npx tsc --noEmit
```

Expected: 0 errors

- [ ] **Step 2: Grep for remaining hardcoded pixel values**

Search for any remaining hardcoded values in createStyles blocks:

```bash
# Find remaining hardcoded numbers in style objects (excluding 0, 1, 0.x, 9999)
grep -rn 'width:\s*[2-9][0-9]\|height:\s*[2-9][0-9]\|fontSize:\s*[1-9][0-9]' src/components/ app/ --include='*.tsx' | grep -v 'ms\|sw\|sh\|rs\|node_modules'
```

- [ ] **Step 3: Fix any remaining issues found in Step 2**

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: responsive scaling complete — all sizes scale across device widths"
```

---

## What NOT to Make Responsive

These values should stay hardcoded:
- `borderWidth: 1` or `1.5` — making borders responsive makes them invisible on small screens
- `opacity` values — not dimensions
- `flex: 1` — not a pixel value
- `StyleSheet.hairlineWidth` — already device-adaptive
- `borderRadius: 9999` (full) — sentinel value for fully rounded
- `elevation` values — Android shadow system, integer-only
- `shadowOpacity`, `shadowOffset` — visual effects, not layout dimensions

## Impact Summary

| Device | Width | Typography Scale | Spacing Scale |
|--------|-------|-----------------|---------------|
| iPhone SE | 320px | ~94% (15→14px body) | ~94% (16→15px md) |
| iPhone 14 (base) | 393px | 100% (15px body) | 100% (16px md) |
| iPhone 15 Pro Max | 430px | ~103% (15→15.5→16px body) | ~103% (16→16.5→17px md) |

This means the design looks intentionally designed for each device class, not just stretched or shrunk.
