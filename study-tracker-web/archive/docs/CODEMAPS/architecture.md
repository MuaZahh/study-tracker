<!-- Updated: 2026-03-22 | Files scanned: 110 | Token estimate: ~1100 -->
# Architecture

## System Diagram

```
Supabase (Postgres + Auth + RLS)
        |
        v
supabaseService.ts --- all queries (CRUD, bulk-fetch, auth)
        |
        v
bootPreloader.ts --- parallel bulk-fetch at boot -> dataCache.ts
        |
        v
BootContext.tsx --- { bootReady, bootData, reboot }
        |
        v
Expo Router (app/) --- screens consume via useBoot(), useSubjects(), useAuth()
```

## Provider Stack (app/_layout.tsx -> tabs/_layout.tsx)

```
Root: SafeAreaProvider(initialMetrics) -> ThemeProvider -> NetworkProvider -> AlertProvider -> AuthProvider
Auth: OnboardingProvider (wraps onboarding steps)
Tabs: SubjectsProvider -> BootProvider -> SubscriptionProvider -> FABProvider (wraps tab screens)
```

## Data Flow

1. **Boot**: Auth session -> `preloadAllSubjectData()` -> **2 Supabase queries**: `fetchSubjects` + `get_boot_data()` RPC (returns chapters, sessions, timers, flashcard counts, profile data in one round-trip) -> `dataCache.ts` (stale-while-revalidate). **Past papers deferred** to subject detail mount. **AsyncStorage subject cache removed.**
2. **Loading gate**: Home screen blocks render until `bootReady && !subjectsLoading && bootData` all truthy -- prevents empty state flash
3. **Mutations**: Screen calls `supabaseService.*` -> optimistic `cacheUpdate()` -> cache listeners notify dependent screens
4. **homeDirty pattern**: Subject detail sets `cacheSet('homeDirty', true)` after mutations -> home listens via `onCacheUpdate` -> rebuilds stats from cache synchronously before user navigates back
5. **reboot on subject changes**: `handleAddSubject`/`handleDeleteSubject` on home + subjects screens call `reboot()` to refresh all boot data
6. **Insights**: `crossSubjectInsights.ts` pure functions -> 12 generators -> priority-ranked -> rotation via AsyncStorage
7. **AI Insights**: `insightDataAggregator.ts` aggregates boot/cache data -> `aiInsightsService.ts` calls Edge Function -> `useAIInsights.ts` hook manages lifecycle (cache, generate, loading states) -> `ai-insights.tsx` renders dashboard
8. **Theme**: `ThemeContext` stores mode ('light'|'dark'|'system') in AsyncStorage + Supabase -> resolves via `useColorScheme()` -> provides `colors` (DarkColors|LightColors)

## Auth Flow

- **Routing**: simple -- session present -> tabs, no session -> auth. No `onboarded` flag in routing.
- **`redirect` prop** on `Stack.Screen` gates tab vs auth visibility based on session.
- **`pendingOAuthFlow` gate**: boolean in AuthContext prevents race conditions during Google OAuth redirect/return.
- **Google new user (sign-in)**: detected before `setSession()` -> navigate to onboarding (session alive throughout).
- **Google existing user (sign-in)**: `setSession()` -> AuthContext routes to tabs.
- **Google new user (sign-up)**: ToS checkbox required -> onboarding.
- **Google existing user (sign-up)**: offer sign-in (keep session) or cancel (sign out).
- **Email sign-up**: credentials held in `OnboardingContext` until step4 where `signUp()` is called.
- **Google step4**: already authenticated -> skip `signUp()`, call `completeOnboarding()` only.
- **`auth-choice.tsx`**: deleted. Sign-in / sign-up are direct entry points.
- **Legal**: separate `terms.tsx` and `privacy.tsx` in both `(auth)/` and `settings/`.

## Route Groups (Expo Router)

```
app/
|- _layout.tsx            (root: providers + auth gate via redirect prop; session -> tabs, no session -> auth)
|- (auth)/                (unauthenticated; auth-choice.tsx DELETED)
|  |- sign-in / sign-up / forgot-password / reset-password / terms / privacy
|  +- onboarding/         (step1-boards -> step2-subjects -> step3-timezone -> step4-complete)
|- (tabs)/
|  |- _layout.tsx         (tab bar: Home, Subjects, Timer, Settings)
|  |- (home)/             (home feed, subject/[id].tsx, study-flashcards, study-learn, study-match, ai-insights, insights-dashboard, todays-plan)
|  |- (subjects)/         (subjects grid, subject/[id].tsx, study-flashcards, study-learn, study-match)
|  |- (timer)/            (stopwatch + countdown; "Recent Timers" row opens BottomSheet with search)
|  +- settings/           (index, account, edit-profile, change-password, manage-subjects, credits, customization, help-feedback, insights-dashboard, todays-plan, terms, privacy, timezone) -- scroll disabled
+- +not-found.tsx
```

## Tab Navigation
- **Animation**: `animation: 'none'` -- instant tab switches (no sceneStyleInterpolator due to react-navigation #12755 blank screen bug)
- **Tab switching**: `CommonActions.reset` targeted at each tab's nested stack key -- resets ALL tabs to root instantly (no animation)
- **Same-tab press**: resets to root via `CommonActions.reset`
- **Settings animation**: `slide_from_right` for sub-screens + `animation: 'none'` on settings index
- **Study mode**: tab bar hidden when on `study-flashcards`, `study-learn`, or `study-match` screens

## Key Directories

| Path | Purpose | Key Files |
|------|---------|-----------|
| `src/services/` | Supabase queries, AI, data transfer, study plan | supabaseService (1110 LOC), aiService, aiInsightsService, dataTransferService, studyPlanService |
| `src/lib/` | Business logic, boot, cache, engines | bootPreloader, crossSubjectInsights, dataCache, learnEngine, matchEngine, shuffle, supabase (client + deep link), dates, flashcardCsvImport, pdfToImages, secureStorage, networkSecurity, perf, studyPlanGenerator, insightDataAggregator, useAIInsights |
| `src/components/common/` | Shared contexts + UI | AuthContext, ThemeContext, SubjectsContext, BootContext, AlertContext, FABContext, SubscriptionContext (RevenueCat ENABLED; exposes offering, isRevenueCatReady, purchasePackage, presentPaywall), NetworkProvider, TabBar, BottomSheet, Skeleton, RecallPlusModal |
| `src/components/study/` | Study mode screens | StudyTab, StudyOptionsSheet, StudySummary, SwipeableCard, SortingCounters, LearnQuestion, MatchTile |
| `src/components/subject/` | Subject detail components | Chapter*, Flashcard*, PastPaper*, InsightsTab, GenerateFlashcardsModal, ImportFlashcardsModal, modals |
| `src/components/home/` | Home screen components | CalendarStrip, InsightCard, InsightsDashboardCard, TodaysPlanCard, RevisionCard, WeeklyAnalyticsCard, AddSubjectModal, ManageSubjectModal, AIInsightsCard |
| `src/components/subjects/` | Subjects grid | SubjectCard |
| `src/components/onboarding/` | Onboarding flow | OnboardingContext, StepProgressBar |
| `src/constants/` | Theme, responsive, colors, icons, timezones | theme.ts, responsive.ts, subjectColors.ts, icons.ts, timezones.ts (~440 IANA + `getGMTOffset()`) |
| `src/types/` | TypeScript interfaces | database.ts (Subject, Chapter, PastPaper, Flashcard, StudyPlan, PlanTask, etc.), study.ts (Grade, LearnQuestion), aiInsights.ts (AIInsight, InsightVisual, InsightHighlight) |
| `src/data/onboarding/` | Static curriculum data | curriculums.ts (Board -> Tier -> Subject tree) |
| `supabase/functions/generate-flashcards/` | Flashcard generation Edge Function | index.ts (Deno, Claude Sonnet, 1 credit) |
| `supabase/functions/generate-ai-insights/` | AI insights Edge Function | index.ts (Deno, Claude Haiku, 3 credits, 7-day cache) |
