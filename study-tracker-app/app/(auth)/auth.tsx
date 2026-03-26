import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
  FadeInDown,
  FadeOutDown,
  Easing,
  Layout,
} from 'react-native-reanimated';

// ── Animation constants (Emil Kowalski principles) ──────────────────────────
// Strong ease-out: starts fast → feels responsive. Never use ease-in for UI.
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
// Enter slower (user is watching), exit faster (system responding)
const ENTER_MS = 280;
const EXIT_MS = 180;
// Stagger delay between cascading fields
const STAGGER_MS = 60;

// Pre-built enter/exit animations with custom easing
const fadeEnter = (delay = 0) =>
  FadeInDown.duration(ENTER_MS).delay(delay).easing(EASE_OUT);
const fadeExit = () =>
  FadeOutDown.duration(EXIT_MS).easing(EASE_OUT);
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Envelope, Check, X, Lock, Eye, EyeSlash, User } from 'phosphor-react-native';
import * as SplashScreen from 'expo-splash-screen';
import GoogleLogo from '@/src/components/common/GoogleLogo';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import * as db from '@/src/services/supabaseService';

// ── Helpers ───────────────────────────────────────────────────────────────────

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  return 'Unable to sign in. Please check your connection and try again.';
}

// ── State machine ────────────────────────────────────────────────────────────

type AuthState = 'initial' | 'signIn' | 'signUp' | 'googleNewUser';

// Module-level storage for Google user data — survives component unmount/remount.
// React state setters are silently dropped in React 19 when called from unmounted
// components. This mutable variable is the only reliable way to pass data from
// the OLD component instance (where handleGoogleSignIn runs) to the NEW instance
// (that mounts after the +not-found redirect).
let _pendingGoogleUser: { name: string; email: string } | null = null;

// ── Email validation ──────────────────────────────────────────────────────────

const isValidEmail = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// ── Component ────────────────────────────────────────────────────────────────

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn, signOut, setOnboarded, setLoading, setPendingOAuthFlow } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const onboardingContext = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // State machine — initialized from module-level variable in case of remount after deep link corruption
  const [authState, setAuthState] = useState<AuthState>(() =>
    _pendingGoogleUser ? 'googleNewUser' : 'initial'
  );

  // Email field
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [checking, setChecking] = useState(false);

  // Password field (State ②)
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Brute force lockout (State ②)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const lockoutTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Sign Up fields (State ③)
  const [fullName, setFullName] = useState('');
  const [tosAccepted, setTosAccepted] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);

  // Google OAuth fields (State ④)
  const [googleLoading, setGoogleLoading] = useState(false);

  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const fullNameInputRef = useRef<TextInput>(null);

  // Derived validation
  const emailEmpty = submitted && email.trim() === '';
  const emailBadFormat = submitted && email.trim() !== '' && !isValidEmail(email);
  const emailInvalid = submitted && !isValidEmail(email);
  const emailValid = emailTouched && isValidEmail(email);
  const isLockedOut = lockoutSeconds > 0;
  const passwordValid =
    password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);

  // Animated email opacity — dims when locked in State ②
  const emailOpacity = useAnimatedStyle(() => ({
    opacity: withTiming(authState === 'initial' ? 1 : 0.6, { duration: EXIT_MS, easing: EASE_OUT }),
  }));

  // Auto-focus email on mount + hide splash
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(() => {
      emailInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  // Auto-focus full name when entering signUp state
  useEffect(() => {
    if (authState !== 'signUp') return;
    const timer = setTimeout(() => {
      fullNameInputRef.current?.focus();
    }, 400);
    return () => clearTimeout(timer);
  }, [authState]);

  // Periodic check for module-level pending Google user data.
  // The useState initializer handles the case where data exists at mount time.
  // This interval handles the case where data arrives AFTER mount (async).
  useEffect(() => {
    if (authState !== 'initial') return;
    const interval = setInterval(() => {
      if (_pendingGoogleUser && authState === 'initial') {
        if (__DEV__) console.log('[auth] Restoring googleNewUser from module-level storage');
        setAuthState('googleNewUser');
        clearInterval(interval);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [authState]);

  // Lockout countdown timer (State ②)
  useEffect(() => {
    if (lockoutUntil === null) {
      setLockoutSeconds(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockoutUntil(null);
        setLockoutSeconds(0);
        setFailedAttempts(0);
        if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current);
        lockoutTimerRef.current = null;
      } else {
        setLockoutSeconds(remaining);
      }
    };
    tick();
    lockoutTimerRef.current = setInterval(tick, 1000);
    return () => {
      if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current);
      lockoutTimerRef.current = null;
    };
  }, [lockoutUntil]);

  // ── Email check (Continue button) ─────────────────────────────────────────

  const handleContinue = useDebouncePress(async () => {
    setSubmitted(true);

    // Client-side validation
    if (!isValidEmail(email)) return;

    setChecking(true);
    try {
      const exists = await db.checkEmailExists(email.trim());
      if (exists) {
        setAuthState('signIn');
      } else {
        setAuthState('signUp');
      }
    } catch (err: unknown) {
      const isNetwork =
        err instanceof TypeError ||
        (err instanceof Error && err.message.toLowerCase().includes('network'));
      if (isNetwork) {
        alert('Connection Error', 'Check your connection and try again.');
      } else {
        alert('Something Went Wrong', 'Please try again.');
      }
    } finally {
      setChecking(false);
    }
  }, 2000);

  // ── Sign In (State ②) ──────────────────────────────────────────────────────

  const handleSignIn = useDebouncePress(async () => {
    if (isLockedOut) return;
    setSigningIn(true);
    try {
      await signIn(email.trim(), password);
      setFailedAttempts(0);
      setLockoutUntil(null);
    } catch (error: unknown) {
      alert('Sign In Failed', toUserMessage(error));
      setFailedAttempts((prev) => {
        const next = prev + 1;
        if (next >= 5) {
          setLockoutUntil(Date.now() + 30000);
        }
        return next;
      });
    } finally {
      setSigningIn(false);
    }
  }, 2000);

  // ── Start over (State ②/③/④ → ①) ─────────────────────────────────────────

  const handleStartOver = async () => {
    // Clear module-level storage FIRST — before signOut triggers a remount
    _pendingGoogleUser = null;
    if (authState === 'googleNewUser') {
      try {
        setPendingOAuthFlow(false);
        await signOut();
      } catch {
        alert('Sign Out Failed', 'Unable to reset. Please try again.');
        return;
      }
    }
    setAuthState('initial');
    setPassword('');
    setShowPassword(false);
    setFailedAttempts(0);
    setLockoutUntil(null);
    setLockoutSeconds(0);
    setFullName('');
    setTosAccepted(false);
  };

  // ── Create Account (State ③) ───────────────────────────────────────────────

  const handleCreateAccount = useDebouncePress(async () => {
    setCreatingAccount(true);
    try {
      onboardingContext.reset();
      onboardingContext.updateData({
        credentials: {
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        },
        isGoogleAuth: false,
      });
      router.replace('/(auth)/onboarding/step1-feeling');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('already registered')) {
        alert(
          'Account Already Exists',
          'An account with this email already exists.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Sign In Instead',
              onPress: () => {
                setAuthState('signIn');
                setFullName('');
                setPassword('');
                setTosAccepted(false);
              },
            },
          ],
        );
      } else {
        alert('Error', 'Something went wrong. Please try again.');
      }
      setCreatingAccount(false);
    }
  }, 2000);

  // ── Google Sign In (→ State ④ or tabs) ────────────────────────────────────

  const handleGoogleSignIn = useDebouncePress(async () => {
    setGoogleLoading(true);
    setPendingOAuthFlow(true);
    try {
      const result = await db.signInWithGoogle();
      if (result === null) {
        // User cancelled — release lock and unblock loading
        setLoading(false);
        setPendingOAuthFlow(false);
        _pendingGoogleUser = null;
        return;
      }
      if (result.isExistingUser) {
        // Existing onboarded user — set onboarded BEFORE releasing the lock
        // so routing sees session+onboarded and goes to tabs (not auth).
        // fetchProfile was skipped during OAuth, so we must set these explicitly.
        setOnboarded(true);
        setLoading(false);
        setPendingOAuthFlow(false);
        if (__DEV__) console.log('[auth] Google: existing user, releasing lock');
      } else {
        // New or not-onboarded user — show confirmation screen (state ④).
        // Keep pendingOAuthFlow=true so routing stays blocked.
        // Explicitly set onboarded=false + unblock loading.
        setOnboarded(false);
        setLoading(false);
        _pendingGoogleUser = { name: result.name, email: result.email };
        setAuthState('googleNewUser');
        if (__DEV__) console.log('[auth] Google: new user — state ④ active', { name: result.name, email: result.email });
      }
    } catch (err: unknown) {
      setLoading(false);
      setPendingOAuthFlow(false);
      alert('Google Sign-In Failed', toUserMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  });

  // ── Google Confirm (State ④ → onboarding) ──────────────────────────────────

  const handleGoogleConfirm = () => {
    try {
      onboardingContext.reset();
      onboardingContext.updateData({ isGoogleAuth: true });
      // Navigate FIRST, then release the lock — prevents the routing effect
      // from interfering before the navigation takes effect
      router.replace('/(auth)/onboarding/step1-feeling');
      // Small delay to ensure navigation is committed before lock releases
      setTimeout(() => {
        setPendingOAuthFlow(false);
        _pendingGoogleUser = null;
      }, 100);
    } catch (err) {
      if (__DEV__) console.error('[auth] handleGoogleConfirm failed:', err);
      alert('Error', 'Something went wrong. Please try again.');
    }
  };

  // Debug: log state transitions
  useEffect(() => {
    if (__DEV__) console.log('[auth] State changed:', { authState, hasGoogleUser: !!_pendingGoogleUser });
  }, [authState]);

  // ── Render ─────────────────────────────────────────────────────────────────

  const isInteractionDisabled = checking;

  const subtitle = useMemo(() => {
    switch (authState) {
      case 'initial': return 'Sign in or create an account';
      case 'signIn': return 'Welcome back';
      case 'signUp': return 'Create your account';
      case 'googleNewUser': return 'Confirm your details';
    }
  }, [authState]);

  const primaryButtonLabel = useMemo(() => {
    if (authState === 'initial') return checking ? '' : 'Continue';
    if (authState === 'signIn') return lockoutSeconds > 0 ? `Try again in ${lockoutSeconds}s` : 'Sign In';
    return 'Continue to Setup';
  }, [authState, checking, lockoutSeconds]);

  const primaryAction = authState === 'initial' ? handleContinue
    : authState === 'signIn' ? handleSignIn
    : authState === 'signUp' ? handleCreateAccount
    : handleGoogleConfirm;

  const isPrimaryDisabled = authState === 'initial' ? checking
    : authState === 'signIn' ? (signingIn || lockoutSeconds > 0)
    : authState === 'signUp' ? (creatingAccount || !tosAccepted || !fullName.trim() || !passwordValid)
    : !tosAccepted;

  const isPrimaryLoading = authState === 'initial' ? checking
    : authState === 'signIn' ? signingIn
    : authState === 'signUp' ? creatingAccount
    : false;

  const primaryTestID = authState === 'initial' ? 'auth.button.continue'
    : authState === 'signIn' ? 'auth.button.signIn'
    : authState === 'signUp' ? 'auth.button.createAccount'
    : 'auth.button.googleConfirm';

  const layoutTransition = Layout.duration(ENTER_MS).easing(EASE_OUT);

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + Spacing.lg }]}
      bottomOffset={20}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
    >
      <Animated.View layout={layoutTransition} style={styles.container}>
        {/* Brand — always visible */}
        <Text style={styles.brand}>Recall</Text>

        {/* Subtitle — text changes per state */}
        <View style={styles.titleArea}>
          <Text style={styles.heading}>{subtitle}</Text>
        </View>

        {/* Google profile card — only state ④ */}
        {authState === 'googleNewUser' && _pendingGoogleUser && (
          <Animated.View entering={fadeEnter()} exiting={fadeExit()} layout={layoutTransition} style={styles.inputGroup}>
            <View style={styles.profileCardSpaced}>
              <View style={styles.profileAvatar}>
                <GoogleLogo />
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName} numberOfLines={1}>{_pendingGoogleUser.name}</Text>
                <Text style={styles.profileEmail} numberOfLines={1}>{_pendingGoogleUser.email}</Text>
              </View>
            </View>
          </Animated.View>
        )}

        {/* Email input — visible in ①②③, hidden in ④ */}
        {authState !== 'googleNewUser' && (
          <Animated.View style={[styles.inputGroup, emailOpacity]} layout={layoutTransition}>
            <View
              style={[
                styles.inputWrapper,
                authState === 'initial' && focusedField === 'email' && styles.inputWrapperFocused,
                emailValid && styles.inputWrapperValid,
                emailInvalid && styles.inputWrapperError,
              ]}
            >
              <Envelope size={18} color={emailInvalid ? colors.red : colors.secondaryText} />
              <TextInput
                ref={emailInputRef}
                value={email}
                onChangeText={(v) => { setEmail(v); setSubmitted(false); }}
                onFocus={() => setFocusedField('email')}
                onBlur={() => { setFocusedField(null); setEmailTouched(true); }}
                placeholder="you@example.com"
                placeholderTextColor={colors.secondaryText}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                maxLength={320}
                returnKeyType="go"
                onSubmitEditing={primaryAction}
                editable={authState === 'initial' && !checking}
                style={styles.input}
                testID="auth.input.email"
                accessibilityLabel="Email address"
              />
              {emailValid && !emailInvalid && <Check size={18} color={colors.green} weight="bold" />}
              {emailInvalid && <X size={18} color={colors.red} weight="bold" />}
            </View>
            {emailEmpty && <Text style={styles.errorText}>Enter your email.</Text>}
            {emailBadFormat && <Text style={styles.errorText}>Enter a valid email.</Text>}
          </Animated.View>
        )}

        {/* Full Name — only state ③ */}
        {authState === 'signUp' && (
          <Animated.View entering={fadeEnter()} exiting={fadeExit()} layout={layoutTransition} style={styles.inputGroup}>
            <View style={styles.inputWrapper}>
              <User size={18} color={colors.secondaryText} />
              <TextInput
                ref={fullNameInputRef}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor={colors.secondaryText}
                autoCapitalize="words"
                autoComplete="name"
                maxLength={100}
                returnKeyType="next"
                style={styles.input}
                testID="auth.input.fullName"
                accessibilityLabel="Full name"
              />
            </View>
          </Animated.View>
        )}

        {/* Password — states ② and ③ */}
        {(authState === 'signIn' || authState === 'signUp') && (
          <Animated.View
            entering={fadeEnter(authState === 'signUp' ? STAGGER_MS : 0)}
            exiting={fadeExit()}
            layout={layoutTransition}
            style={styles.inputGroup}
          >
            <View style={styles.inputWrapper}>
              <Lock size={18} color={colors.secondaryText} />
              <TextInput
                ref={passwordInputRef}
                value={password}
                onChangeText={setPassword}
                placeholder={authState === 'signUp' ? 'Create a password' : 'Enter your password'}
                placeholderTextColor={colors.secondaryText}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete={authState === 'signUp' ? 'new-password' : 'password'}
                maxLength={128}
                returnKeyType="go"
                onSubmitEditing={primaryAction}
                style={styles.input}
                testID="auth.input.password"
                accessibilityLabel="Password"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8} accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <Eye size={20} color={colors.secondaryText} /> : <EyeSlash size={20} color={colors.secondaryText} />}
              </TouchableOpacity>
              {authState === 'signUp' && passwordValid && <Check size={18} color={colors.green} weight="bold" />}
            </View>
            {authState === 'signUp' && <Text style={styles.passwordHint}>8+ chars, 1 uppercase, 1 number</Text>}
          </Animated.View>
        )}

        {/* ToS checkbox — states ③ and ④ */}
        {(authState === 'signUp' || authState === 'googleNewUser') && (
          <Animated.View entering={fadeEnter(STAGGER_MS * 2)} exiting={fadeExit()} layout={layoutTransition}>
            <TouchableOpacity
              style={styles.tosRow}
              onPress={() => setTosAccepted(!tosAccepted)}
              activeOpacity={0.7}
              testID="auth.checkbox.tos"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: tosAccepted }}
              accessibilityLabel="Agree to terms and privacy policy"
            >
              <View style={[styles.checkbox, tosAccepted ? styles.checkboxChecked : styles.checkboxUnchecked]}>
                {tosAccepted && <Check size={12} color="#FFFFFF" weight="bold" />}
              </View>
              <Text style={styles.tosText}>
                I agree to{' '}
                <Text style={styles.tosLink} onPress={() => router.push('/(auth)/terms' as any)}>Terms</Text>
                {' & '}
                <Text style={styles.tosLink} onPress={() => router.push('/(auth)/privacy' as any)}>Privacy Policy</Text>
              </Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Primary action button — always visible, changes per state */}
        <Animated.View layout={layoutTransition}>
          <TouchableOpacity
            style={[styles.continueButton, (isPrimaryDisabled || isPrimaryLoading) && styles.buttonDisabled]}
            onPress={primaryAction}
            activeOpacity={0.8}
            disabled={isPrimaryDisabled || isPrimaryLoading}
            testID={primaryTestID}
            accessibilityLabel={primaryButtonLabel}
            accessibilityRole="button"
          >
            {isPrimaryLoading ? (
              <ActivityIndicator color={colors.accentText} />
            ) : (
              <Text style={styles.continueButtonText} numberOfLines={1} adjustsFontSizeToFit>{primaryButtonLabel}</Text>
            )}
          </TouchableOpacity>
        </Animated.View>

        {/* Start over — visible in ②③④ */}
        {authState !== 'initial' && (
          <Animated.View entering={fadeEnter()} exiting={fadeExit()} layout={layoutTransition}>
            <TouchableOpacity
              style={styles.startOverLink}
              onPress={handleStartOver}
              activeOpacity={0.7}
              testID="auth.button.startOver"
              accessibilityRole="button"
              accessibilityLabel="Start over"
            >
              <Text style={styles.startOverText}>← Start over</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Divider + Google — hidden in ④ */}
        {authState !== 'googleNewUser' && (
          <Animated.View layout={layoutTransition}>
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>
            <TouchableOpacity
              style={[styles.googleButton, (checking || googleLoading) && styles.buttonDisabled]}
              onPress={handleGoogleSignIn}
              activeOpacity={0.85}
              disabled={checking || googleLoading}
              testID="auth.button.google"
              accessibilityLabel="Continue with Google"
              accessibilityRole="button"
            >
              {googleLoading ? (
                <ActivityIndicator color={colors.secondaryText} size="small" />
              ) : (
                <>
                  <GoogleLogo />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Legal links — only state ① */}
        {authState === 'initial' && (
          <Animated.View entering={fadeEnter()} exiting={fadeExit()} layout={layoutTransition}>
            <Text style={styles.legalText}>
              <Text style={styles.legalLink} onPress={() => router.push('/(auth)/terms' as any)} accessibilityRole="link">Terms of Service</Text>
              {'  ·  '}
              <Text style={styles.legalLink} onPress={() => router.push('/(auth)/privacy' as any)} accessibilityRole="link">Privacy Policy</Text>
            </Text>
          </Animated.View>
        )}
      </Animated.View>
    </KeyboardAwareScrollView>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.xl,
    },
    container: {
      alignItems: 'stretch',
    },
    brand: {
      ...Typography.h1,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xs,
    },
    titleArea: {
      marginBottom: Spacing.lg,
    },
    heading: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    inputGroup: {
      marginBottom: Spacing.md,
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    inputWrapperFocused: {
      borderColor: colors.accent + '4D',
    },
    inputWrapperValid: {
      borderColor: colors.green + '4D',
    },
    inputWrapperError: {
      borderColor: colors.red + '4D',
    },
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    errorText: {
      ...Typography.captionSmall,
      color: colors.red,
      marginTop: Spacing.xs,
      marginLeft: Spacing.xs,
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    continueButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    buttonDisabled: {
      opacity: 0.4,
    },
    googleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
    },
    googleButtonText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    divider: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: Spacing.md,
      gap: Spacing.sm,
    },
    dividerLine: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    dividerText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    legalText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.smd,
    },
    legalLink: {
      color: colors.secondaryText,
      fontFamily: FontFamily.semiBold,
    },
    startOverLink: {
      alignSelf: 'center',
      marginVertical: Spacing.md,
    },
    startOverText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    passwordHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      marginLeft: Spacing.xs,
    },
    tosRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.md,
    },
    tosCheckboxTouchable: {
      padding: Spacing.xs,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: BorderRadius.sm / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderWidth: 0,
    },
    checkboxUnchecked: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    tosText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      flex: 1,
      flexWrap: 'wrap',
    },
    tosLink: {
      color: colors.primaryText,
      fontFamily: FontFamily.bold,
    },
    profileCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
    },
    profileCardSpaced: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.md,
    },
    profileAvatar: {
      width: 36,
      height: 36,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    profileInfo: {
      flex: 1,
    },
    profileName: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    profileEmail: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
  });
