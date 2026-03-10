# Bug Hunter Memory — Study Tracker App

## Project Structure
- React Native (Expo) app at project root `/Users/zaheemnazoordeen/study-tracker/study-tracker-app/`
- App uses Expo Router with file-based routing in `app/` directory
- Services in `src/services/`, components in `src/components/`, types in `src/types/`
- Uses Supabase for backend, RevenueCat for IAP, Google Mobile Ads for ads
- Pre-existing TS errors in `app/(tabs)/_layout.tsx:15` (sceneStyle) and `app/_layout.tsx:79` (route type) — not regressions

## Common Bug Patterns
- **UTC date formatting** (FIXED 2026-03-02): `toISOString().split('T')[0]` returns UTC date, not local. Use `formatLocalDate()` / `todayLocal()` from `src/lib/dates.ts` instead. All 11 occurrences fixed.
- **Module-level singleton state** (e.g., adService.ts): Event listeners on module-level objects are never cleaned up. Always provide cleanup/teardown functions.
- **Stale closure values in async handlers**: React state read in a callback may be stale by the time an async operation completes. Return values from async functions instead.
- **SDK re-initialization**: SDKs like RevenueCat should only be `configure()`d once. Use `logIn`/`logOut` for user switching.
- **Import with missing data** (FIXED 2026-03-02): dataTransferService import now skips study sessions when subject has no chapters.
- **Conditional hook-like calls** (FIXED 2026-03-08): Functions prefixed with `use` called conditionally trigger rules-of-hooks linter. Rename to `get*` if plain functions.
- **Insight streak milestone over-triggering** (FIXED 2026-03-08): `streak >= 30` caused daily triggers; now uses explicit milestone values only.
- **Unhandled actionType in InsightCard onPress** (FIXED 2026-03-08): `show_revisions` was tappable but had no handler in home screen.

## Shared Utilities
- `src/lib/dates.ts` — `formatLocalDate(d)` and `todayLocal()` for timezone-safe date formatting
- `src/lib/dataCache.ts` — in-memory SWR cache with event system for cross-screen sync
- `src/lib/crossSubjectInsights.ts` — pure-function insights engine, 12 generators, ranking + rotation

## Monetization Architecture
- Ads: `adService.ts` — module-level InterstitialAd singleton, shown every 5th navigation
- IAP: `SubscriptionContext.tsx` — RevenueCat wrapper, `is_ad_free` synced to Supabase profiles

## Fragile Areas
- `adService.ts`: Module-level mutable state — careful with HMR/StrictMode double-invocations
- `SubscriptionContext.tsx`: useEffect depends on `[user, checkEntitlements]` — verify SDK only configured once via `configuredRef`
- `dataTransferService.ts`: Import process does serial inserts with retries; edge cases around empty data arrays
- `crossSubjectInsights.ts`: Rotation only tracks last-shown insight ID; persistent critical insights won't rotate after 6h penalty expires
- `bootPreloader.ts`: Duplicate groupBy computation in network-fetch path (lines 127-162) — works but wasteful
- `supabaseService.ts fetchAllPastPapers`: `.in()` with large arrays could exceed URL length limits for power users
