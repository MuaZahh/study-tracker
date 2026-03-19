# Study Tracker App — Claude Context

## Stack
Expo 54 / React Native 0.81 / React 19 / TypeScript 5.9 / Supabase / Reanimated 4.1

## Key Commands
- `cd study-tracker-app && npx tsc --noEmit` — type-check (run after every significant change)
- `npm test` — run Jest unit tests (106 tests, 5 suites)
- `npm run start` — Expo dev server
- `npx expo start --clear` — Expo dev server with cleared Metro cache

## Testing
- **Unit tests**: Jest + jest-expo, 106 tests across 5 suites (dataCache, dataTransferService, supabase URL parsing, flashcardCsvImport, subjectColors)
- **E2E tests**: Maestro flows in `e2e/` directory (6 flows: signup, signin, forgot-password, settings nav, add subject, timer)
- **testID convention**: `screen-name.element-type.descriptor` (e.g., `sign-in.button.submit`, `settings.row.account`)

## Routing (Expo Router)
- `app/(auth)/` — auth screens (sign-in, sign-up, forgot/reset-password) + onboarding flow (step1-boards → step2-subjects → step3-timezone → step4-complete)
- `app/(tabs)/(home)/` — home tab: dashboard (vertical stack: CalendarStrip → Today's Revisions → Weekly Analytics), subject detail `subject/[id].tsx`, flashcard study `study-flashcards.tsx`, insights dashboard `insights-dashboard.tsx`, today's plan `todays-plan.tsx`
- `app/(tabs)/(subjects)/` — subjects grid tab with SubjectCard
- `app/(tabs)/(timer)/` — stopwatch + countdown timer; subject picker modal + "Recent Timers" row opens BottomSheet with search; timer stack index has `animation: 'none'`
- `app/(tabs)/settings/` — settings screens (account, edit-profile, change-password, manage-subjects, credits, help-feedback, todays-plan, insights-dashboard); scroll disabled; performance screen deleted

## Architecture

### Provider Stack
```
Root (_layout.tsx): SafeAreaProvider(initialMetrics) → ThemeProvider → NetworkProvider → AlertProvider → AuthProvider
Auth group: OnboardingProvider (in onboarding/_layout.tsx with persistent StepProgressBar)
Tabs (_layout.tsx): SubjectsProvider → BootProvider → SubscriptionProvider → FABProvider
```

### Data Flow (Boot)
`bootPreloader.ts` runs once after auth → 4 parallel Supabase bulk-fetches (chapters, sessions, timers, papers) → populates `dataCache.ts` per-subject → computes `CrossSubjectInsight[]` + pre-computes `recentTimerSessions` → `BootContext.tsx` exposes `{ bootReady, bootData, reboot }`

### Cache Keys (dataCache.ts)
`chapters:<id>`, `sessions:<id>`, `pastPapers:<id>`, `timerSessions:<id>`, `flashcardCount:<id>`, `flashcards:<id>`, `timerHours:<id>`, `homeData`, `recentTimerSessions`

### Key Modules
- `src/lib/bootPreloader.ts` — centralized data fetch, computes insights, weekly revision purge
- `src/lib/crossSubjectInsights.ts` — pure function module (no React), 12 insight generators
- `src/lib/supabase.ts` — Supabase client init, chunked secure storage adapter, deep link handling, OAuth URL parsing
- `src/lib/secureStorage.ts` — `SecureStorage` wrapper around `expo-secure-store` for encrypted app caches
- `src/lib/networkSecurity.ts` — runtime HTTPS + `.supabase.co` hostname validation
- `src/lib/dataCache.ts` — stale-while-revalidate in-memory cache with `onCacheUpdate()` listeners
- `src/services/supabaseService.ts` — all Supabase queries + auth functions; bulk-fetch with `Promise.all`; `updateFlashcardsBulk` has 3-retry with backoff for network failures
- `src/services/aiService.ts` — client for `generate-flashcards` Edge Function (text/PDF → Claude → flashcards)
- `src/services/dataTransferService.ts` — import/export backup data with sanitization (insert-then-delete pattern)

### Key Components
- `src/components/subject/` — ChapterItem (confidence rating 1-5, loads from parent prop), ChapterList, FlashcardItem, FlashcardList (with Generate with AI button), PastPaperItem, PastPapersTab, InsightsTab (Health Dashboard + Weak Chapters + Problem Cards + Neglect Warning), GenerateFlashcardsModal
- `src/components/home/` — CalendarStrip, InsightCard, RevisionCard, WeeklyAnalyticsCard, AddSubjectModal, ManageSubjectModal, InsightsDashboardCard, TodaysPlanCard
- `src/components/subjects/` — SubjectCard (grid card with icon, progress ring, hours; long-press → action sheet Edit/Delete → ManageSubjectModal)
- `src/components/common/` — AuthContext, ThemeContext, SubjectsContext, BootContext, AlertContext (dialog + action sheet; destructive buttons use redDim bg + red text), FABContext (tabBarTranslateY shared mutable), SubscriptionContext (RevenueCat disabled — `getRevenueCat()` returns null; credits + insights), NetworkProvider, TabBar, BottomSheet (dismissable prop, pan gesture on handle zone only — content scrolls freely; handle zone: paddingTop Spacing.smd/paddingBottom Spacing.sm; sheet paddingHorizontal Spacing.lg only), Skeleton

## Design System (`src/constants/theme.ts`)

**CRITICAL: Never hardcode colors, font sizes, spacing, or border radii. Always use tokens.**

### Colors (`DarkColors` / `useTheme().colors`)
| Token | Value | Usage |
|-------|-------|-------|
| `accent` | `#FFFFFF` | Primary actions, buttons, navigation |
| `accentDim` | `rgba(255,255,255,0.1)` | Tinted backgrounds on dark surfaces |
| `accentText` | `#0B0E14` | Text ON accent backgrounds |
| `offWhite` | `#0B0E14` | Base screen background |
| `card` | `#151A23` | Tappable/actionable elements: buttons, tappable rows, subject cards, chapter cards, navigation rows, card containers, sheet backgrounds |
| `card2` | `#1D2430` | Input elements and form controls: TextInput backgrounds, search bars, picker backgrounds, toggle/radio backgrounds, dialog mini-cards |
| `primaryText` | `#FFFFFF` | Primary text |
| `secondaryText` | `#94A3B8` | Secondary/muted text, icons, hints |
| `border` | `#2A3441` | Dividers, borders, drag handles |
| `track` | `#1D2430` | Empty progress bars |
| `green` | `#10B981` | Completion, success, confidence 5, chapter checkboxes |
| `yellowGreen` | `#22C55E` | Confidence 4 |
| `yellow` | `#EAB308` | Confidence 3 |
| `orange` | `#F59E0B` | Warnings, confidence 2, streaks, score 50-79% |
| `red` | `#EF4444` | Errors, destructive actions, confidence 1, score <50% |
| `purple` | `#8B5CF6` | AI features ONLY (generate buttons, credits page, insights premium) |
| `purpleDim` | `#8B5CF61A` | AI button chip backgrounds |
| `greenDim` / `redDim` / `orangeDim` | rgba variants | Tinted backgrounds |

### Typography (`Typography.*`)
| Token | Size | Weight | Usage |
|-------|------|--------|-------|
| `display` | 48px | extraBold | Timer display |
| `h1` | 32px | extraBold | Screen titles |
| `h2` | 24px | extraBold | Section headers, large numbers |
| `h3` | 18px | bold | Card headers, modal titles, nav titles |
| `bodyLead` | 16px | semiBold | Emphasized body text |
| `body` | 15px | medium | Default body text, inputs |
| `bodySmall` | 14px | regular | Secondary body text |
| `caption` | 13px | semiBold | Labels, metadata |
| `captionSmall` | 12px | medium | Hints, timestamps, counters |
| `overline` | 11px | bold CAPS | Section labels, tab labels, field labels |
| `button` | 16px | semiBold | Button text |

### Spacing, Border Radius, Shadows
- **Spacing**: `xs=4, sm=8, smd=12, md=16, mld=20, lg=24, xl=32, xxl=48`
- **BorderRadius**: `sm=8, md=12, lg=16, xl=20, xxl=24, full=9999`
- **Shadows**: `card` (standard elevation), `glow`/`cardLifted` (subtle white glow)

### Component Patterns
- **Disabled buttons**: `opacity: 0.4` ONLY — never change bg color (enforced in grade buttons, credits buy buttons; dead disabled text styles removed from timer, GenerateFlashcardsModal, ChapterItem)
- **Destructive actions (buttons)**: `backgroundColor: colors.red` + `color: colors.primaryText` + `borderRadius: BorderRadius.full`
- **Destructive actions (action sheet)**: `backgroundColor: colors.redDim` + `color: colors.red` + red icon
- **Primary CTA**: `backgroundColor: colors.accent` + `color: colors.accentText` + `borderRadius: BorderRadius.full`
- **AI buttons (full-width)**: `backgroundColor: colors.purple` + `color: colors.primaryText` + `borderRadius: BorderRadius.full`
- **AI buttons (chip)**: `backgroundColor: colors.purpleDim` + `borderColor: colors.purple` + `color: colors.purple`
- **Checkboxes**: `colors.green` for completed states, `colors.accent` for selected states
- **Inputs**: `backgroundColor: colors.card2` + `borderRadius: BorderRadius.lg` + left icon in `colors.secondaryText`
- **Sheets**: `backgroundColor: colors.card` + `borderTopLeftRadius/Right: BorderRadius.xxl`
- **Drag handles**: `backgroundColor: colors.border` + `width: 40, height: 4, borderRadius: 2`
- **Score thresholds**: ≥80% green, 50-79% orange, <50% red
- **Fire icons**: always `weight="fill"`
- **Placeholder text**: `placeholderTextColor={colors.secondaryText}` everywhere (standardized)
- **Centered dialog pattern**: `Modal` + `TouchableWithoutFeedback` overlay + `Pressable` card + `ScrollView` with `maxHeight: SCREEN_HEIGHT * 0.55`
- **Dialog mini-cards**: `colors.card2` background rows for visual separation without divider lines
- **Outline badge**: `borderWidth: 1, borderColor: colors.border` + `colors.secondaryText` text

### Progress Ring Tiers
| Tier | Size | Stroke | Usage |
|------|------|--------|-------|
| Large | 140px | 6 | Readiness rings (insights) |
| Medium | 80-100px | 5 | Subject cards, weekly analytics |
| Small | 36px | 3 | Flashcard item indicators |
| Timer | 260px | 6 | Active timer ring |

## Animation Patterns
- **Custom easing**: `Easing.bezier(0.23, 1, 0.32, 1)` (strong ease-out) on ALL UI animations
- **iOS drawer curve**: `Easing.bezier(0.32, 0.72, 0, 1)` for BottomSheet open
- **Asymmetric timing**: open slower (350ms), dismiss faster (200-250ms)
- **Tab transitions**: `animation: 'none'` — instant tab switches (no sceneStyleInterpolator due to react-navigation #12755 blank screen bug)
- **Tab bar hide**: slide down + fade out (350ms drawer curve), driven by `tabBarTranslateY` shared mutable
- **BottomSheet**: `dismissable` prop, pan gesture on handle zone only (not entire sheet) — content can scroll freely; handle zone paddingTop: Spacing.smd (12px), paddingBottom: Spacing.sm (8px); sheet paddingHorizontal: Spacing.lg (no top padding)
- **Skeleton loading**: pulse animation (800ms)
- **Progress bars**: fill 350ms ease-out, unfill 250ms ease-out (asymmetric)

## Home Page Layout
- Vertical scroll (no horizontal pager or pagination dots)
- Order: CalendarStrip → Today's Revisions → Weekly Analytics
- Revisions come FIRST (primary action), analytics below
- Section titles use `Typography.h2` (24px extraBold): "Today's Revisions", "Weekly Analytics"
- Compact empty state: "No revisions today" with green CheckCircle icon when 0 revisions

## Safe Area Strategy
- Root layout wraps with `SafeAreaProvider initialMetrics={initialWindowMetrics}` (from `react-native-safe-area-context`)
- ALL tab screens use `useSafeAreaInsets()` hook + `paddingTop: insets.top` — NOT `SafeAreaView` component
- `SafeAreaView` component has async native measurement causing 1-frame jitter on first mount
- `useSafeAreaInsets` hook reads from React context synchronously (seeded by `initialWindowMetrics`)
- All tabs set `lazy: false` for pre-rendering behind splash screen

## Subject Modals (Add/Edit)
- AddSubjectModal and ManageSubjectModal layout: title (h3) at top → compact 40px preview row (icon circle + live name) → form fields
- Old large centered preview circle removed

## Tab Navigation
- **Route order**: 0=(home), 1=(subjects), 2=(timer), 3=settings
- **Tab switching**: `StackActions.popToTop()` on target tab before navigating (NOT `CommonActions.reset` which corrupts state)
- **Same-tab press**: pops to root via `popToTop()`
- **No animation**: `animation: 'none'` prevents blank screen bug (react-navigation/react-navigation#12755)
- **Study mode**: tab bar hidden when on `study-flashcards` screen

## AI Flashcard Generation
- **Edge Function**: `supabase/functions/generate-flashcards/index.ts` — Deno, proxies Claude Sonnet API
- **Deploy**: `npx supabase functions deploy generate-flashcards --no-verify-jwt`
- **Prompt**: generates cards ONLY from provided content, never from chapter/subject name alone
- **Credits**: `profiles.ai_credits` — deducted atomically before Claude call, refunded on failure
- **Security**: input length caps, prompt injection prevention, log failure = hard error
- **Modal**: `GenerateFlashcardsModal` — text/PDF tabs → skeleton → review → bulk save

## Known Security Issues (from audit 2026-03-18)
- **H2**: Edge Functions return `debug`/`debug_response` fields to client — strip before production
- **H3**: JWT decoded client-side without signature verification in `signInWithGoogle` — use post-`setSession` data only
- **H4**: Credit refund is non-atomic read-modify-write — replace with atomic RPC increment
- **M1**: ~~`aiService.ts` debug logs~~ — FIXED (removed)
- **M3**: Firestore import path has no size limits — add MAX_SUBJECTS/CHAPTERS guards
- **RevenueCat**: Disabled (`getRevenueCat()` returns null) to prevent test key crash — re-enable with production keys after Play Store listing

## Supabase Patterns
- Bulk fetches: parallel `Promise.all`, merge by ID in JS
- All queries in `supabaseService.ts` — never query directly in components
- Optimistic updates: `cacheUpdate(key, updaterFn)` before network confirms
- Flashcard cache invalidation: `cacheInvalidate` runs for ALL studied chapter IDs after flashcard study save (not just one)
- Confidence data: loaded on subject mount (not gated to insights tab), passed from subject detail → ChapterList → ChapterItem as prop

## Auth Patterns
- Three-rule routing: session × onboarded → destination
- Email sign-up: credentials in `OnboardingContext` (memory) until step 4
- Google OAuth: checks existing user BEFORE `setSession()`
- Session storage: chunked `expo-secure-store` adapter (>1800 bytes split)
- Input focus state: accent border at 30% opacity

## Build & Deploy
- **Expo Go**: works for email auth, UI dev. Google OAuth and RevenueCat do NOT work in Expo Go.
- **RevenueCat**: Currently disabled — `getRevenueCat()` returns null. Will be re-enabled with production keys after Play Store listing.
- **Preview APK**: `eas build --platform android --profile preview`
- **Edge Functions**: `npx supabase functions deploy generate-flashcards --no-verify-jwt`
- **Secrets**: `npx supabase secrets set CLAUDE_API_KEY=sk-ant-...`
