# Study Tracker App -- Claude Context

## Stack
Expo 54 / React Native 0.81 / React 19 / TypeScript 5.9 / Supabase / Reanimated 4.1

## Key Commands
- `cd study-tracker-app && npx tsc --noEmit` -- type-check (run after every significant change)
- `npm test` -- run Jest unit tests (106 tests, 5 suites)
- `npm run start` -- Expo dev server
- `npx expo start --clear` -- Expo dev server with cleared Metro cache

## Testing
- **Unit tests**: Jest + jest-expo, 106 tests across 5 suites (dataCache, dataTransferService, supabase URL parsing, flashcardCsvImport, subjectColors)
- **E2E tests**: Maestro flows in `e2e/` directory (6 flows: signup, signin, forgot-password, settings nav, add subject, timer)
- **testID convention**: `screen-name.element-type.descriptor` (e.g., `sign-in.button.submit`, `settings.row.account`)

## Routing (Expo Router)
- `app/(auth)/` -- auth screens (`auth.tsx` — unified auth screen with 4 animated states: ① Initial (email + Google), ② Sign In (password + lockout), ③ Email Sign Up (name + password + ToS), ④ Google New User (profile card + ToS). Single screen, no router navigation between states.) + terms, privacy + onboarding flow (11 steps: step1-feeling -> step2-struggles -> step3-motivation -> step4-success -> step5-revision -> step6-boards -> step7-subjects -> step8-setup -> step9-summary -> step10-paywall -> step11-complete); personal questions first (steps 1-5), then functional setup (steps 6-11)
- `app/(tabs)/(home)/` -- home tab: dashboard (vertical stack: CalendarStrip -> Today's Revisions -> Weekly Analytics), subject detail `subject/[id].tsx`, study modes (`study-flashcards`, `study-learn`, `study-match`), AI insights screen (`ai-insights.tsx`), today's plan
- `app/(tabs)/(subjects)/` -- subjects grid tab with SubjectCard; also has subject detail + all three study mode routes
- `app/(tabs)/(timer)/` -- stopwatch + countdown timer; subject picker modal + "Recent Timers" section inline with "VIEW ALL" (h2 title), shows 2 preview cards, VIEW ALL opens BottomSheet with search; keeps max 20 sessions, uses `started_at` for relative dates (not `created_at`); timer stack index has `animation: 'none'`; timer option descriptions use `colors.secondaryText`; session name defaults to subject name if left blank; state resets on user change
- `app/(tabs)/settings/` -- settings screens (account, edit-profile, change-password, manage-subjects, credits, customization, help-feedback, todays-plan, insights-dashboard, terms, privacy, timezone); scroll disabled; performance screen deleted; animation: `slide_from_right` for sub-screens + `animation: 'none'` on index

## Architecture

### Provider Stack
```
Root (_layout.tsx): SafeAreaProvider(initialMetrics) -> ThemeProvider -> NetworkProvider -> AlertProvider -> AuthProvider
Auth group: OnboardingProvider (in onboarding/_layout.tsx with persistent OnboardingProgressBar)
Tabs (_layout.tsx): SubjectsProvider -> BootProvider -> SubscriptionProvider -> FABProvider
```

### Data Flow (Boot)
`bootPreloader.ts` runs once after auth -> **2 Supabase queries total**: (1) `fetchSubjects` + (2) single `get_boot_data()` RPC that returns chapters, sessions, timers, flashcard counts, and profile data in one round-trip -> populates `dataCache.ts` per-subject -> computes `CrossSubjectInsight[]` + pre-computes `recentTimerSessions` -> `BootContext.tsx` exposes `{ bootReady, bootData, reboot }`. **Past papers removed from boot** -- deferred to subject detail on mount. **AsyncStorage subject cache removed** -- subjects always fetched fresh from Supabase on boot.

### Cache Keys (dataCache.ts)
`chapters:<id>`, `sessions:<id>`, `pastPapers:<id>`, `timerSessions:<id>`, `flashcardCount:<id>`, `flashcards:<id>`, `timerHours:<id>`, `homeData`, `recentTimerSessions`, `homeDirty`

### Subject Detail Loading
Single `loadAllData()` function on mount fetches past papers, flashcards, and flashcard count in `Promise.all` concurrently. Confidence ratings are fetched separately (depends on chapters loaded first). No lazy loading -- all data ready before first render.

### Key Modules
- `src/lib/bootPreloader.ts` -- centralized data fetch, computes insights, weekly revision purge
- `src/lib/crossSubjectInsights.ts` -- pure function module (no React), 12 insight generators
- `src/lib/learnEngine.ts` -- Learn mode: MCQ generation from AI-stored distractors, requeue wrong cards, MAX_ATTEMPTS=3
- `src/lib/matchEngine.ts` -- Match mode: grid generation (max 4 pairs, always 2 columns), tile matching, grid layout calculator, personal best persistence via SecureStorage, WRONG_MATCH_PENALTY_MS=2000
- `src/lib/shuffle.ts` -- immutable Fisher-Yates shuffle used by all study modes
- `src/lib/supabase.ts` -- Supabase client init, chunked secure storage adapter, deep link handling, OAuth URL parsing
- `src/lib/secureStorage.ts` -- `SecureStorage` wrapper around `expo-secure-store` for encrypted app caches
- `src/constants/timezones.ts` -- full IANA timezone list (~440 entries) + `getGMTOffset()` helper; shared between onboarding step8-setup and `settings/timezone.tsx`
- `src/lib/networkSecurity.ts` -- runtime HTTPS + `.supabase.co` hostname validation
- `src/lib/dataCache.ts` -- stale-while-revalidate in-memory cache with `onCacheUpdate()` listeners
- `src/lib/pdfToImages.ts` -- PDF processing for AI flashcard generation
- `src/lib/insightDataAggregator.ts` -- pure function that aggregates boot/cache data into compact AI insights payload (50KB cap, truncates least-active subjects)
- `src/lib/useAIInsights.ts` -- hook managing AI insights lifecycle: cache check on mount, auto-generate for subscribers, manual generate for free users, loading/error states
- `src/lib/useDebouncePress.ts` -- reusable debounce hook (default 400ms) applied to all action buttons across 28 files; prevents double-tap on API calls, navigation, purchases, form submissions
- `src/lib/useUpsellTriggers.ts` -- upsell trigger system with `DEBUG_FORCE_SHOW` and `DEBUG_FORCE_MODAL` flags for testing; triggers: milestone modal (7 days), study summary banner (10 sessions), home banner (14 days)
- `src/services/supabaseService.ts` -- all Supabase queries + auth functions; bulk-fetch with `Promise.all`; `updateFlashcardsBulk` has 3-retry with backoff; auth guards on update/delete mutations
- `src/services/aiService.ts` -- client for `generate-flashcards` Edge Function (text/PDF -> OpenAI -> flashcards with distractors)
- `src/services/aiInsightsService.ts` -- client for `generate-ai-insights` Edge Function; also reads cached insights from `user_ai_insights` table
- `src/services/dataTransferService.ts` -- import/export v2 backup data with sanitization (insert-then-delete pattern); exports include flashcards, timer sessions, past paper notes, chapter confidence
- `src/services/studyPlanService.ts` -- study plan CRUD and AI enhancement

### Key Components
- `src/components/study/` -- StudyTab (study mode launcher with Flashcards/Learn/Match buttons + by-chapter drill-down; chapters collapse to 3 max), StudyOptionsSheet (shuffle/orientation/restart), StudySummary (donut chart + stats + encouragement), SwipeableCard (3D flip), SortingCounters (edge-clipped pills), LearnQuestion (MCQ with feedback banners), MatchTile (grid tile with state-driven styling)
- `src/components/subject/` -- ChapterItem (confidence rating 1-5, loads from parent prop), ChapterList, FlashcardItem, FlashcardList (with Generate with AI button), PastPaperItem, PastPapersTab, InsightsTab (Health Dashboard + Weak Chapters + Problem Cards + Neglect Warning), GenerateFlashcardsModal, ImportFlashcardsModal
- `src/components/home/` -- CalendarStrip, InsightCard, InsightsDashboardCard, TodaysPlanCard, RevisionCard, WeeklyAnalyticsCard, AddSubjectModal, ManageSubjectModal, AIInsightsCard (purple card with generate/view-all for AI insights)
- `src/components/subjects/` -- SubjectCard (compact row card with icon circle + name + time + progress ring showing % and fraction inside + chevron; long-press -> action sheet Edit/Delete -> ManageSubjectModal)
- `src/components/common/` -- AuthContext, ThemeContext, SubjectsContext, BootContext, AlertContext (dialog + action sheet; destructive buttons use redDim bg + red text; **no drag handle on any AlertContext modals**; dialog buttons have no dividers; optional `color` prop on alert buttons), FABContext (tabBarTranslateY shared mutable), SubscriptionContext (RevenueCat ENABLED with test key; exposes `offering`, `isRevenueCatReady`, `purchasePackage`, `presentPaywall`; credits + insights), NetworkProvider, TabBar, BottomSheet (dismissable prop, pan gesture on handle zone only -- content scrolls freely; handle zone: paddingTop Spacing.smd/paddingBottom Spacing.sm; sheet paddingHorizontal Spacing.lg only), Skeleton, RecallPlusModal

## Design Context
- **Users**: Students aged 13-18 preparing for exams. Personal study companion, not a classroom tool.
- **Personality**: Clean, focused, smart. Precision tool — minimal but not cold.
- **References**: Notion (clean workspace) + Forest (calm encouragement). Anti: no childish elements, no generic Material Design, no corporate dashboards.
- **Emotion**: Confidence — "I've got this." Every screen should make the student feel prepared and in control.
- **Font**: Outfit (geometric sans-serif), Regular to ExtraBold.

### Design Principles
1. **Outline over fill** — Pills/badges/chips use borders, not filled backgrounds. Filled = primary CTAs only.
2. **Quiet until needed** — Elements start subtle, become prominent on interaction. Dim backgrounds for secondary emphasis.
3. **Cards contain, labels float** — Section titles above cards, not inside.
4. **One accent, one meaning** — White/dark = primary. Purple = AI. Red = destructive. Green = success.
5. **Progressive disclosure** — Essentials first, detail on interaction. Sheets for options, collapsed lists.
6. **Confidence through clarity** — Clear hierarchy, obvious CTAs, no ambiguity.

## UI Design Patterns
- **Outline over filled**: Badges, chips, pills use `borderWidth: 1, borderColor: colors.border` + `secondaryText` — never filled backgrounds for metadata
- **Dim backgrounds for states**: Destructive = `redDim`, AI = `purpleDim`, success = `greenDim` — never solid bright backgrounds for secondary actions
- **Opacity for disabled**: Always `opacity: 0.4` — never change background color
- **Labels outside cards**: Section titles (`h2`) render above cards, not inside them
- **Single accent for CTAs**: Only primary actions get `accent` bg. Everything else is `card` bg
- **Purple = AI only**: Never use purple for non-AI features
- **Spacing over dividers**: Use gaps between elements, not divider lines (except explicit `border` color separators)
- **Sheets over modals**: Bottom sheets for selections/options; centered modals only for confirmations/alerts
- **Icon weight = importance**: `fill` = active, `regular` = passive, `duotone` = empty, `bold` = nav
- **Asymmetric timing**: Open slower (350ms), close faster (200-250ms)
- **No rubber-band scrolling**: All ScrollViews use `bounces={false}` + `overScrollMode="never"`

## Impeccable Plugin — Auto-Use Guide
When working on UI tasks, automatically check if any Impeccable skills apply:

| User asks to... | Use these skills |
|-----------------|-----------------|
| Build new screen/component | `impeccable:frontend-design` → `impeccable:normalize` (match design system) |
| Review/improve existing UI | `impeccable:critique` first, then fix with relevant skills below |
| Fix layout/spacing | `impeccable:arrange` |
| Fix typography | `impeccable:typeset` |
| Add color/vibrancy | `impeccable:colorize` |
| Add animations/polish | `impeccable:animate` |
| Make it more exciting | `impeccable:bolder` or `impeccable:overdrive` |
| Simplify/clean up | `impeccable:distill` or `impeccable:quieter` |
| Fix copy/labels/errors | `impeccable:clarify` |
| Improve onboarding/empty states | `impeccable:onboard` |
| Pre-ship quality check | `impeccable:polish` → `impeccable:audit` |
| Harden for production | `impeccable:harden` |
| Optimize performance | `impeccable:optimize` |
| Responsive/multi-device | `impeccable:adapt` |
| Extract reusable patterns | `impeccable:extract` |
| Add delight/personality | `impeccable:delight` |

**Workflow for new UI**: build → `critique` → fix issues → `animate` → `polish`
**Workflow for existing UI**: `critique` → targeted fixes → `polish`

## Design System (`src/constants/theme.ts`)

**CRITICAL: Never hardcode colors, font sizes, spacing, or border radii. Always use tokens.**

### Theme Modes
- `ThemeMode = 'light' | 'dark' | 'system'` -- stored in AsyncStorage + Supabase `profiles.theme`
- `ThemeContext` provides `{ colors, theme, setTheme }` -- resolves system mode via `useColorScheme()`
- `LightColors` mirrors `DarkColors` with inverted semantics (white backgrounds, dark text)
- `LightShadows` provides real shadows for light mode (dark shadows don't work on white backgrounds)

### Colors (`DarkColors` / `LightColors` / `useTheme().colors`)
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
| `breakBlue` | `#60A5FA` | Break timer accent color |
| `shadow` | platform shadow color | Shadow color token (dark/light aware) |
| `overlayDim` | `rgba(0,0,0,0.5)` | Modal overlay background |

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
- **Disabled buttons**: `opacity: 0.4` ONLY -- never change bg color (enforced in grade buttons, credits buy buttons; dead disabled text styles removed from timer, GenerateFlashcardsModal, ChapterItem)
- **Destructive actions (buttons)**: `backgroundColor: colors.red` + `color: colors.primaryText` + `borderRadius: BorderRadius.full`
- **Destructive actions (action sheet)**: `backgroundColor: colors.redDim` + `color: colors.red` + red icon
- **Primary CTA**: `backgroundColor: colors.accent` + `color: colors.accentText` + `borderRadius: BorderRadius.full` + `paddingVertical: Spacing.md` + `Typography.button`
- **AI buttons (full-width)**: `backgroundColor: colors.purple` + `color: #FFFFFF` (always white, NOT `colors.primaryText`) + `borderRadius: BorderRadius.full` + `paddingVertical: Spacing.md` + `Typography.button`
- **ALL CTA buttons MUST use identical sizing**: `paddingVertical: Spacing.md`, `borderRadius: BorderRadius.full`, `Typography.button` — colors vary but dimensions are uniform across auth, AI, and settings screens
- **Credits in button text**: Use brackets format: "Generate with AI (5 credits)", not middot separator
- **AI buttons (chip)**: `backgroundColor: colors.purpleDim` + `borderColor: colors.purple` + `color: colors.purple`
- **Checkboxes**: `colors.green` for completed states, `colors.accent` for selected states
- **Inputs**: `backgroundColor: colors.card2` + `borderRadius: BorderRadius.lg` + left icon in `colors.secondaryText`
- **Sheets**: `backgroundColor: colors.card` + `borderTopLeftRadius/Right: BorderRadius.xxl`
- **Drag handles**: `backgroundColor: colors.border` + `width: 40, height: 4, borderRadius: 2`
- **Score thresholds**: >=80% green, 50-79% orange, <50% red
- **Icon weights**: `fill` for active/primary actions, `regular` for secondary/inactive, `duotone` for empty states, `bold` for navigation arrows. Consistent across the entire app -- do not mix weights arbitrarily.
- **Fire icons**: always `weight="fill"`
- **Placeholder text**: `placeholderTextColor={colors.secondaryText}` everywhere (standardized)
- **Centered dialog pattern**: `Modal` + `TouchableWithoutFeedback` overlay + `Pressable` card + `ScrollView` with `maxHeight: SCREEN_HEIGHT * 0.55`
- **Dialog mini-cards**: `colors.card2` background rows for visual separation without divider lines
- **Outline badge**: `borderWidth: 1, borderColor: colors.border` + `colors.secondaryText` text
- **Settings gear icon**: uses `colors.accentText` + theme shadows
- **Google sign-in button**: `colors.card` background + border outline (no filled bg)
- **Subject icon circle background**: `accent + '30'` (30% opacity hex suffix) -- previously `'1A'` (10%); increased for better visibility in both themes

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
- **Tab transitions**: `animation: 'none'` -- instant tab switches (no sceneStyleInterpolator due to react-navigation #12755 blank screen bug)
- **Tab bar hide**: slide down + fade out (350ms drawer curve), driven by `tabBarTranslateY` shared mutable
- **BottomSheet**: `dismissable` prop, pan gesture on handle zone only (not entire sheet) -- content can scroll freely; handle zone paddingTop: Spacing.smd (12px), paddingBottom: Spacing.sm (8px); sheet paddingHorizontal: Spacing.lg (no top padding)
- **Skeleton loading**: pulse animation (800ms)
- **Progress bars**: fill 350ms ease-out, unfill 250ms ease-out (asymmetric)

## Home Page Layout
- Vertical scroll (no horizontal pager or pagination dots)
- Header: time-based greeting ("Good morning/afternoon/evening") `h1` ExtraBold + streak pill on right (centered vertically)
- Order: Greeting Header -> CalendarStrip -> Weekly Analytics -> Today's Revisions -> Recall+ Banner -> AI Insights
- Analytics come FIRST, then revisions below
- Section titles use `Typography.h2` (24px extraBold), rendered OUTSIDE the card (not inside it)
- CalendarStrip: rounded square cards (border-radius md, card bg), day label overline above, number below; active = accent bg + accentText; today unselected = accent border
- WeeklyAnalyticsCard: single card with revision ring + study time/goal + days active; title ("Weekly Analytics") rendered as `h2` OUTSIDE the card above it
- Today's Revisions: max 3 cards shown inline; "VIEW ALL" opens a bottom sheet modal showing all revisions; each card has icon circle (colored) + bold title + subject overline + checkbox + revision history timeline squares; completed cards dimmed (opacity 0.5)
- AIInsightsCard: purple-themed card below revisions; shows top insight with generate/view-all actions
- Empty state: RocketLaunch icon + "No Revisions Today!" + "Start Learning" CTA

## Safe Area Strategy
- Root layout wraps with `SafeAreaProvider initialMetrics={initialWindowMetrics}` (from `react-native-safe-area-context`)
- ALL tab screens use `useSafeAreaInsets()` hook + `paddingTop: insets.top` -- NOT `SafeAreaView` component
- `SafeAreaView` component has async native measurement causing 1-frame jitter on first mount
- `useSafeAreaInsets` hook reads from React context synchronously (seeded by `initialWindowMetrics`)
- All tabs set `lazy: false` for pre-rendering behind splash screen

## Subject Detail Tabs
- **Tabs**: Chapters | Study | Papers | Insights (4-tab layout)
  - Chapters tab icon: `ListChecks`
  - Study tab icon: `GraduationCap`
  - Papers tab icon: `ClipboardText`
- **Chapter cards**: checkbox + name + confidence badge (outline style: `borderWidth:1, borderColor: colors.border`, `colors.secondaryText` text) + progress bar (color by score threshold: >=80% green, 50-79% orange, <50% red)
- **Study tab**: `StudyTab` component -- shows Flashcards/Learn/Match mode buttons + "By Chapter" drill-down
  - Flashcards: any flashcards -> swipe study mode; pregame screen before starting
  - Learn: requires AI-generated cards with `source === 'ai'` + 3 stored distractors; pregame screen before starting
  - Match: requires 2+ flashcards -> timed grid matching game with personal bests; pregame screen with PB display; dynamic tile sizing based on content length; **max 4 pairs, always 2 columns** (reduced from 6 pairs)
  - All three study modes have pregame screens before starting
  - Chapters collapse to 3 max; "Show all N chapters" opens bottom sheet
  - Match PB displayed on StudyTab per-chapter rows
- **StudyOptionsSheet**: supports optional `cardOrientation` prop + custom `restartLabel` text
- **SortingCounters**: taller pills for better visibility
- **SwipeableCard**: only "Tap to flip" text centered on card face; cards positioned further down
- **Auto time tracking**: all three study modes (Flashcards, Learn, Match) automatically save a `TimerSession` when the study session completes
- **Confidence deletion**: confidence rating is deleted when a chapter is unchecked (topicals_completed toggled off)
- **FlashcardList header**: single `+` button opens action sheet with three options -- Add (manual), Import CSV, Generate with AI (purple). Back button removed; chapter name centered.
- **Plus buttons**: use `colors.card2` background + `borderWidth: 1, borderColor: colors.border` for visibility in both light and dark themes.

## Past Papers Tab
- **Performance Overview** header: average score, score label (EXCELLENT >=80% / SOLID 60-79% / FAIR 40-59% / REVIEW <40%), notes count
- Difficult chapter chips: outline style (`borderWidth: 1, borderColor: colors.border`, `colors.secondaryText` text)
- Score colors follow standard thresholds: >=80% green, 50-79% orange, <50% red
- **PastPaperItem card**: larger padding (`Spacing.lg`), `BorderRadius.xl`, no divider line on action row. Delete confirmation messages explicitly mention what gets deleted (e.g. "This will delete the paper and all its notes").
- **Delete dialogs**: no red filled button. Destructive action shown as bold red text only (iOS style). Confirmation messages name the entity being deleted.

## Subjects Tab
- Compact row cards: icon circle + subject name + time logged + progress ring (shows % and completed/total fraction inside) + chevron

## Subject Modals (Add/Edit)
- AddSubjectModal and ManageSubjectModal layout: title (h3) at top -> compact 40px preview row (icon circle + live name) -> form fields
- Old large centered preview circle removed
- Manage subjects: single header, no duplicate back buttons per step

## Tab Navigation
- **Route order**: 0=(home), 1=(subjects), 2=(timer), 3=settings
- **Tab switching**: `CommonActions.reset` targeted at each tab's nested stack key -- resets ALL tabs to root instantly (no animation). Previous `popToTop()` approach caused visible stack-unwinding animation.
- **Same-tab press**: resets to root via `CommonActions.reset`
- **No animation**: `animation: 'none'` prevents blank screen bug (react-navigation/react-navigation#12755)
- **Settings animation**: `slide_from_right` for sub-screens, `animation: 'none'` on settings index
- **Study mode**: tab bar hidden when on `study-flashcards`, `study-learn`, or `study-match` screens

## Onboarding
- **11 steps** (restructured — personal questions first, then functional setup):
  - step1-feeling = exam feelings (emoji pills)
  - step2-struggles = study struggles (multi-select + Other)
  - step3-motivation = why do you want to do well (single-select + Other)
  - step4-success = what does success look like (single-select + Other)
  - step5-revision = how do you usually revise (multi-select + Other)
  - step6-boards = board accordion (Cambridge expanded, tiers as pills)
  - step7-subjects = subject wrap chips with search
  - step8-setup = timezone + weekly study goal (combined)
  - step9-summary = personalized study plan summary
  - step10-paywall = Recall+ soft paywall (skippable via "Start free")
  - step11-complete = completion with personal data persistence
- **OnboardingProgressBar**: single continuous bar (no segments/labels), persistent across all onboarding steps in onboarding/_layout.tsx; replaces old `StepProgressBar`
- **OnboardingScreenWrapper**: shared wrapper component (back chevron + progress bar top row, headline, continue button, skip link)
- **OnboardingChip**: reusable pill component, also used in settings/manage-subjects
- **Personal fields**: stored in profiles: `exam_feeling`, `study_struggles`, `study_motivation`, `success_goal`, `revision_methods` (all feel-good only, no analytics)
- **Screens 2-5**: have "Other" option with text input
- **Screens 1-5**: have Skip link
- **`themeMode` removed from OnboardingContext**: theme picker only available in settings/customization
- **Weekly goal**: saved to `profiles.weekly_goal_hours` (default 10), configurable via onboarding step8 and settings/customization screen
- **Timezone step**: uses full IANA timezone list (~440 entries) from `src/constants/timezones.ts`; shared between onboarding step8 and `settings/timezone.tsx`; `getGMTOffset()` helper formats offsets

## Account Screen
- Centered avatar display
- Sign out button (standalone)
- Delete account button uses `redDim` background + `red` text

## Customization Screen (`settings/customization.tsx`)
- Theme picker: Light / Dark / System radio options
- Weekly study goal: +/- stepper with debounced save to Supabase
- Accessible from settings (theme picker removed from onboarding)

## Timezone Screen (`settings/timezone.tsx`)
- Separate settings screen for timezone selection (not bundled into customization)
- Full IANA timezone list (~440) from `src/constants/timezones.ts`
- `getGMTOffset()` helper used for display labels
- Same timezone list shared with onboarding step8-setup

## Hardcoded Colors
- All 58 previously hardcoded colors replaced with theme tokens across the entire codebase

## AI Flashcard Generation
- **Edge Function**: `supabase/functions/generate-flashcards/index.ts` -- Deno, proxies OpenAI Responses API
- **Deploy**: `npx supabase functions deploy generate-flashcards --no-verify-jwt`
- **Prompt**: generates cards ONLY from provided content, never from chapter/subject name alone; generates 3 distractors per card for Learn mode
- **Credits**: `profiles.ai_credits` -- 1 credit per flashcard generation (after free tier exhausted); deducted atomically before Claude call, refunded on failure
- **Free tier (flashcards)**: 5 free credits per calendar month; **Recall+ tier**: 40/month; tracked in `ai_generations` table
- **Security**: input length caps, prompt injection prevention, log failure = hard error
- **Modal**: `GenerateFlashcardsModal` -- text/PDF tabs -> skeleton -> review -> bulk save

## AI Insights
- **Edge Function**: `supabase/functions/generate-ai-insights/index.ts` -- Deno, proxies OpenAI Responses API
- **Deploy**: `npx supabase functions deploy generate-ai-insights --no-verify-jwt`
- **Cost**: 2 credits per generation; **Free tier**: uses monthly credits (5/month); **Recall+ tier**: 4/week; tracked via `credits_spent` in `user_ai_insights`
- **Caching**: results stored in `user_ai_insights` table with SHA-256 data hash; cached for 7 days; identical data returns cached result (no credit charge)
- **Data pipeline**: `insightDataAggregator.ts` (pure function) -> `aiInsightsService.ts` (Edge Function client) -> `useAIInsights.ts` (hook) -> `ai-insights.tsx` (screen)
- **Minimum data**: requires 1+ subject with 1+ chapter AND (5+ flashcards OR 1+ past paper OR 1+ timer hour)
- **Types**: `src/types/aiInsights.ts` -- AIInsight with category, priority, highlight, visual (progress_bar/bar_chart/stat_row), action uses `action_key` system (17 keys mapped to routes in `ACTION_KEY_MAP` in `ai-insights.tsx`); Haiku outputs `action_key` + optional `subject_id`, client resolves to route + label; supports backward compat with old `target/params/label` format
- **Screen**: `ai-insights.tsx` -- dashboard with weekly study hours ring, insight rows with category icons, bottom sheet modals for detail view
- **Home card**: `AIInsightsCard` -- purple-themed card on home showing top insight with generate/view-all actions
- **`has_insights` field**: stored as `profiles.has_insights` boolean; controls whether advanced insights features are visible
- **Action system**: `action_key` based (17 keys); `ACTION_KEY_MAP` in `ai-insights.tsx` resolves each key to a route + label; supports backward compat with old `target/params/label` format

## Credits & Subscription System
- **Storage**: `profiles.ai_credits` (integer column in Supabase `profiles` table)
- **Purchase**: RevenueCat ENABLED; entitlement ID: `recall_plus`; product IDs: `recall_plus_weekly` (weekly subscription), `recall_plus_monthly` (monthly subscription), `recall_50_credits` ($1.99, 50 credits), `recall_100_credits` ($2.99, 100 credits); yearly subscription REMOVED. Packages in the `recall` offering: `$rc_weekly`, `$rc_monthly`, `$rc_custom_credits_50`, `$rc_custom_credits_100`. Both weekly and monthly products attach to the same `recall_plus` entitlement — purchasing either flips `isPro = true` with identical feature access. Final prices set in App Store Connect / Play Console.
- **Paywall**: `RevenueCatUI.presentPaywallIfNeeded` available for contextual upsell
- **Free tier**: 5 credits per calendar month (shared between flashcards and insights)
- **Flashcard generation cost**: 1 credit per generation
- **Insight generation cost**: 2 credits per generation
- **Recall+ tier (flashcards)**: 40 generations per calendar month
- **Recall+ tier (insights)**: 4 generations per week
- **Credit deduction (flashcards)**: 1 credit per generation; atomic `UPDATE profiles SET ai_credits = ai_credits - 1 WHERE ai_credits > 0` with `.gt()` guard
- **Credit deduction (insights)**: 2 credits per generation; atomic `UPDATE profiles SET ai_credits = available - 2 WHERE ai_credits >= 2` with `.gte()` guard
- **Refund on failure**: Edge Functions refund credits if OpenAI API fails, response is malformed, or DB insert fails; refund is read-then-write (non-atomic -- known H4 security issue)
- **SubscriptionContext**: exposes `aiCredits`, `hasInsights`, `freeGenerationsUsed`, `freeGenerationsRemaining`, `offering`, `isRevenueCatReady`, `purchasePackage`, `presentPaywall`, `purchaseCredits`, `purchaseInsights`, `restorePurchases`, `refreshCredits`
- **No `isPro` / `isAdFree`**: these concepts do not exist in the current codebase; the subscription model is credit-based + Recall+ monthly subscription

## Known Security Issues (from audit 2026-03-18, updated 2026-03-23)
- **H2**: ~~Edge Functions return debug fields~~ -- FIXED (removed)
- **H3**: ~~JWT decoded client-side~~ -- FIXED (uses post-`setSession` data)
- **H4**: Credit deduction narrowed (fresh read before write + `.gt()` guard) but not fully atomic -- true atomic RPC ideal
- **M1**: ~~`aiService.ts` debug logs~~ -- FIXED (removed)
- **M3**: ~~Firestore import no size limits~~ -- FIXED (`MAX_SUBJECTS` guard added)
- **RevenueCat**: ENABLED with test key; switch to production keys before Play Store release

### Security Fixes Applied (2026-03-23)
- **RLS trigger**: `supabase/migrations/20260323_restrict_pro_columns.sql` — `BEFORE UPDATE` trigger on `profiles` silently reverts client `is_pro`/`pro_expires_at` writes. Only `service_role` can modify.
- **Auth guards**: `updateFlashcard`, `deleteFlashcard`, `updateChapter`, `deletePastPaper` check `supabase.auth.getUser()` before mutations
- **UUID validation**: `imageUploadService.ts` validates userId/flashcardId are UUIDs before constructing storage paths
- **Fetch timeouts**: `aiService.ts` and `aiInsightsService.ts` use 60s `AbortController` timeout
- **Response validation**: Both AI services validate `Array.isArray(data.cards/insights)` before use
- **Sentry logging**: `SubscriptionContext.tsx` reports errors to Sentry on all purchase/sync/profile paths
- **Debounce**: `useDebouncePress` hook (default 400ms) applied to all action buttons across 28 files
- **Export try-catch**: `dataTransferService.exportAllData` wrapped in error handling
- **Theme flashing**: `Appearance.setColorScheme()` uses ref guard to prevent feedback loop with `useColorScheme()`

## Supabase Patterns
- Bulk fetches: parallel `Promise.all`, merge by ID in JS
- All queries in `supabaseService.ts` -- never query directly in components
- Optimistic updates: `cacheUpdate(key, updaterFn)` before network confirms
- Flashcard cache invalidation: `cacheInvalidate` runs for ALL studied chapter IDs after flashcard study save (not just one)
- Confidence data: loaded on subject mount (not gated to insights tab), passed from subject detail -> ChapterList -> ChapterItem as prop

## Auth Patterns

### Routing Rules (`_layout.tsx`)
- `pendingOAuthFlow=true` + on `+not-found` or outside auth → redirect to `/(auth)/auth`
- `pendingOAuthFlow=true` + in auth group → block routing (let auth screen handle it)
- No session + not in auth → auth screen
- Session + !onboarded + not already on onboarding routes → `/(auth)/onboarding/name` (resume questionnaire; persisted session survives app kill)
- Session + onboarded + not in tabs → tabs
- **NEVER sign out from the routing effect** — only the auth screen and delete account should call signOut. Calling signOut from routing causes race conditions with active OAuth flows.

### Google OAuth Deep Link Corruption (Critical)
- Google OAuth callback (`studytrackerapp://google-auth#...`) corrupts Expo Router navigation state, landing on `+not-found`
- **Solution**: `pendingGoogleUser` stored in AuthContext (not local useState) — survives component unmount/remount when router state corrupts
- On remount, `useEffect` reads `pendingGoogleUser` from AuthContext → restores state ④
- During `pendingOAuthFlow`, routing detects `+not-found` or !inAuthGroup → redirects back to `/(auth)/auth`

### Unified Auth Screen (`auth.tsx`)
- Single screen with `AuthState` state machine (`initial | signIn | signUp | googleNewUser`)
- Email entered → `checkEmailExists` RPC → animates to ② (sign-in) or ③ (sign-up)
- Google OAuth → existing user → tabs, new user → ④ (confirmation + ToS)
- `pendingGoogleUser` in AuthContext (not local state) — survives deep link remounts
- "← Start over": returns to ① from any state. From ④, signs out Google session first.

### Existing User Detection
- `signInWithGoogle()` checks `profile.onboarded === true` ONLY — no subject count fallback
- A user who completed onboarding with 0 subjects is still an existing user

### Onboarded Flag
- `profiles.onboarded` is the single source of truth
- `setOnboarded(true)` called in `step11-complete.tsx` handleGoHome BEFORE `router.replace('/(tabs)')`
- `fetchProfile` always trusts the server value — no guard preventing false from overwriting true
- Per-user SecureStorage cache: `auth_onboarded.{userId}` — prevents cross-account pollution after delete + re-sign-up

### Auth Listener Stability
- `onAuthStateChange` useEffect in AuthContext must have STABLE dependencies
- `cacheOnboarded` uses `useRef` for userId (not `user` in deps) to stay stable
- If deps change → effect re-runs → new subscription → `INITIAL_SESSION` fires → infinite loop

### Other Auth Patterns
- **Email sign-up**: after ToS, `signUp()` runs before leaving `auth.tsx` (session persists); onboarding answers stay in-memory until step11 writes them — `step11-complete` still calls `signUp()` only if there is **no session** (older builds / interrupted flows)
- **Google sign-up step11**: already authenticated → skip `signUp()`, just call `completeOnboarding()`
- **Legal screens**: separate Terms and Privacy screens in both `(auth)/` and `settings/`
- Session storage: chunked `expo-secure-store` adapter (>1800 bytes split)
- Input focus state: accent border at 30% opacity

## SecureStorage Key Rules
- `expo-secure-store` only allows alphanumeric, `.`, `-`, `_` in keys — NO colons `:`
- Per-user keys use dot separator: `auth_onboarded.{userId}`, `match-best.{subjectId}`, `ai_insights_local_cache.{userId}`
- Global keys: `theme_mode`, `revision_purge_week`, `homeData_cache`, `upsell_*`

## Development Process (MANDATORY)
- **After every feature, bug fix batch, or planning session** → automatically update CLAUDE.md with relevant context
- After any architectural change → update the relevant section
- After any new routing rule, auth pattern, or provider change → update CLAUDE.md immediately
- Do NOT wait for the user to ask — update proactively as part of the task completion
- Keep entries concise — one line per concept, no verbose explanations

## Build & Deploy
- **Version bumping**: After every batch of changes, bump `version` in `app.json` (e.g. "1.0.0" → "1.0.1"). EAS auto-increments `versionCode` for Android. The version shows in Settings as "Recall v{version}".
- **Subscription provider**: `SubscriptionProvider` lives in root `app/_layout.tsx` inside `AuthProvider`, so both onboarding paywall and tabs share one RevenueCat state.
- **Expo Go**: works for email auth, UI dev. Google OAuth and RevenueCat do NOT work in Expo Go.
- **RevenueCat**: Enabled with test key. Switch to production key before Play Store release.
- **Sentry plugin**: Removed from `app.json` plugins — JS-side `Sentry.init()` still captures errors. Re-add with auth token for source map uploads later.
- **`.easignore`**: Excludes .vscode/, .claude/, .superpowers/, .git/, docs/, e2e/, test data from EAS builds
- **Production AAB**: `eas build --platform android --profile production` — `SENTRY_DISABLE_AUTO_UPLOAD=true` in eas.json env
- **Preview APK**: `eas build --platform android --profile preview`
- **Edge Functions**: `npx supabase functions deploy generate-flashcards --no-verify-jwt` / `npx supabase functions deploy generate-ai-insights --no-verify-jwt`
- **Secrets**: `npx supabase secrets set OPENAI_API_KEY=sk-proj-...`
- **Unused blur packages removed**: `@react-native-community/blur` and `@sbaiahmed1/react-native-blur` — both defined `attr/blurRadius` causing Android resource merge conflict. App uses `expo-blur`.
