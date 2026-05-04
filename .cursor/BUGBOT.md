# Recall Study Tracker — Bugbot priorities

Treat this Expo / React Native app + Supabase backend as privacy-sensitive student data.

## Auth & onboarding (critical)

- **Email sign-up** runs `supabase.auth.signUp` before onboarding; onboarding completes with `completeOnboarding` and `profiles.onboarded`.
- Watch for mismatches between **session present** vs **`profiles.onboarded`**, and root routing in `app/_layout.tsx` (`session && !onboarded` → resume onboarding — do not regress to trapping users on `/auth`).
- **`check_email_exists` RPC**: must remain callable anonymously or the “Continue” flow breaks for logged-out users; confirm grants/security definer if auth flow changes.
- **Email confirmation**: if `signUp` returns user but `session` is null, the user **cannot** call authenticated APIs until verified — flag any UX that silently continues onboarding without a session.
- **OAuth / Google**: `pendingOAuthFlow` and routing guards are easy to regress; preserve comments about never calling `signOut` from passive routing effects.

## Supabase

- Profiles row vs `auth.users`; triggers that create/update `profiles` on signup.
- **RLS** on `profiles`, `subjects`, `chapters`: client updates must remain valid after schema changes.

## RN / UX

- **Secure storage / cache clear** on auth events (`AuthContext`) — unintended `SecureStorage.clear` scope can wipe per-user caches at the wrong time.
- **Metro `require()`** for local assets — prefer paths Metro resolves reliably (relative `require` for images bundled in Components).

When reviewing PRs without auth file changes: still sanity-check signup/sign-in/session routing if `AuthContext.tsx`, `_layout.tsx`, `auth.tsx`, `supabaseService.ts`, or migrations touch auth tables.
