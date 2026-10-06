# Unified Auth Screen Design

**Date:** 2026-03-25
**Status:** Approved

## Overview

Replace the two separate auth screens (`sign-in.tsx` + `sign-up.tsx`) with a single unified auth screen that uses animated state transitions. The screen has 4 states, all rendered on one route with no router navigation between them.

## Screen States

### ① Initial
- "Recall" brand title + subtitle "Sign in or create an account"
- EMAIL field (editable, auto-focused on mount)
- **Continue** button (white accent)
- Google icon button (just the "G" logo, 52×52, `colors.card` bg + `colors.border` outline, `BorderRadius.md`; `accessibilityLabel="Continue with Google"`)
- Terms of Service · Privacy Policy tappable links at bottom
- By tapping Continue or Google, the user implicitly agrees to Terms & Privacy (matching the pattern of major apps — ToS links are visible, explicit checkbox only required at sign-up)

### ② Sign In (existing email)
- Subtitle changes to "Welcome back"
- EMAIL field locked (`editable={false}`, `opacity: 0.6`)
- PASSWORD field (slides in via animation, auto-focused; includes eye/eye-slash toggle for show/hide password)
- **Sign In** button
- Google icon button (same as ①)
- "← Start over" link — positioned below Google button with `marginTop: Spacing.xl` (visually separated from form)

### ③ Email Sign Up (new email)
- Subtitle changes to "Create your account"
- EMAIL field locked (`editable={false}`, `opacity: 0.6`)
- FULL NAME field (auto-focused on entry)
- PASSWORD field + hint text ("8+ chars, 1 uppercase, 1 number") + eye/eye-slash toggle
- ToS checkbox: "I agree to Terms & Privacy Policy" (Terms and Privacy are tappable links)
- **Continue to Setup** button (disabled at `opacity: 0.4` until ToS checked AND all fields valid)
- Google icon button
- "← Start over" link (same position as ②)

### ④ Google New User
- Subtitle changes to "Confirm your details"
- Google profile card: `colors.card` bg, `BorderRadius.lg`, `Spacing.md` padding. Shows Google avatar (or `User` icon fallback if no photo), full name (bold), email (secondary text). Uses existing `GoogleLogo` SVG component.
- ToS checkbox: "I agree to Terms & Privacy Policy"
- **Continue to Setup** button (disabled until ToS checked)
- "← Start over" link (signs out Google session first, returns to ①)

## State Machine

```typescript
type AuthState = 'initial' | 'signIn' | 'signUp' | 'googleNewUser';
```

All transitions happen via `setAuthState(newState)`. Fields appear/disappear via Reanimated `entering`/`exiting` layout animations. No router navigation between states.

## Transitions

| Action | From | To | Animation | Notes |
|--------|------|----|-----------|-------|
| Continue (email exists) | ① | ② | Email dims (animated opacity 1→0.6, 200ms), password slides in (`SlideInDown` 300ms ease-out), subtitle cross-fades | Email field becomes `editable={false}`, password auto-focused |
| Continue (email new) | ① | ③ | Email dims, name + password + ToS slide in (`SlideInDown` 300ms ease-out staggered 50ms each), subtitle cross-fades | Name field auto-focused |
| Google OAuth (existing user) | any | → Home | Direct route to tabs | `setPendingOAuthFlow(false)`, AuthContext routing takes over |
| Google OAuth (new user) | any | ④ | Profile card + ToS slide in (`SlideInDown` 300ms) | Keep Google session alive — needed for onboarding |
| Google OAuth error | any | stay | Alert: "Google sign-in failed. Please try again." | Form state preserved, stay on current state |
| Google OAuth cancelled | any | stay | No change | Release `pendingOAuthFlow` lock |
| "← Start over" | ②③ | ① | Extra fields slide out (`SlideOutDown` 200ms), email unfades (opacity 0.6→1, 200ms), subtitle resets | Clears password, name, ToS. Email preserved. Lockout timer reset. |
| "← Start over" | ④ | ① | Same slide out | Signs out Google session first via `signOut()`, then resets all fields |
| Sign In success | ② | → Home | Route to tabs | |
| Continue to Setup (email) | ③ | → Onboarding | Calls `onboardingContext.reset()`, stores `{ credentials: { email, password, fullName }, isGoogleAuth: false }` in OnboardingContext, routes to step 1 | Actual `signUp()` happens at step 4 completion |
| Continue to Setup (Google) | ④ | → Onboarding | Calls `onboardingContext.reset()`, stores `{ isGoogleAuth: true }` in OnboardingContext, routes to step 1 | Google session already active |

## Email Check Flow

1. User enters email and taps **Continue**
2. Validate email format client-side (inline error with red border if invalid)
3. Disable Continue button + email field + Google button. Show spinner on Continue button.
4. Call `checkEmailExists` RPC (~500ms)
5. If exists → transition to ② Sign In
6. If not exists → transition to ③ Email Sign Up
7. If network error → alert "Check your connection", re-enable all inputs, stay on ①
8. If unexpected RPC error → alert "Something went wrong. Please try again.", stay on ①

## Google OAuth Flow

1. User taps Google icon button (available in states ①②③, hidden in ④ since user is already in Google flow)
2. `setPendingOAuthFlow(true)` — block auto-routing
3. Disable Google button (show spinner). Email form state is preserved.
4. Call `signInWithGoogle()`
5. If cancelled → `setPendingOAuthFlow(false)`, re-enable Google button, stay on current state
6. If existing user (onboarded) → `setPendingOAuthFlow(false)`, AuthContext routes to tabs
7. If new user → keep Google session alive (do NOT sign out), transition to ④. This is a **behavioral change** from the old sign-in.tsx which signed out and showed an alert. The unified screen keeps the session because we need it for onboarding.
8. If error → `setPendingOAuthFlow(false)`, alert "Google sign-in failed. Please try again.", stay on current state

**Note on Google from state ②:** If the user entered an email, got to ② (sign-in), then taps Google and signs in with a _different_ Google account — that's fine. The Google identity takes over. The email they typed is irrelevant once OAuth succeeds. If OAuth returns existing user → Home. If new user → ④.

## Edge Cases

| Scenario | Handling |
|----------|----------|
| Empty email → Continue | Inline validation: red border + "Enter your email" |
| Invalid email format → Continue | Inline validation: red border + "Enter a valid email" |
| Network down during email check | Alert: "Check your connection". Re-enable inputs. Stay on ①. |
| RPC error during email check | Alert: "Something went wrong. Please try again." Stay on ①. |
| ② Wrong password (5x) | 30s lockout: Sign In button disabled, shows "Try again in Ns" with countdown. Google still works. "← Start over" still works. |
| ② "← Start over" while locked out | Returns to ①. Lockout timer is reset (fresh start). |
| ③ Sign up → "already registered" | Alert: "This email is already registered." with "Sign In Instead" button → transitions to ② keeping email, clearing name/password/ToS |
| ③ Password too weak | Green check only appears when all 3 rules pass. Inline hint shows rules. Submit-time server validation as fallback. |
| ③ ToS not checked → submit | Button disabled at opacity 0.4. Cannot submit. |
| ④ "← Start over" | Signs out Google session via `signOut()`, clears all state, returns to ①. |
| ④ ToS not checked | Button disabled at opacity 0.4. |
| Google on ② or ③ | Starts OAuth normally. Form state preserved if cancelled. If OAuth succeeds, it overrides the email flow. |
| App killed in ②③④ | Returns to ① on next open. No partial state persisted (all state is in-memory React state). |
| Deep link from OAuth corrupts router | Single screen = no router state to corrupt. `pendingOAuthFlow` gate still works. This was a major bug driver with the two-screen approach. |

## Layout Details

- `KeyboardAwareScrollView` from `react-native-keyboard-controller` (same package as existing screens)
- Content vertically centered: `contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}`
- `useSafeAreaInsets()` for top/bottom padding (replaces `SafeAreaView` used in old screens, consistent with CLAUDE.md safe-area strategy — avoids 1-frame jitter)
- `bounces={false}` + `overScrollMode="never"` (consistent with app pattern)
- Google button: icon-only, 52×52, `colors.card` bg, `colors.border` 1px outline, `BorderRadius.md`, centered horizontally. `accessibilityLabel="Continue with Google"`, `accessibilityRole="button"`.
- "← Start over": `Typography.body`, `colors.secondaryText`, `marginTop: Spacing.xl`, centered. `accessibilityRole="button"`, `accessibilityLabel="Start over"`.
- Terms/Privacy: only shown in state ①. `Typography.captionSmall`, `colors.secondaryText`, links in `colors.accent`. Tappable → routes to `/(auth)/terms` and `/(auth)/privacy`.
- Email field in ②③④: `editable={false}`, animated `opacity: 0.6`

## Component Architecture

### New file: `app/(auth)/auth.tsx`
Single screen component (~400 lines estimated). Internal state machine drives rendering.

### Route setup: `app/(auth)/_layout.tsx`
```tsx
<Stack.Screen name="auth" options={{ headerShown: false, animation: 'fade' }} />
```
Remove `sign-in` and `sign-up` screen entries.

### Root routing: `app/_layout.tsx`
Update the auth redirect from `/(auth)/sign-in` to `/(auth)/auth`.

### Deleted files
- `app/(auth)/sign-in.tsx`
- `app/(auth)/sign-up.tsx`

### Preserved (no changes)
- `app/(auth)/onboarding/*` — still 3 steps
- `app/(auth)/terms.tsx` / `privacy.tsx`
- `src/components/common/AuthContext.tsx` — signIn/signUp/signOut APIs unchanged
- `src/services/supabaseService.ts` — checkEmailExists, signInWithGoogle unchanged
- OnboardingContext data shape unchanged
- `useDebouncePress` on all buttons — carried over
- Brute force lockout logic — carried over into new component

## Design Tokens

All styling uses existing theme tokens:
- Inputs: `colors.card2` bg, `BorderRadius.lg`, left icon in `colors.secondaryText`, `Typography.body` text
- Labels: `Typography.overline`, `colors.secondaryText`
- Primary CTA: `colors.accent` bg, `colors.accentText` text, `BorderRadius.full` (per CLAUDE.md pattern)
- Disabled CTA: `opacity: 0.4` (never change bg color)
- Google button: `colors.card` bg, `colors.border` 1px outline, `BorderRadius.md`
- "← Start over": `Typography.body`, `colors.secondaryText`
- Title: `Typography.h1`, `colors.primaryText`
- Subtitle: `Typography.body`, `colors.secondaryText`
- Password hint: `Typography.captionSmall`, `colors.secondaryText`
- ToS checkbox: `colors.green` when checked, `colors.border` when unchecked

## Test IDs

Following the `screen-name.element-type.descriptor` convention:
- `auth.input.email`
- `auth.input.password`
- `auth.input.fullName`
- `auth.button.continue` (① Continue)
- `auth.button.signIn` (② Sign In)
- `auth.button.createAccount` (③ Continue to Setup)
- `auth.button.googleConfirm` (④ Continue to Setup)
- `auth.button.google` (Google icon button)
- `auth.button.startOver` (← Start over)
- `auth.checkbox.tos` (ToS checkbox)
- `auth.link.terms` / `auth.link.privacy`

E2E tests (`e2e/1-auth-email-signup.yaml`, `e2e/2-auth-signin.yaml`) will need updating to reference the new testIDs.

## What Does NOT Change

- Onboarding flow (3 steps: boards+subjects → timezone → customize)
- OnboardingContext data shape and step4 completion logic
- AuthContext API (signIn, signUp, signOut, setPendingOAuthFlow)
- Supabase auth functions (checkEmailExists, signInWithGoogle, signUp, signIn)
- Routing logic in root _layout.tsx (session check → tabs vs auth, with redirect path updated)
- Terms/Privacy screens
- `pendingOAuthFlow` gate pattern (still needed for OAuth deep link handling)
