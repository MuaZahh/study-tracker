<!-- Updated: 2026-03-13 | Files scanned: 94 | Token estimate: ~900 -->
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
Root: ThemeProvider → NetworkProvider → AlertProvider → AuthProvider → SubscriptionProvider → SubjectsProvider
Auth: OnboardingProvider (wraps onboarding steps)
Tabs: BootProvider → FABProvider (wraps tab screens)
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
│  ├─ (timer)/            (stopwatch + countdown with session history)
│  └─ settings/           (index, account, edit-profile, change-password, manage-subjects, performance, help-feedback)
└─ +not-found.tsx
```

## Key Directories

| Path | Purpose | Key Files |
|------|---------|-----------|
| `src/services/` | Supabase queries (1058 LOC), ads, data transfer | supabaseService, adService, dataTransferService |
| `src/lib/` | Business logic, boot, cache, Supabase client | bootPreloader, crossSubjectInsights, dataCache, supabase (client + deep link), dates, flashcardCsvImport |
| `src/components/common/` | Shared contexts + UI | AuthContext, ThemeContext, SubjectsContext (compares icon_name/color_index/custom_color), BootContext, AlertContext (dialog + action sheet modes), FABContext, SubscriptionContext, NetworkProvider, TabBar |
| `src/components/subject/` | Subject detail components | Chapter*, Flashcard*, PastPaper*, InsightsTab, modals |
| `src/components/home/` | Home screen components | CalendarStrip, InsightCard, RevisionCard, WeeklyAnalyticsCard |
| `src/components/subjects/` | Subjects grid | SubjectCard |
| `src/components/onboarding/` | Onboarding flow | OnboardingContext, StepProgressBar |
| `src/constants/` | Theme, responsive, colors, icons | theme.ts, responsive.ts, subjectColors.ts, icons.ts |
| `src/types/` | TypeScript interfaces | database.ts (Subject, Chapter, PastPaper, Flashcard, etc.) |
| `src/data/onboarding/` | Static curriculum data | curriculums.ts (Board → Tier → Subject tree) |
