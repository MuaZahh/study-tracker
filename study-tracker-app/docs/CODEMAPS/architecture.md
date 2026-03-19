<!-- Updated: 2026-03-18 | Files scanned: 94 | Token estimate: ~950 -->
# Architecture

## System Diagram

```
Supabase (Postgres + Auth + RLS)
        │
        ▼
supabaseService.ts ─── all queries (CRUD, bulk-fetch, auth)
        │
        ▼
bootPreloader.ts ─── parallel bulk-fetch at boot → dataCache.ts
        │
        ▼
BootContext.tsx ─── { bootReady, bootData, reboot }
        │
        ▼
Expo Router (app/) ─── screens consume via useBoot(), useSubjects(), useAuth()
```

## Provider Stack (app/_layout.tsx → tabs/_layout.tsx)

```
Root: ThemeProvider → NetworkProvider → AlertProvider → AuthProvider
Auth: OnboardingProvider (wraps onboarding steps)
Tabs: SubjectsProvider → BootProvider → SubscriptionProvider → FABProvider (wraps tab screens)
```

## Data Flow

1. **Boot**: Auth session → `preloadAllSubjectData()` → 4 parallel Supabase fetches → `dataCache.ts` (stale-while-revalidate)
2. **Loading gate**: Home screen blocks render until `bootReady && !subjectsLoading && bootData` all truthy — prevents empty state flash
3. **Mutations**: Screen calls `supabaseService.*` → optimistic `cacheUpdate()` → cache listeners notify dependent screens
4. **homeDirty pattern**: Subject detail sets `cacheSet('homeDirty', true)` after mutations → home listens via `onCacheUpdate` → rebuilds stats from cache synchronously before user navigates back
5. **reboot on subject changes**: `handleAddSubject`/`handleDeleteSubject` on home + subjects screens call `reboot()` to refresh all boot data
6. **Insights**: `crossSubjectInsights.ts` pure functions → 12 generators → priority-ranked → rotation via AsyncStorage

## Route Groups (Expo Router)

```
app/
├─ _layout.tsx            (root: providers + auth gate + deep link handler)
├─ (auth)/                (unauthenticated)
│  ├─ auth-choice.tsx     (landing)
│  ├─ sign-in / sign-up / forgot-password / reset-password
│  └─ onboarding/         (step1-boards → step2-subjects → step3-timezone → step4-complete)
├─ (tabs)/
│  ├─ _layout.tsx         (tab bar: Home, Subjects, Timer, Settings)
│  ├─ (home)/             (home feed, subject/[id].tsx, study-flashcards.tsx)
│  ├─ (subjects)/         (subjects grid, study-flashcards.tsx)
│  ├─ (timer)/            (stopwatch + countdown; "Recent Timers" row opens BottomSheet with search)
│  └─ settings/           (index, account, edit-profile, change-password, manage-subjects, credits, help-feedback) — scroll disabled, SafeAreaView edges={['top']}
└─ +not-found.tsx
```

## Tab Navigation
- **Animation**: `animation: 'none'` — instant tab switches (no sceneStyleInterpolator due to react-navigation #12755 blank screen bug)
- **Tab switching**: `StackActions.popToTop()` on target tab before navigating
- **Same-tab press**: pops to root via `popToTop()`
- **No homeNavigation.ts**: deleted — all navigation logic is in TabBar component

## Key Directories

| Path | Purpose | Key Files |
|------|---------|-----------|
| `src/services/` | Supabase queries, AI, data transfer | supabaseService, aiService, dataTransferService, studyPlanService |
| `src/lib/` | Business logic, boot, cache, Supabase client | bootPreloader, crossSubjectInsights, dataCache, supabase (client + deep link), dates, flashcardCsvImport |
| `src/components/common/` | Shared contexts + UI | AuthContext, ThemeContext, SubjectsContext (compares icon_name/color_index/custom_color), BootContext, AlertContext (dialog + action sheet; destructive uses redDim bg), FABContext, SubscriptionContext (RevenueCat disabled), NetworkProvider, TabBar, BottomSheet (pan activeOffsetY(10).failOffsetY(-10) — downward swipe only) |
| `src/components/subject/` | Subject detail components | Chapter*, Flashcard*, PastPaper*, InsightsTab, modals |
| `src/components/home/` | Home screen components | CalendarStrip, InsightCard, RevisionCard, WeeklyAnalyticsCard |
| `src/components/subjects/` | Subjects grid | SubjectCard |
| `src/components/onboarding/` | Onboarding flow | OnboardingContext, StepProgressBar |
| `src/constants/` | Theme, responsive, colors, icons | theme.ts, responsive.ts, subjectColors.ts, icons.ts |
| `src/types/` | TypeScript interfaces | database.ts (Subject, Chapter, PastPaper, Flashcard, etc.) |
| `src/data/onboarding/` | Static curriculum data | curriculums.ts (Board → Tier → Subject tree) |
