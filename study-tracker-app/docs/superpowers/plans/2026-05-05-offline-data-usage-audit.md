# Recall poor-network and data-usage audit

Date: 2026-05-05

## Trigger

A user reported that Recall was the only study app they tested in a forest with weak signal that could not launch at all. Treat this as a product-quality issue, not an edge case: a revision app must open when students are commuting, travelling, in school buildings, or away from reliable Wi-Fi.

## Product stance

Recall should be **offline-first for previously loaded study content** and **network-enhanced for sync, AI, images, purchases, and auth changes**.

Critical UX decisions:

- Never block app launch on a best-effort refresh. A stale dashboard is better than a blank guard screen.
- Prefer cached local content immediately, then reconcile silently when the network comes back.
- Be honest when an action needs internet, but do not punish passive browsing/studying because unrelated network calls fail.
- Do not add aggressive spinners. Use cached content, subtle banners, disabled internet-only actions, and retry affordances.
- Avoid periodic background requests unless they directly unlock user value.

## Current sweep findings

| Area | What exists today | Risk | Decision |
| --- | --- | --- | --- |
| Auth profile gate | `AuthContext` restores cached onboarding status before syncing the profile. | Good, but first launch after login still depends on network. | Keep the cache-first pattern; add bounded timeouts around profile sync if launch complaints continue. |
| Root launch guard | `RootNavigator` renders a blank background while auth/theme/routing guards resolve. | If a dependency never resolves, users perceive “the app will not launch.” | Keep the native-splash/blank guard only for truly required auth/theme work; data refreshes must not participate. |
| Subjects startup | `SubjectsContext` had a `subjects_cache` write path but did not restore it before fetching from Supabase. | Home and boot refresh could wait on `fetchSubjects()` during weak network, making the app feel stuck. | Fixed now: restore a user-scoped subject cache first and unblock after a short stall even with no cache. |
| Boot data | `BootContext` restores `boot_result_cache` and then runs `preloadAllSubjectData(subjects, true)` in the background. | Good architecture, but it depends on subjects becoming available first. | Keep; the subject-cache fix makes this cache path reachable offline. |
| Boot RPC | `fetchBootData()` centralizes chapters, study sessions, timer sessions, flashcard counts, and profile into one RPC. | Good for round-trip count; payload can still grow with user history. | Keep one RPC, but trim selected fields/server payload next. |
| Revision cleanup | Old revisions are stripped locally and purged weekly. | Good for payload control, but the purge itself can generate update traffic after boot. | Keep, but run only after fresh network confirms and consider server-side scheduled cleanup later. |
| Flashcards | Subject study screens fetch flashcards on demand; boot only fetches counts. | Good launch tradeoff; avoids downloading all flashcards every start. | Keep; add per-subject durable caches for last-opened decks later. |
| Images | Flashcard images use private storage signed URLs. | Signed URL refreshes and full image uploads/downloads can be expensive on mobile data. | Add image compression/size caps before upload; cache thumbnails; refresh URLs lazily only when visible. |
| AI generation/insights | Edge functions are explicit actions or subscriber refreshes; insights also use a local cache. | Heavy requests should never run automatically on weak connections. | Gate AI auto-refresh behind good connectivity and user intent; queue or defer on poor network. |
| Network banner | `NetworkProvider` uses NetInfo plus reachability checks and shows a top banner. | Useful feedback, but connectivity checks must stay tiny and not become background churn. | Keep banner; audit poll frequency and use platform reachability where possible. |
| Purchases | RevenueCat is initialized in subscription context and product screens refresh state. | Store/purchase calls can be slow and data-heavy on launch if done globally. | Avoid blocking launch on purchases; fetch offerings only when paywall/credits UI is opened. |
| Import/export | JSON import/export is user-initiated and can touch many rows. | Not a launch risk, but can spike data usage. | Keep explicit; show “requires internet” and progress/error states. |

## Changes made in this pass

1. `SubjectsContext` now persists subjects with a `userId` tag instead of an unscoped array.
2. On signed-in startup, it reads the cache before waiting for Supabase.
3. If the cache is missing and the network stalls, it unblocks after 2.5 seconds so the app can render an offline/empty shell instead of looking dead.
4. The network fetch still runs in the background and replaces the cache when it succeeds.
5. Legacy unscoped subject caches are deliberately ignored to avoid briefly showing data from another account.

## Prioritized implementation plan

### P0 — Make launch resilient

- Add timeouts to all startup-only Supabase calls (`fetchProfile`, `fetchSubjects`, `fetchBootData`) so no request can hold first paint indefinitely.
- Ensure every provider has one of these states: `cache hit`, `bounded no-cache fallback`, or `explicit internet-required screen`.
- Replace blank launch guards with recoverable offline states wherever possible.
- Test with airplane mode, 2G/3G throttling, DNS failure, and packet loss.

### P1 — Reduce repeated mobile data

- Add a small network instrumentation wrapper for Supabase/Edge Function calls in development builds: endpoint name, payload estimate, duration, success/failure, and whether it ran during startup.
- Create a “startup budget” and fail development checks if new launch requests are added without justification.
- Trim boot RPC columns to only display-required fields. Avoid `select('*')` for boot paths.
- Cache last-opened flashcard decks and study plans durably so study flows can continue offline.

### P2 — Make sync offline-first

- Introduce an offline mutation queue for common actions: toggle revision, timer session save, confidence updates, and simple flashcard edits.
- Optimistically update local cache immediately, mark pending items subtly, and sync when connectivity returns.
- Resolve conflicts with last-write-wins for low-risk study metadata; use explicit conflict UI only for destructive edits.

### P3 — Trim heavy media and AI usage

- Compress flashcard images before upload, enforce maximum pixel dimensions, and store thumbnails separately from originals.
- Lazy-refresh signed URLs only when an image row is visible.
- Disable automatic AI insight refresh on poor connectivity; show cached insights with a “refresh when online” action.
- Make AI generation and PDF/image imports explicit internet/data-cost moments.

### P4 — Product polish for poor connection

- Add copy that says “Showing saved data” when the app is offline but usable.
- Change internet-only buttons to disabled states with concise reasons, not surprise errors after a long wait.
- Add a manual “Retry sync” action from the network banner or settings.
- Add a low-data mode toggle if instrumentation shows expensive optional refreshes.

## Acceptance checklist

- A previously opened account reaches the home tab in airplane mode without a permanent blank screen.
- A logged-in user with cached subjects sees saved subjects and cached boot data without waiting for Supabase.
- A logged-in user with no cache still reaches a recoverable offline shell within roughly 2.5 seconds.
- No AI, purchase offering, media URL refresh, or import/export request runs automatically during cold launch unless the user opens that feature.
- Startup network calls are documented and measured before adding new ones.
