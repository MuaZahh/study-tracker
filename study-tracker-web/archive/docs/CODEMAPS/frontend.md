<!-- Updated: 2026-03-22 | Files scanned: 75 | Token estimate: ~1300 -->
# Frontend Architecture

## Context Providers (src/components/common/)

| Context | Hook | Provides |
|---------|------|----------|
| AuthContext | `useAuth()` | user, session, signIn, signOut, signUp |
| BootContext | `useBoot()` | bootReady, bootData, reboot |
| SubjectsContext | `useSubjects()` | subjects[], add/update/delete/reorder |
| ThemeContext | `useTheme()` | colors (ThemeColors), theme (ThemeMode), setTheme; DarkColors + LightColors; mode: 'light' \| 'dark' \| 'system' |
| AlertContext | `useAlert()` | dialog mode (1-2 btns, centered) + action sheet mode (3+ btns, icon rows). Destructive buttons: redDim bg + red text/icon. Generation counter for chained alerts. **No drag handle on any AlertContext modals. No dividers between dialog buttons. Optional `color` prop on alert buttons.** |
| FABContext | `useFAB()` | floating action button visibility/action |
| SubscriptionContext | `useSubscription()` | aiCredits, hasInsights, freeGenerationsUsed/Remaining, offering, isRevenueCatReady, purchasePackage, presentPaywall, purchaseCredits, purchaseInsights, restorePurchases, refreshCredits (RevenueCat ENABLED with test key) |
| NetworkProvider | `useNetwork()` | isConnected, network type |
| OnboardingContext | `useOnboarding()` | tiers, subjects, timezone (wizard state) |

## Component Tree

```
(home)/index.tsx
|- CalendarStrip          (horizontal date picker; rounded square cards)
|- WeeklyAnalyticsCard    (single card: revision ring + study time/goal + days active; h2 title OUTSIDE card)
|- RevisionCard           (max 3 shown; VIEW ALL opens bottom sheet; each card: icon circle + title + subject overline + checkbox + revision history timeline squares)
|- RecallPlusBanner       (upsell banner for Recall+ subscription)
|- AIInsightsCard         (purple card: top insight + generate/view-all actions)
|- InsightCard            (AI-generated cross-subject insight, rotated via AsyncStorage)
|- TodaysPlanCard         (daily study plan summary card)
+- InsightsDashboardCard  (insights dashboard entry point)

ai-insights.tsx            (AI insights dashboard)
|- Weekly study hours ring + daily bar chart
|- Insight rows with category icons (Exam, ChartLineUp, Target, Lightbulb, Trophy)
|- BottomSheet modals for insight detail with visual renderers (progress_bar, bar_chart, stat_row)
+- Generate button (3 credits, 1 free/week)

subject/[id].tsx          (tab view per subject: Chapters [ListChecks] | Study [GraduationCap] | Papers [ClipboardText] | Insights)
|- Header: Typography.h2 title, ms(44) back button, inline Plus button (add chapter/paper)
|- ChapterList -> ChapterItem (checkbox + name + confidence badge [outline style] + progress bar [color by score threshold]; confidence prop from parent)
|  +- FlashcardList -> FlashcardItem (3D flip with Reanimated; list header: chapter name centered, single `+` opens action sheet [Add / Import CSV / Generate with AI (purple)]; back button removed)
|- PastPapersTab -> PastPaperItem (Performance Overview: avg score + score label [EXCELLENT/SOLID/FAIR/REVIEW] + notes count + difficult chapter chips [outline style]; cards use Spacing.lg padding + BorderRadius.xl; no divider on action row; delete confirmation mentions what's deleted)
|  +- PastPaperNoteModal / PastPaperNotesListModal
|- StudyTab (study mode launcher: Flashcards, Learn, Match; by-chapter drill-down)
|  |- "All Flashcards" + "By Chapter" sections
|  |- Study mode buttons: Flashcards (swipe cards), Learn (multiple-choice quiz), Match (timed grid, **max 4 pairs, always 2 columns** -- reduced from 6)
|  +- Chapters collapse to 3 max, "Show all N chapters" opens bottom sheet
|- InsightsTab
|  |- Health Dashboard (readiness ring + mastery/score/discipline stats)
|  |  +- Mastery stat tappable -> Chapter Mastery dialog (per-chapter breakdown)
|  |- Weak Chapters (composite risk scoring)
|  |- Problem Cards
|  |- Neglect Warning
|  +- Three centered dialog modals (Modal + TouchableWithoutFeedback overlay)
+- Mutations notify homeDirty cache for cross-screen sync

(subjects)/index.tsx       (subjects list)
+- SubjectCard            (compact row: icon circle + name + time + progress ring [% + fraction inside] + chevron; long-press -> action sheet Edit/Delete -> ManageSubjectModal)

study-flashcards.tsx       (swipe study: shuffle, grade, progress bar, 3D Y-flip; pregame screen; auto timer session on complete)
|- SwipeableCard          (3D flip card with swipe gestures; only "Tap to flip" centered; cards moved down)
|- SortingCounters        (taller pill-shaped know/learning counters at screen edges)
|- StudyOptionsSheet      (shuffle toggle, optional cardOrientation, custom restartLabel, restart)
+- StudySummary           (donut chart, stats, encouragement, save grades)

study-learn.tsx            (multiple-choice quiz mode -- AI cards with distractors only; pregame screen; auto timer session)
|- LearnQuestion          (prompt + 4 options, correct/incorrect feedback banners)
+- StudySummary           (shared summary component)

study-match.tsx            (timed grid matching game; pregame screen with PB display; auto timer session)
|- MatchTile              (dynamic tile sizing based on content length; state-driven styling: selected/correct/wrong/matched; haptic feedback; max 4 pairs, always 2 columns)
+- Timer + personal best tracking via SecureStorage; PB shown on StudyTab per-chapter rows
```

## Study Mode Architecture

Three study modes accessed from `StudyTab` on subject detail:

| Mode | Route | Engine | Entry Requirement |
|------|-------|--------|-------------------|
| Flashcards | `study-flashcards` | SwipeableCard + SortingCounters | Any flashcards |
| Learn | `study-learn` | `learnEngine.ts` | AI-generated cards with distractors (`source === 'ai'` + 3 distractors) |
| Match | `study-match` | `matchEngine.ts` | 2+ flashcards (any source) |

- **learnEngine.ts**: `generateQuestions()` builds MCQ from AI-stored distractors; `buildRequeue()` re-shuffles wrong answers; `MAX_ATTEMPTS = 3`
- **matchEngine.ts**: `generateGrid()` creates front/back tile pairs (max 4 pairs, always 2 columns); `checkMatch()` validates; `getGridLayout()` returns cols/rows; personal best via SecureStorage; `WRONG_MATCH_PENALTY_MS = 2000`
- **shuffle.ts**: `fisherYatesShuffle()` -- immutable Fisher-Yates used by all study modes

## Style System

```
ThemeContext -> colors: ThemeColors (DarkColors or LightColors based on ThemeMode)
    |
    |- ThemeMode: 'light' | 'dark' | 'system' (resolved via useColorScheme)
    |- createStyles(colors) -> StyleSheet.create({...})    (every component)
    |- Typography.* (display|h1|h2|h3|bodyLead|body|bodySmall|caption|captionSmall|overline)
    |- FontFamily.* (regular|medium|semiBold|bold)
    |- Spacing.* (xs=4, sm=8, smd=12, md=16, mld=20, lg=24, xl=32, xxl=48)
    |- BorderRadius.* (sm|md|lg|xl|xxl|full=9999)
    |- Shadows (DarkShadows) / LightShadows (theme-aware)
    +- sw()/sh()/ms()/rs() from responsive.ts (iPhone 14 base: 393x852)
```

New tokens: `breakBlue`, `shadow`, `overlayDim`

## Typography Conventions

| Role | Typography | Color |
|------|-----------|-------|
| Input labels | bodySmall (14px) | colors.gray |
| Section headers | overline (11px uppercase) | colors.gray |
| Card titles | bodySmall + FontFamily.semiBold | colors.primaryText |
| Empty state title | h3 (18px) | colors.secondaryText |
| Empty state body | bodySmall (14px) | colors.secondaryText |
| Card metadata | caption (13px) | colors.secondaryText |
| Hints/helpers | captionSmall (12px) | colors.gray |
| Buttons | button (16px SemiBold) | colors.accentText |
| Row labels | body (15px) | colors.primaryText |
| Page titles | h1 (32px) top-level, h2 (24px) sub-screens | colors.primaryText |

## Modals (src/components/subject/ + home/)

All modals: handle bar on top, no Cancel/OK buttons, dismiss via overlay tap, bottom padding `insets.bottom + Spacing.xxl`.

| Modal | Purpose |
|-------|---------|
| AddChapterModal | Create/edit chapter |
| AddFlashcardModal | Create/edit single flashcard |
| AddPastPaperModal | Log past paper with score + difficult chapters |
| AddStudySessionModal | Record study session for a chapter |
| PastPaperNoteModal | Add/edit note on a past paper |
| PastPaperNotesListModal | View all notes for a paper |
| AddSubjectModal | Create new subject (no Shadows.glow on submit) |
| ManageSubjectModal | Edit/delete subject (no Shadows.glow on submit) |
| GenerateFlashcardsModal | AI flashcard generation from text/PDF |
| ImportFlashcardsModal | CSV/TSV bulk import |

### Centered Dialog Modals (InsightsTab)
Three dialogs use a centered pattern (NOT BottomSheet): `Modal` + `TouchableWithoutFeedback` overlay + `Pressable` card + `ScrollView` with `maxHeight: SCREEN_HEIGHT * 0.55`. Dialog rows use `colors.card2` background as mini-cards. Used for: Weak Chapters detail, Problem Cards detail, Chapter Mastery detail.

## Icon Conventions

- **Row chevrons**: `CaretRight size={16} color={colors.grayDark}` -- all settings rows, list items, navigation rows
- **Back buttons**: `CaretLeft size={24}` -- no ArrowLeft usage anywhere in the app
- **Sub-page headers**: `Typography.h2` title, `ms(44)` back button hit area, `Spacing.md` horizontal padding

## Loading States

- **Home screen loading gate**: shows spinner until `bootReady && !subjectsLoading && bootData` all truthy
- **manage-subjects**: loading state shows `StepProgressBar` placeholder for layout consistency

## Animation (Reanimated 4.1)

- `useSharedValue` + `useAnimatedStyle` everywhere
- 3D card flip: Y-axis rotation with `perspective`, `withSpring` for physics
- Progress bars: `withTiming` for smooth transitions
- Always `cancelAnimation()` on unmount to prevent stuck states
- Shadows: card and lifted effects via theme constants (Shadows.glow removed from modal submit buttons)
- **Tab transitions**: `animation: 'none'` -- instant tab switches (no sceneStyleInterpolator)
- **Tab switching**: `CommonActions.reset` targeted at each tab's nested stack key -- instant, no animation
- **Settings**: `slide_from_right` animation for sub-screens, `animation: 'none'` on index
- **BottomSheet**: `dismissable` prop, pan `.activeOffsetY(10).failOffsetY(-10)` -- downward swipe dismisses, upward drags pass through to child ScrollView/FlatList
- **Timer**: "Recent Timers" tappable row opens BottomSheet with search functionality

## Component Patterns (Design System)
- **Disabled buttons**: `opacity: 0.4` ONLY -- never change bg color
- **Destructive actions (buttons)**: `colors.red` bg + `colors.primaryText` + `BorderRadius.full`
- **Destructive actions (action sheet)**: `colors.redDim` bg + `colors.red` text/icon
- **Primary CTA**: `colors.accent` bg + `colors.accentText` + `BorderRadius.full`
- **AI buttons (full-width)**: `colors.purple` bg + `#FFFFFF` text (always white, NOT `colors.primaryText`) + `BorderRadius.full`
- **AI buttons (chip)**: `colors.purpleDim` bg + `colors.purple` border + `colors.purple` text
- **Checkboxes**: `colors.green` for completed, `colors.accent` for selected
- **Inputs**: `colors.card2` bg + `BorderRadius.lg` + left icon
- **Sheets**: `colors.card` bg + `BorderRadius.xxl` top corners
- **Drag handles**: `colors.border` + 40x4 + borderRadius 2
- **Score thresholds**: >=80% green, 50-79% orange, <50% red
- **Icon weights**: `fill` for active/primary, `regular` for secondary/inactive, `duotone` for empty states, `bold` for navigation arrows. Consistent across entire app.
- **Plus buttons**: `colors.card2` background + `borderWidth: 1, borderColor: colors.border` for visibility in both themes
- **Subject icon circle bg**: `accent + '30'` (30% opacity hex suffix, was `'1A'`) for better visibility
- **Delete dialogs**: no red filled button -- destructive shown as bold red text only (iOS style); messages name the entity being deleted
- **Fire icons**: always `weight="fill"`
- **Placeholder text**: `placeholderTextColor={colors.secondaryText}` (standardized across all inputs)
- **Outline badge**: `borderWidth: 1, borderColor: colors.border` + `colors.secondaryText` text
- **Settings gear icon**: uses `colors.accentText` + theme shadows
- **Google sign-in button**: `colors.card` background + border outline
