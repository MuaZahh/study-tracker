# Google Sign-Up Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add "Continue with Google" to the sign-up screen, skipping Basic Info collection and jumping straight to the Subjects onboarding step with Basic Info pre-filled.

**Architecture:** Use Expo's `expo-web-browser` + `expo-auth-session` to open Supabase's Google OAuth URL in a browser overlay — no native SDK config required. After OAuth succeeds, mark `isGoogleAuth = true` in `OnboardingContext` and navigate to `step2-subjects`. At `step4-complete`, branch on `isGoogleAuth` to skip `signUp()` (account already exists) and call `completeOnboarding()` directly.

**Tech Stack:** Supabase Auth (signInWithOAuth), expo-web-browser, expo-auth-session, expo-router, OnboardingContext (existing)

---

## Pre-flight: Supabase Dashboard (manual step — do this FIRST)

1. Go to your Supabase project → Authentication → Providers → Google
2. Enable Google provider
3. Add your Google OAuth Client ID and Secret from [Google Cloud Console](https://console.cloud.google.com/)
4. In Google Cloud Console → OAuth 2.0 → Authorized redirect URIs, add:
   - `https://xsapgtmbbtszqisaktpu.supabase.co/auth/v1/callback`
5. In Supabase → URL Configuration → Redirect URLs, add:
   - `studytrackerapp://auth/callback`
   - `exp://localhost:8081/--/auth/callback` (for Expo Go dev)

---

### Task 1: Install packages

**Files:**
- Modify: `package.json`

**Step 1: Install expo-web-browser and expo-auth-session**

```bash
npx expo install expo-web-browser expo-auth-session
```

Expected: both packages added to package.json, no errors

**Step 2: Verify installation**

```bash
grep "expo-web-browser\|expo-auth-session" package.json
```

Expected: both lines appear

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add expo-web-browser and expo-auth-session for Google OAuth"
```

---

### Task 2: Add isGoogleAuth flag to OnboardingContext

**Files:**
- Modify: `src/components/onboarding/OnboardingContext.tsx`

**Why:** step4-complete needs to know whether to call `signUp()` or skip it. The cleanest way is a flag in the shared context rather than a route param.

**Step 1: Add `isGoogleAuth` to OnboardingData interface**

In `OnboardingContext.tsx`, update:

```typescript
interface OnboardingData {
    credentials: SignUpCredentials | null;
    selectedTiers: SelectedTier[];
    selectedSubjects: SelectedSubject[];
    timezoneOffset: string;
    isGoogleAuth: boolean;  // NEW
}

const defaultData: OnboardingData = {
    credentials: null,
    selectedTiers: [],
    selectedSubjects: [],
    timezoneOffset: '',
    isGoogleAuth: false,  // NEW
};
```

**Step 2: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

**Step 3: Commit**

```bash
git add src/components/onboarding/OnboardingContext.tsx
git commit -m "feat: add isGoogleAuth flag to OnboardingContext"
```

---

### Task 3: Add signInWithGoogle to supabaseService.ts

**Files:**
- Modify: `src/services/supabaseService.ts`

**Step 1: Add the function at the top of the Auth section (after signUp)**

```typescript
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';

export async function signInWithGoogle(): Promise<{ name: string; email: string } | null> {
  const redirectTo = makeRedirectUri({ scheme: 'studytrackerapp', path: 'auth/callback' });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error('No OAuth URL returned');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return null; // user cancelled

  // Extract tokens from the redirect URL
  const url = result.url;
  const fragment = url.includes('#') ? url.split('#')[1] : url.split('?')[1] ?? '';
  const params = new URLSearchParams(fragment);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');

  if (!access_token || !refresh_token) throw new Error('No tokens in redirect URL');

  const { error: sessionError } = await supabase.auth.setSession({ access_token, refresh_token });
  if (sessionError) throw sessionError;

  // Return the user's name and email from Google metadata
  const { data: { user } } = await supabase.auth.getUser();
  const name = user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '';
  const email = user?.email ?? '';
  return { name, email };
}
```

**Step 2: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

**Step 3: Commit**

```bash
git add src/services/supabaseService.ts
git commit -m "feat: add signInWithGoogle OAuth function to supabaseService"
```

---

### Task 4: Update sign-up screen with Google button

**Files:**
- Modify: `app/(auth)/sign-up.tsx`

**Step 1: Add Google SVG logo component at the top of the file (after imports)**

```typescript
import * as db from '@/src/services/supabaseService';

function GoogleLogo() {
  // Inline SVG paths for the Google 'G' logo
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </Svg>
  );
}
```

Add `import Svg, { Path } from 'react-native-svg';` at the top with other imports.

**Step 2: Add handleGoogleSignUp function inside the component**

```typescript
const { reset, updateData } = useOnboarding();
const [googleLoading, setGoogleLoading] = useState(false);

const handleGoogleSignUp = async () => {
  if (googleLoading) return;
  setGoogleLoading(true);
  try {
    const result = await db.signInWithGoogle();
    if (!result) return; // user cancelled
    reset();
    updateData({ isGoogleAuth: true });
    router.push('/(auth)/onboarding/step2-subjects');
  } catch (err: any) {
    alert('Google Sign-In Failed', err.message ?? 'Something went wrong.');
  } finally {
    setGoogleLoading(false);
  }
};
```

**Step 3: Add divider + Google button to JSX, above the existing Continue button**

Add an "OR" divider and Google button between the form fields and the Continue button:

```tsx
{/* OR divider */}
<View style={styles.divider}>
  <View style={styles.dividerLine} />
  <Text style={styles.dividerText}>or</Text>
  <View style={styles.dividerLine} />
</View>

{/* Google button */}
<TouchableOpacity
  style={styles.googleButton}
  onPress={handleGoogleSignUp}
  activeOpacity={0.85}
  disabled={googleLoading}
>
  {googleLoading ? (
    <ActivityIndicator size="small" color="#555" />
  ) : (
    <>
      <GoogleLogo />
      <Text style={styles.googleButtonText}>Continue with Google</Text>
    </>
  )}
</TouchableOpacity>
```

Add `ActivityIndicator` to the React Native imports.

**Step 4: Add styles**

```typescript
divider: {
  flexDirection: 'row',
  alignItems: 'center',
  marginVertical: Spacing.md,
  gap: Spacing.sm,
},
dividerLine: {
  flex: 1,
  height: 1,
  backgroundColor: colors.border,
},
dividerText: {
  ...Typography.caption,
  color: colors.secondaryText,
},
googleButton: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: Spacing.sm,
  backgroundColor: colors.card2,
  borderRadius: BorderRadius.md,
  paddingVertical: Spacing.md + 2,
  borderWidth: 1,
  borderColor: colors.border,
},
googleButtonText: {
  ...Typography.button,
  color: colors.primaryText,
},
```

**Step 5: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

**Step 6: Commit**

```bash
git add app/(auth)/sign-up.tsx
git commit -m "feat: add Continue with Google button to sign-up screen"
```

---

### Task 5: Update step4-complete to handle Google path

**Files:**
- Modify: `app/(auth)/onboarding/step4-complete.tsx`

**Why:** For Google users, `data.credentials` is null and `signUp()` should not be called. The account already exists. We just need `completeOnboarding()`.

**Step 1: Update saveOnboardingData to branch on isGoogleAuth**

Find the `saveOnboardingData` function and update the account creation block:

```typescript
const saveOnboardingData = async () => {
    try {
        setStatus('saving');

        if (!data.isGoogleAuth) {
            // Email sign-up: create account now
            const creds = data.credentials;
            if (!creds) throw new Error('Missing sign-up credentials. Please go back and try again.');
            try {
                await signUp(creds.email, creds.password, creds.fullName);
            } catch (err: any) {
                const msg = err?.message ?? '';
                if (msg.toLowerCase().includes('already registered')) {
                    throw new Error('An account with this email already exists. Please go back and sign in instead.');
                }
                throw err;
            }
        }
        // Google path: already authenticated — no signUp() needed

        // Wait for the profile row to exist (DB trigger creates it after auth)
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Not authenticated. Please go back and try again.');
        // ... rest of function unchanged ...
```

Replace only the block from `setStatus('saving')` through the signUp try/catch. Keep everything after (profile wait loop, completeOnboarding call, etc.) unchanged.

**Step 2: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

**Step 3: Commit**

```bash
git add app/(auth)/onboarding/step4-complete.tsx
git commit -m "feat: skip signUp() for Google OAuth users in step4-complete"
```

---

### Task 6: Also add Google sign-in to sign-in screen (returning Google users)

**Files:**
- Modify: `app/(auth)/sign-in.tsx`

**Why:** A user who signed up with Google can't sign in with email/password — they need a Google button on the sign-in screen too.

**Step 1: Add handleGoogleSignIn to sign-in.tsx**

```typescript
import * as db from '@/src/services/supabaseService';

const [googleLoading, setGoogleLoading] = useState(false);

const handleGoogleSignIn = async () => {
  if (googleLoading) return;
  setGoogleLoading(true);
  try {
    const result = await db.signInWithGoogle();
    if (!result) return;
    // AuthContext will detect SIGNED_IN event and redirect automatically
  } catch (err: any) {
    alert('Google Sign-In Failed', err.message ?? 'Something went wrong.');
  } finally {
    setGoogleLoading(false);
  }
};
```

**Step 2: Add the same GoogleLogo component + divider + button to sign-in.tsx JSX**

Place the divider and Google button below the "Sign In" button.

**Step 3: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

**Step 4: Commit**

```bash
git add app/(auth)/sign-in.tsx
git commit -m "feat: add Continue with Google to sign-in screen for returning users"
```

---

## Testing Checklist

- [ ] New Google user: taps "Continue with Google" on sign-up → Google browser overlay → redirected to step2-subjects with Basic Info marked complete
- [ ] Completing subjects/timezone as Google user reaches step4-complete → completes without error
- [ ] Returning Google user: taps "Continue with Google" on sign-in → goes to main app (onboarded=true)
- [ ] Email sign-up path unchanged: still goes through all 4 steps
- [ ] Cancel during Google OAuth: returns to sign-up screen with no error
- [ ] TypeScript: `npx tsc --noEmit` passes with 0 errors
