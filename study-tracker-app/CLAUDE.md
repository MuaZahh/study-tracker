# Study Tracker App — Claude Context

## Stack
Expo 54 / React Native 0.81 / TypeScript 5.9 / Supabase

## Key Commands
- `cd study-tracker-app && npx tsc --noEmit` — type-check (run after every significant change)
- `npm run start` — Expo dev server

## Architecture

### Data Flow (Boot)
`bootPreloader.ts` runs once after auth → parallel Supabase bulk-fetches → populates `dataCache.ts` per-subject → `BootContext.tsx` exposes `{ bootReady, bootData, reboot }` → screens consume via `useBootContext()`

### Key Modules
- `src/lib/bootPreloader.ts` — centralized data fetch, computes `CrossSubjectInsight[]` via `crossSubjectInsights.ts`
- `src/lib/crossSubjectInsights.ts` — pure function module (no React), data-in/insights-out, 12 insight generators
- `src/lib/BootContext.tsx` — React context wrapping boot state
- `src/lib/dataCache.ts` — per-subject in-memory cache (chapters, sessions, papers, revisions)
- `src/services/supabaseService.ts` — all Supabase queries; bulk-fetch methods use parallel `Promise.all`

## Style Patterns

### Theming
- `createStyles = (colors: ThemeColors) => StyleSheet.create({...})` — always use this factory
- Import from `src/constants/theme.ts`: `Typography` (scale), `FontFamily` (weights), `Spacing`
- Import from `src/constants/responsive.ts`: `sw()`, `sh()`, `ms(size, factor)` for responsive values

### Typography Scale
`display(48)` · `h1(32)` · `h2(24)` · `h3(18)` · `bodyLead(16)` · `body(15)` · `bodySmall(14)` · `caption(13)` · `captionSmall(12)` · `overline(11)`

### Section Headers
Use `Typography.overline` + `color: colors.gray` + uppercase text (matches settings index pattern)

### Card Titles (inside cards)
Use `Typography.bodySmall` + `fontFamily: FontFamily.semiBold` (14px SemiBold)

## Supabase Patterns
- Bulk fetches: run sub-queries in parallel with `Promise.all`, merge by ID in JS
- All queries go in `supabaseService.ts`; never query Supabase directly in components

## Insight Rotation
`AsyncStorage` key `insight_rotation_state` tracks last-shown timestamps to prevent same insight repeating
