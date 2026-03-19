<!-- Updated: 2026-03-18 | Files scanned: 60 | Token estimate: ~1100 -->
# Frontend Architecture

## Context Providers (src/components/common/)

| Context | Hook | Provides |
|---------|------|----------|
| AuthContext | `useAuth()` | user, session, signIn, signOut, signUp |
| BootContext | `useBoot()` | bootReady, bootData, reboot |
| SubjectsContext | `useSubjects()` | subjects[], add/update/delete/reorder |
| ThemeContext | `useTheme()` | colors (ThemeColors), mode, toggle |
| AlertContext | `useAlert()` | dialog mode (1-2 btns, centered) + action sheet mode (3+ btns, icon rows). Destructive buttons: redDim bg + red text/icon. Generation counter for chained alerts. |
| FABContext | `useFAB()` | floating action button visibility/action |
| SubscriptionContext | `useSubscription()` | isPro, isAdFree, subscription status (RevenueCat disabled — `getRevenueCat()` returns null) |
| NetworkProvider | `useNetwork()` | isConnected, network type |
| OnboardingContext | `useOnboarding()` | tiers, subjects, timezone (wizard state) |

## Component Tree

```
(home)/index.tsx
├─ CalendarStrip          (horizontal date picker)
├─ InsightCard            (AI-generated cross-subject insight, rotated via AsyncStorage)
├─ RevisionCard           (today's spaced-repetition items with subject chips)
└─ WeeklyAnalyticsCard    (study hours, revisions, streak)

subject/[id].tsx          (tab view per subject)
├─ Header: Typography.h2 title, ms(44) back button, inline Plus button (add chapter/paper)
├─ ChapterList → ChapterItem (expandable cards with metadata + action buttons, confidence prop from parent, no X close/Logged row)
│  └─ FlashcardList → FlashcardItem (3D flip with Reanimated)
├─ PastPapersTab → PastPaperItem (score display by session/year)
│  └─ PastPaperNoteModal / PastPaperNotesListModal
├─ InsightsTab
│  ├─ Health Dashboard (readiness ring + mastery/score/discipline stats)
│  │  └─ Mastery stat tappable → Chapter Mastery dialog (per-chapter breakdown)
│  ├─ Weak Chapters (composite risk scoring: paper difficulty, flashcard accuracy, overdue revisions, revision adherence, confidence, topicals)
│  ├─ Problem Cards
│  ├─ Neglect Warning
│  └─ Three centered dialog modals (Modal + TouchableWithoutFeedback overlay + Pressable card, maxHeight 55%)
└─ Mutations notify homeDirty cache for cross-screen sync

(subjects)/index.tsx       (subjects grid)
└─ SubjectCard            (icon, name, progress, hours; long-press → action sheet Edit/Delete → ManageSubjectModal)

study-flashcards.tsx       (study mode: shuffle, grade, progress bar, 3D Y-flip)
```

## Style System

```
ThemeContext → colors: ThemeColors (dark theme)
    │
    ├─ createStyles(colors) → StyleSheet.create({...})    (every component)
    ├─ Typography.* (display|h1|h2|h3|bodyLead|body|bodySmall|caption|captionSmall|overline)
    ├─ FontFamily.* (regular|medium|semiBold|bold)
    ├─ Spacing.* (xs=4, sm=8, md=12, lg=16, xl=24, 2xl=32, 3xl=64)
    ├─ BorderRadius.* (sm|md|lg|xl|xxl|circle=9999)
    └─ sw()/sh()/ms()/rs() from responsive.ts (iPhone 14 base: 393x852)
```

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

- **Row chevrons**: `CaretRight size={16} color={colors.grayDark}` — all settings rows, list items, navigation rows
- **Back buttons**: `CaretLeft size={24}` — no ArrowLeft usage anywhere in the app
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
- **Tab transitions**: `animation: 'none'` — instant tab switches (no sceneStyleInterpolator)
- **Tab switching**: `StackActions.popToTop()` on target tab; same-tab press pops to root
- **BottomSheet**: `dismissable` prop, pan `.activeOffsetY(10).failOffsetY(-10)` — downward swipe dismisses, upward drags pass through to child ScrollView/FlatList
- **Timer**: "Recent Timers" tappable row opens BottomSheet with search functionality

## Component Patterns (Design System)
- **Disabled buttons**: `opacity: 0.4` ONLY — never change bg color
- **Destructive actions (buttons)**: `colors.red` bg + `colors.primaryText` + `BorderRadius.full`
- **Destructive actions (action sheet)**: `colors.redDim` bg + `colors.red` text/icon
- **Primary CTA**: `colors.accent` bg + `colors.accentText` + `BorderRadius.full`
- **AI buttons (full-width)**: `colors.purple` bg + `colors.primaryText` + `BorderRadius.full`
- **AI buttons (chip)**: `colors.purpleDim` bg + `colors.purple` border + `colors.purple` text
- **Checkboxes**: `colors.green` for completed, `colors.accent` for selected
- **Inputs**: `colors.card2` bg + `BorderRadius.lg` + left icon
- **Sheets**: `colors.card` bg + `BorderRadius.xxl` top corners
- **Drag handles**: `colors.border` + 40x4 + borderRadius 2
- **Score thresholds**: >=80% green, 50-79% orange, <50% red
- **Fire icons**: always `weight="fill"`
- **Placeholder text**: `placeholderTextColor={colors.secondaryText}` (standardized across all inputs)
- **Outline badge**: `borderWidth: 1, borderColor: colors.border` + `colors.secondaryText` text
