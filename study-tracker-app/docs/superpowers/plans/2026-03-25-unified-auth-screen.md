# Unified Auth Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `sign-in.tsx` + `sign-up.tsx` with a single `auth.tsx` screen that uses 4 animated states (initial → signIn / signUp / googleNewUser).

**Architecture:** Single React component with `AuthState` state machine. Reanimated `entering`/`exiting` layout animations drive field transitions. No router navigation between states — all on one screen. Existing `checkEmailExists` RPC determines sign-in vs sign-up. Google OAuth flow preserved with behavioral change: new Google users stay signed in (no sign-out + alert pattern).

**Tech Stack:** React Native, Expo Router, Reanimated 4.1, react-native-keyboard-controller, Supabase Auth

**Spec:** `docs/superpowers/specs/2026-03-25-unified-auth-screen-design.md`

---

### Task 1: Create the unified auth screen — State ① Initial

**Files:**
- Create: `app/(auth)/auth.tsx`

- [ ] **Step 1: Create the auth screen with state ① (email + continue + google)**

Create `app/(auth)/auth.tsx` with:
- `type AuthState = 'initial' | 'signIn' | 'signUp' | 'googleNewUser'`
- `useState<AuthState>('initial')` drives rendering
- State ① renders: brand title "Recall", subtitle "Sign in or create an account", EMAIL input field (auto-focused), Continue button, Google icon button (52×52 with GoogleLogo SVG), Terms/Privacy links at bottom
- All styling via `createStyles(colors)` factory using theme tokens from `src/constants/theme.ts`
- `useSafeAreaInsets()` for padding (not SafeAreaView)
- `KeyboardAwareScrollView` from `react-native-keyboard-controller` with `flexGrow: 1`, `justifyContent: 'center'`, `bounces={false}`, `overScrollMode="never"`
- `useDebouncePress` on Continue and Google buttons
- Email validation: `isValidEmail` regex check, `emailTouched` state for showing errors
- testIDs: `auth.input.email`, `auth.button.continue`, `auth.button.google`, `auth.link.terms`, `auth.link.privacy`
- Import `SplashScreen.hideAsync()` in useEffect (carried from old sign-in.tsx)

Reference existing patterns in `app/(auth)/sign-in.tsx` for input styling (card2 bg, BorderRadius.lg, left Envelope icon, focus border).

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```
feat: unified auth screen — state ① initial (email + google)
```

---

### Task 2: Email check flow — Continue button logic

**Files:**
- Modify: `app/(auth)/auth.tsx`

- [ ] **Step 1: Implement the Continue button handler**

Add `handleContinue` with:
1. Validate email format — if invalid, set `submitted=true` to show inline error, return
2. Set `checking=true` — disables Continue + email + Google, shows spinner on Continue
3. Call `checkEmailExists(email.trim())` from `src/services/supabaseService`
4. If exists → `setAuthState('signIn')`
5. If not exists → `setAuthState('signUp')`
6. If error → `alert('Connection Error', 'Check your connection and try again.')`
7. Finally: `setChecking(false)`

Wrap in `useDebouncePress`.

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```
feat: unified auth — email check flow with checkEmailExists RPC
```

---

### Task 3: State ② Sign In

**Files:**
- Modify: `app/(auth)/auth.tsx`

- [ ] **Step 1: Implement state ② rendering and sign-in logic**

When `authState === 'signIn'`:
- Subtitle changes to "Welcome back"
- Email field: `editable={false}`, wrap in `Animated.View` with opacity animation (1→0.6 via `useAnimatedStyle`)
- Password field: wrap in `Animated.View` with `entering={SlideInDown.duration(300)}` `exiting={SlideOutDown.duration(200)}`. Auto-focus via `autoFocus={true}`. Include eye/eye-slash toggle (Eye/EyeSlash from phosphor).
- Sign In button: calls `handleSignIn` — uses `signIn(email, password)` from `useAuth()`
- Brute force lockout: carry over from sign-in.tsx — `failedAttempts` state, `lockoutUntil` state, `lockoutSeconds` countdown timer, `lockoutTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)` for interval cleanup in useEffect return. 5 attempts → 30s lockout.
- Google icon button (same as ①)
- "← Start over" link: `onPress` sets `authState='initial'`, clears password, resets lockout

Import `{ useAuth }` from AuthContext. Import `{ useAlert }` from AlertContext.

testIDs: `auth.input.password`, `auth.button.signIn`, `auth.button.startOver`

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```
feat: unified auth — state ② sign in with lockout
```

---

### Task 4: State ③ Email Sign Up

**Files:**
- Modify: `app/(auth)/auth.tsx`

- [ ] **Step 1: Implement state ③ rendering and sign-up flow**

When `authState === 'signUp'`:
- Subtitle: "Create your account"
- Email field: locked (same as ②)
- Full Name field: `entering={SlideInDown.duration(300)}`, auto-focused. Left User icon.
- Password field: `entering={SlideInDown.duration(300).delay(50)}`. Eye toggle. Hint text below: "8+ chars, 1 uppercase, 1 number" in `Typography.captionSmall`.
- Password validation: `passwordValid = password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password)` — green Check icon when valid
- ToS checkbox: `entering={SlideInDown.duration(300).delay(100)}`. TouchableOpacity row with 18×18 checkbox (green when checked, border when unchecked). "I agree to Terms & Privacy Policy" with tappable Terms/Privacy links.
- Continue to Setup button: disabled at `opacity: 0.4` when `!tosAccepted || !fullName.trim() || !passwordValid`
- `handleCreateAccount`: calls `onboardingContext.reset()`, then `updateData({ credentials: { email, password, fullName }, isGoogleAuth: false })`, then `router.replace('/(auth)/onboarding/step1-boards')`
- Handle "already registered" error: alert with "Sign In Instead" → `setAuthState('signIn')`, clear name/password/tos, keep email
- "← Start over": clears all fields, `setAuthState('initial')`
- Google icon button

Import `{ useOnboarding }` from OnboardingContext. Import `{ useRouter }` from expo-router.

testIDs: `auth.input.fullName`, `auth.button.createAccount`, `auth.checkbox.tos`

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```
feat: unified auth — state ③ email sign up with ToS
```

---

### Task 5: State ④ Google New User

**Files:**
- Modify: `app/(auth)/auth.tsx`

- [ ] **Step 1: Implement state ④ and Google OAuth handler**

Add state for Google user info: `googleUser: { name: string; email: string } | null`

Google OAuth handler (`handleGoogleSignIn`):
1. `setPendingOAuthFlow(true)`, set `googleLoading=true`
2. Call `signInWithGoogle()` from supabaseService
3. If `signInWithGoogle()` returns `null` (user cancelled or non-success) → `setPendingOAuthFlow(false)`, re-enable button, return
4. If `result.isExistingUser` → `setPendingOAuthFlow(false)` (AuthContext routes to tabs)
5. If new user → set `googleUser({ name: result.name, email: result.email })`, `setAuthState('googleNewUser')`. Do NOT sign out. Do NOT release pendingOAuthFlow yet.
6. If error → `setPendingOAuthFlow(false)`, alert error
7. Finally: `googleLoading=false`

State ④ rendering:
- Subtitle: "Confirm your details"
- Google profile card: `colors.card` bg, `BorderRadius.lg`, `Spacing.md` padding. Row layout: GoogleLogo (or User icon fallback) + name (bold) + email (secondary)
- ToS checkbox (same pattern as ③)
- Continue to Setup button: disabled until ToS checked. On press: `onboardingContext.reset()`, `updateData({ isGoogleAuth: true })`, `setPendingOAuthFlow(false)`, `router.replace('/(auth)/onboarding/step1-boards')`
- "← Start over": `signOut()`, `setPendingOAuthFlow(false)`, clear all state, `setAuthState('initial')`
- Google button: HIDDEN in state ④ (user is already in Google flow)

testIDs: `auth.button.googleConfirm`

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```
feat: unified auth — state ④ google new user confirmation
```

---

### Task 6: Update routing — layout + root

**Files:**
- Modify: `app/(auth)/_layout.tsx`
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Update auth layout**

In `app/(auth)/_layout.tsx`:
- Remove `<Stack.Screen name="sign-in" ... />` and `<Stack.Screen name="sign-up" ... />`
- Add `<Stack.Screen name="auth" options={{ headerShown: false, animation: 'fade' }} />` (headerShown inherited from screenOptions but explicit for clarity)

- [ ] **Step 2: Update root layout redirect**

In `app/_layout.tsx` find line 186: `router.replace('/(auth)/sign-in')` and change to `router.replace('/(auth)/auth')`.

Also search for any other references to `sign-in` or `sign-up` routes in `_layout.tsx` and update.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```
feat: unified auth — update routing (layout + root redirect)
```

---

### Task 7: Delete old screens + cleanup references

**Files:**
- Delete: `app/(auth)/sign-in.tsx`
- Delete: `app/(auth)/sign-up.tsx`
- Modify: any files that import or reference the deleted screens

- [ ] **Step 1: Search for references to old screens**

Run: `grep -rn "sign-in\|sign-up" app/ src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v ".expo"`

Check each reference and update:
- `app/_layout.tsx`: already updated in Task 6
- `app/(auth)/_layout.tsx`: already updated in Task 6
- Any other files referencing `/(auth)/sign-in` or `/(auth)/sign-up` routes
- Note: E2E test files (`e2e/1-auth-email-signup.yaml`, etc.) were already deleted from the repo — no update needed

- [ ] **Step 2: Delete old files**

```bash
rm app/(auth)/sign-in.tsx app/(auth)/sign-up.tsx
```

- [ ] **Step 3: Type-check + test**

Run: `npx tsc --noEmit && npm test`
Expected: No errors, all tests pass

- [ ] **Step 4: Commit**

```
feat: unified auth — delete old sign-in/sign-up screens
```

---

### Task 8: Polish + verify all edge cases

**Files:**
- Modify: `app/(auth)/auth.tsx`

- [ ] **Step 1: Verify all edge cases from the spec**

Walk through each edge case in the spec table and verify the code handles it:
- Empty/invalid email → Continue: inline validation
- Network error during check: alert + re-enable
- Wrong password 5x: lockout timer
- "← Start over" while locked out: resets lockout
- Already registered on sign-up: alert with "Sign In Instead"
- Password too weak: green check only when all rules pass
- ToS not checked: button disabled
- Google from ② or ③: starts OAuth, form preserved if cancelled
- App killed: returns to ① (no persisted state)

- [ ] **Step 2: Add accessibility labels**

Verify all interactive elements have:
- `accessibilityRole` (button, link, checkbox, none for text inputs)
- `accessibilityLabel` where needed
- `accessibilityState` for checkbox
- All testIDs from spec

- [ ] **Step 3: Final type-check + test**

Run: `npx tsc --noEmit && npm test`

- [ ] **Step 4: Commit**

```
fix: unified auth — edge case handling + accessibility
```

---

### Task 9: Update CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Update auth documentation**

In CLAUDE.md, update:
- **Routing** section: remove `sign-in`, `sign-up` references, add `auth` — unified auth screen with 4 animated states
- **Auth Patterns** section: update to describe the new single-screen state machine, email check via RPC, Google new-user keeps session (no sign-out)
- Remove references to `pendingNewUserAlert` module-level flag pattern (no longer needed)
- Update any references to `sign-in.tsx` or `sign-up.tsx`

- [ ] **Step 2: Commit**

```
docs: update CLAUDE.md for unified auth screen
```
