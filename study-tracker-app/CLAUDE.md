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
- `app/(tabs)/(home)/` — home tab: dashboard, subject detail `subject/[id].tsx`, flashcard study `study-flashcards.tsx`, insights dashboard `insights-dashboard.tsx`
- `app/(tabs)/(subjects)/` — subjects grid tab with SubjectCard
- `app/(tabs)/(timer)/` — stopwatch + countdown timer; subject picker + recent sessions as BottomSheet modals
- `app/(tabs)/settings/` — settings screens (account, edit-profile, change-password, manage-subjects, credits, performance, help-feedback, todays-plan, insights-dashboard)

## Architecture

### Provider Stack
```
Root (_layout.tsx): ThemeProvider → NetworkProvider → AlertProvider → AuthProvider
Auth group: OnboardingProvider (in onboarding/_layout.tsx with persistent StepProgressBar)
Tabs (_layout.tsx): SubjectsProvider → BootProvider → SubscriptionProvider → FABProvider
```

### Data Flow (Boot)
`bootPreloader.ts` runs once after auth → 4 parallel Supabase bulk-fetches (chapters, sessions, timers, papers) → populates `dataCache.ts` per-subject → computes `CrossSubjectInsight[]` → `BootContext.tsx` exposes `{ bootReady, bootData, reboot }`

### Cache Keys (dataCache.ts)
`chapters:<id>`, `sessions:<id>`, `pastPapers:<id>`, `timerSessions:<id>`, `flashcardCount:<id>`, `flashcards:<id>`, `timerHours:<id>`, `homeData`

### Key Modules
- `src/lib/bootPreloader.ts` — centralized data fetch, computes insights, weekly revision purge
- `src/lib/crossSubjectInsights.ts` — pure function module (no React), 12 insight generators
- `src/lib/supabase.ts` — Supabase client init, chunked secure storage adapter, deep link handling, OAuth URL parsing. Exports `SUPABASE_ANON_KEY` for Edge Function calls.
- `src/lib/secureStorage.ts` — `SecureStorage` wrapper around `expo-secure-store` for encrypted app caches
- `src/lib/networkSecurity.ts` — runtime HTTPS + `.supabase.co` hostname validation
- `src/lib/dataCache.ts` — stale-while-revalidate in-memory cache with `onCacheUpdate()` listeners
- `src/lib/pdfToImages.ts` — PDF picker utility (expo-document-picker + base64 read, 20MB max)
- `src/services/supabaseService.ts` — all Supabase queries + auth functions; bulk-fetch with `Promise.all`
- `src/services/aiService.ts` — client for `generate-flashcards` Edge Function (text/PDF → Claude → flashcards). Uses `refreshSession()` for valid JWT + `SUPABASE_ANON_KEY` as apikey header.
- `src/services/dataTransferService.ts` — import/export backup data with sanitization (insert-then-delete pattern)

### Key Components
- `src/components/subject/` — ChapterItem (with confidence rating 1-5 in detail modal), ChapterList, FlashcardItem, FlashcardList, PastPaperItem (expandable difficult chapters with truncation detection), PastPapersTab, InsightsTab (3-card design: ReadinessRing + FocusAreas + Momentum), GenerateFlashcardsModal, modals
- `src/components/home/` — CalendarStrip, InsightCard, RevisionCard, WeeklyAnalyticsCard, AddSubjectModal, ManageSubjectModal (with exam date picker), InsightsDashboardCard
- `src/components/subjects/` — SubjectCard (grid card with icon, progress, hours)
- `src/components/common/` — AuthContext, ThemeContext, SubjectsContext, BootContext, AlertContext (dialog + action sheet), FABContext (tabBarTranslateY shared mutable), SubscriptionContext (RevenueCat + credits + insights), NetworkProvider, TabBar, BottomSheet (dismissable prop), Skeleton (SkeletonBox + screen skeletons)
- `src/components/insights/` — StudyHeatmap (12-week calendar), ReviewForecast (7-day due count)
- `src/components/onboarding/` — OnboardingContext, StepProgressBar (persistent in onboarding layout)

## Design System (`src/constants/theme.ts`)

**CRITICAL: Never hardcode colors, font sizes, spacing, or border radii. Always use tokens.**

### Colors (`DarkColors` / `useTheme().colors`)
| Token | Value | Usage |
|-------|-------|-------|
| `accent` | `#FFFFFF` | Primary actions, buttons, navigation |
| `accentDim` | `rgba(255,255,255,0.1)` | Tinted backgrounds on dark surfaces |
| `accentText` | `#0B0E14` | Text ON accent backgrounds |
| `offWhite` | `#0B0E14` | Base screen background |
| `card` | `#151A23` | Card backgrounds |
| `card2` | `#1D2430` | Input backgrounds, secondary cards |
| `primaryText` | `#FFFFFF` | Primary text |
| `secondaryText` | `#94A3B8` | Secondary/muted text |
| `gray` | `#94A3B8` | Labels, hints, inactive icons |
| `grayLight` | `#CBD5E1` | Light gray accents |
| `grayDark` | `#475569` | Dark gray, very muted |
| `border` | `#2A3441` | Dividers, borders |
| `track` | `#1D2430` | Empty progress bars |
| `green` | `#10B981` | Completion, success, confidence 5 |
| `yellowGreen` | `#22C55E` | Confidence 4 |
| `yellow` | `#EAB308` | Confidence 3 |
| `orange` | `#F59E0B` | Warnings, confidence 2, streaks |
| `red` | `#EF4444` | Errors, destructive, confidence 1 |
| `purple` | `#8B5CF6` | AI features, premium, insights |
| `purpleDim` | `#8B5CF61A` | Purple tinted backgrounds |
| `greenDim` | `rgba(16,185,129,0.15)` | Green tinted backgrounds |
| `redDim` | `rgba(239,68,68,0.15)` | Red tinted backgrounds |
| `orangeDim` | `rgba(245,158,11,0.15)` | Orange tinted backgrounds |
| `overlay` | `rgba(11,14,20,0.8)` | Modal overlays |

### Typography (`Typography.*`)
| Token | Size | Weight | Usage |
|-------|------|--------|-------|
| `display` | 48px | extraBold | Timer display |
| `h1` | 32px | extraBold | Screen titles |
| `h2` | 24px | extraBold | Section headers, large numbers |
| `h3` | 18px | bold | Card headers, modal titles |
| `bodyLead` | 16px | semiBold | Emphasized body text |
| `body` | 15px | medium | Default body text, inputs |
| `bodySmall` | 14px | regular | Secondary body text |
| `caption` | 13px | semiBold | Labels, metadata |
| `captionSmall` | 12px | medium | Hints, timestamps |
| `overline` | 11px | bold CAPS | Section labels (e.g., "ACCOUNT") |
| `button` | 16px | semiBold | Button text |
| `bodyBold` | 15px | semiBold | Bold body (legacy) |
| `bodySmallBold` | 13px | semiBold | Bold caption (legacy) |

### Font Family (`FontFamily.*`)
| Token | Weight | Usage |
|-------|--------|-------|
| `regular` | 400 | Body text |
| `medium` | 500 | Captions, inputs |
| `semiBold` | 600 | Buttons, labels |
| `bold` | 700 | Card headers |
| `extraBold` | 800 | Display, titles |

### Spacing (`Spacing.*`)
| Token | Value | Usage |
|-------|-------|-------|
| `xs` | 4px | Tight gaps |
| `sm` | 8px | Small gaps, inner padding |
| `smd` | 12px | Medium-small gaps |
| `md` | 16px | Standard padding, gaps |
| `mld` | 20px | Medium-large |
| `lg` | 24px | Section spacing |
| `xl` | 32px | Large spacing |
| `xxl` | 48px | Extra large |

### Border Radius (`BorderRadius.*`)
| Token | Value | Usage |
|-------|-------|-------|
| `sm` | ~10px | Small elements, badges, icon boxes |
| `md` | ~14px | Buttons, inputs, medium cards |
| `lg` | ~19px | Large cards, list items |
| `xl` | ~24px | Modals, large containers |
| `xxl` | ~29px | Extra large elements |
| `full` | 9999 | Pills, fully rounded elements |

### Progress Ring Tiers
| Tier | Size | Stroke | Usage |
|------|------|--------|-------|
| Large | 140px | 6 | Readiness rings (insights) |
| Medium | 80-100px | 5 | Subject cards, weekly analytics |
| Small | 36px | 3 | Flashcard item indicators |
| Donut | 160px | 14 | Flashcard study summary |
| Timer | 260px | 6 | Active timer ring |

### Shadows (`Shadows.*`)
- `card` — standard card elevation (shadowOpacity 0.5, radius 32)
- `glow` / `cardLifted` — subtle white glow for emphasized cards

## Animation Patterns (Emil Kowalski Design Skill)
- **Custom easing**: `Easing.bezier(0.23, 1, 0.32, 1)` (strong ease-out) on ALL UI animations
- **iOS drawer curve**: `Easing.bezier(0.32, 0.72, 0, 1)` for BottomSheet open
- **Asymmetric timing**: open slower (350ms), dismiss faster (200-250ms)
- **Duration rules**: buttons 100-160ms, tooltips 125-200ms, dropdowns 150-250ms, modals 200-500ms. UI under 300ms.
- **Never scale from below 0.9** — AlertContext enters at 0.95
- **Tab transitions**: `sceneStyleInterpolator` with `translateX: SCREEN_WIDTH` + opacity fade, 280ms ease-out
- **Tab bar hide**: slide down + fade out (350ms drawer curve), driven by `tabBarTranslateY` shared mutable from FABContext
- **BottomSheet**: `dismissable` prop — when false, blocks overlay tap, swipe, and Android back
- **Skeleton loading**: pulse animation (800ms), used on home, subject detail, manage-subjects, study-flashcards
- **Progress bars**: fill 350ms ease-out, unfill 250ms ease-out (asymmetric)
- **Onboarding progress bar**: persistent in layout, animates between steps like manage-subjects

## AI Flashcard Generation
- **Edge Function**: `supabase/functions/generate-flashcards/index.ts` — Deno, proxies Claude Sonnet API
- **Deploy**: `npx supabase functions deploy generate-flashcards --no-verify-jwt` (--no-verify-jwt required for ES256 auth tokens)
- **Prompt**: generates cards ONLY from provided content, never from chapter/subject name alone. Returns `[]` for gibberish.
- **Free tier**: 5 generations/month per user, tracked in `ai_generations` table
- **Credits**: `profiles.ai_credits` — deducted before Claude call, refunded on any failure path
- **Security**: input length caps (50k text, 100 char names, 28MB PDF), prompt injection prevented (subject/chapter in user turn not system prompt), log failure = hard error (prevents rate limit bypass)
- **Modal**: `GenerateFlashcardsModal` — text/PDF tabs → skeleton loading → review with checkboxes → bulk save. `dismissable={modalState === 'idle'}` prevents accidental close during generation/review.

## Credits & Subscriptions
- **Provider**: `SubscriptionContext` — provides `aiCredits`, `hasInsights`, `freeGenerationsRemaining`, purchase functions
- **RevenueCat**: `react-native-purchases` — skipped in Expo Go via `Constants.appOwnership === 'expo'` check
- **Products**: `ai_credits_50` ($2.99), `ai_credits_100` ($4.99) — consumable; `unlock_insights` ($1.99) — non-consumable
- **Database**: `profiles.ai_credits` (integer), `profiles.has_insights` (boolean)
- **Settings page**: `app/(tabs)/settings/credits.tsx` — purple premium styling, hero balance card, pack purchase cards with "POPULAR" gold badge, insights unlock
- **Insights gating**: InsightsTab + InsightsDashboardCard show blur + floating overlay when `!hasInsights`

## Insights System

### Per-Subject (InsightsTab) — 3 focused cards:
1. **Readiness Ring** — composite 0-100% (chapter completion 40pts + revision rate 30pts + paper score 30pts). Color: green >70%, orange 40-70%, red <40%.
2. **Focus Areas** — top 3 weak chapters with colored left borders + reasons (difficult in papers, low revisions, topicals not done, overconfidence detected)
3. **Momentum** — score trend arrow + revision streak + due this week

Additional features:
- **Exam countdown**: shows when `subject.exam_date` is set ("X days until exam")
- **Confidence ratings**: 1-5 per chapter (stored in `chapter_confidence` table), surfaces overconfidence detection
- **Leech detection**: flashcards with `wrong_count/times_studied > 0.5` and `times_studied >= 3`

### Cross-Subject Dashboard (insights-dashboard.tsx) — $1.99 gated:
1. **Overall Readiness Ring** — average across all subjects
2. **Weakest Subject** — highlighted with reason + tap to navigate
3. **This Week** — hours studied + revisions completed/total + streak
4. **Study Heatmap** — 12-week GitHub-style activity calendar
5. **Next Exam** — nearest upcoming exam countdown

## Supabase Patterns
- Bulk fetches: run sub-queries in parallel with `Promise.all`, merge by ID in JS
- All queries go in `supabaseService.ts`; never query Supabase directly in components
- Optimistic updates: `cacheUpdate(key, updaterFn)` mutates cache + notifies listeners before network confirms
- RPC functions: `check_email_exists()` — Security Definer for auth.users access
- Migrations: `supabase/migrations/YYYYMMDD_description.sql` — always include RLS policies for new tables
- Edge Functions: deploy with `--no-verify-jwt` (ES256 auth token compatibility)

## Auth Patterns

### Routing Rules (`_layout.tsx`)
Three-rule system based on `session` × `onboarded`:
| session | onboarded | → destination |
|---------|-----------|---------------|
| no      | —         | `/(auth)/sign-in` |
| yes     | no        | `/(auth)/sign-in` |
| yes     | yes       | `/(tabs)` |

- **Email sign-up**: credentials stored in `OnboardingContext` (memory only) until step 4 calls `signUp()`
- **Google OAuth**: `signInWithGoogle()` checks existing user via direct REST API BEFORE calling `setSession()`. The `onboarded` flag controls routing — session exists during onboarding but user stays in auth group until `onboarded=true`.
- **Session storage**: chunked `expo-secure-store` adapter — splits values >1800 bytes across multiple keys
- **Loading gate**: `setLoading(false)` only fires after `fetchProfile` reads cache, ensuring `onboarded` is set before routing evaluates

## Security Patterns
- **Encrypted storage**: all app caches use `SecureStorage` (expo-secure-store wrapper)
- **Environment variables**: Supabase URL/key, RevenueCat keys in `.env` (gitignored). Anon key must be legacy JWT format (`eyJ...`), not `sb_publishable_` format (Edge Functions require it).
- **Error messages**: never expose raw Supabase errors. Use `toUserMessage()` helper.
- **Import validation**: `sanitizeRevision()` and `sanitizeDate()` validate all imported data
- **Implicit flow**: `flowType: 'implicit'` — `extractTokensFromUrl()` uses `URLSearchParams` (not manual split, which truncates base64 `=`)
- **Edge Function security**: input length caps, prompt injection prevention, atomic credit deduction, log failure = hard error

## Tab Navigation
- **Route order**: 0=timer, 1=home, 2=subjects, 3=settings (check `TabBar.tsx` route assignments)
- **Tab transitions**: horizontal slide with `sceneStyleInterpolator`, 280ms ease-out
- **Stack pop on switch**: `popToRoot` uses `StackActions.popToTop()` on all other tabs when switching (NOT `CommonActions.reset` which corrupts navigation state). Index screens have `animation: 'none'` to prevent visible pop animation.
- **Subject detail stacks**: both `(home)` and `(subjects)` have `animation: 'slide_from_right'` for push, `animation: 'none'` on index for silent pop
- **Tab bar hide**: scroll-based on subjects grid + subject detail. `setTabBarHidden()` from FABContext writes to `tabBarTranslateY` shared mutable.
- **Study mode**: tab bar hidden when `focusedHomeScreen === 'study-flashcards'` (route index 1) or `focusedSubjectsScreen === 'study-flashcards'` (route index 2)

## Weekly Revision Purge
- Runs during boot on network fetch path
- `getCurrentWeekMonday()` determines cutoff
- Old revisions stripped: completed ones rolled into `purgedCompletedCount`, incomplete ones discarded
- Persisted to Supabase via `updateStudySessionRevisions()`
- Runs once per week (tracked via `revision_purge_week` SecureStorage key)

## Build & Deploy
- **Expo Go**: works for email auth, UI dev. Google OAuth and RevenueCat do NOT work.
- **Preview APK**: `eas build --platform android --profile preview`
- **Edge Functions**: `cd study-tracker-app && npx supabase functions deploy generate-flashcards --no-verify-jwt`
- **Secrets**: `npx supabase secrets set CLAUDE_API_KEY=sk-ant-...`
- Android `intentFilters` configured in `app.json` for `studytrackerapp://auth/callback`

## Design Skill
- `.claude/skills/emil-design-eng/SKILL.md` — Emil Kowalski's design engineering philosophy
- Always consult for animation decisions, easing curves, component interaction patterns
- Key principle: "unseen details compound" — every invisible correctness creates interfaces people love

## Design Research
- Use `studio-design-mcp` MCP tools (`search_mobbin_screens`, `search_mobbin_flows`) for UI design inspiration
- Search Mobbin before redesigning any screen to find proven patterns

## Specs & Plans
- `docs/superpowers/specs/` — design specs for features
- `docs/superpowers/plans/` — implementation plans
