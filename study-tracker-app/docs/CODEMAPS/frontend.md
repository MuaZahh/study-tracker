<!-- Updated: 2026-03-13 | Files scanned: 60 | Token estimate: ~950 -->
# Frontend Architecture

## Context Providers (src/components/common/)

| Context | Hook | Provides |
|---------|------|----------|
| AuthContext | `useAuth()` | user, session, signIn, signOut, signUp |
| BootContext | `useBoot()` | bootReady, bootData, reboot |
| SubjectsContext | `useSubjects()` | subjects[], add/update/delete/reorder |
| ThemeContext | `useTheme()` | colors (ThemeColors), mode, toggle |
| AlertContext | `useAlert()` | dialog mode (1-2 btns, centered) + action sheet mode (3+ btns, icon rows). Generation counter for chained alerts. |
| FABContext | `useFAB()` | floating action button visibility/action |
| SubscriptionContext | `useSubscription()` | isPro, isAdFree, subscription status |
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
├─ ChapterList → ChapterItem (expandable cards with metadata + action buttons, no X close/Logged row)
│  └─ FlashcardList → FlashcardItem (3D flip with Reanimated)
├─ PastPapersTab → PastPaperItem (score display by session/year)
│  └─ PastPaperNoteModal / PastPaperNotesListModal
├─ InsightsTab
│  ├─ ScoreOverview
│  ├─ SmartRecommendations
│  └─ EmptyInsightsState
└─ Mutations notify homeDirty cache for cross-screen sync

(subjects)/index.tsx       (subjects grid)
└─ SubjectCard            (icon, name, progress, hours)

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
| ImportFlashcardsModal | CSV/TSV bulk import |
| AddPastPaperModal | Log past paper with score + difficult chapters |
| AddStudySessionModal | Record study session for a chapter |
| PastPaperNoteModal | Add/edit note on a past paper |
| PastPaperNotesListModal | View all notes for a paper |
| AddSubjectModal | Create new subject (no Shadows.glow on submit) |
| ManageSubjectModal | Edit/delete subject (no Shadows.glow on submit) |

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
