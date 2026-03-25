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

// ── Email validation ──────────────────────────────────────────────────────────

const isValidEmail = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// ── Component ────────────────────────────────────────────────────────────────

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn, signOut, setPendingOAuthFlow } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const onboardingContext = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // State machine
  const [authState, setAuthState] = useState<AuthState>('initial');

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
  const [googleUser, setGoogleUser] = useState<{ name: string; email: string } | null>(null);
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
      setSigningIn(false);
    }
  }, 2000);

  // ── Start over (State ②/③/④ → ①) ─────────────────────────────────────────

  const handleStartOver = async () => {
    if (authState === 'googleNewUser') {
      await signOut();
      setPendingOAuthFlow(false);
    }
    setAuthState('initial');
    setPassword('');
    setShowPassword(false);
    setFailedAttempts(0);
    setLockoutUntil(null);
    setLockoutSeconds(0);
    setFullName('');
    setTosAccepted(false);
    setGoogleUser(null);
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
      router.replace('/(auth)/onboarding/step1-boards');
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

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setPendingOAuthFlow(true);
    try {
      const result = await db.signInWithGoogle();
      if (result === null) {
        setPendingOAuthFlow(false);
        return;
      }
      if (result.isExistingUser) {
        setPendingOAuthFlow(false);
        if (__DEV__) console.log('[auth] Google: existing user, releasing lock');
      } else {
        setGoogleUser({ name: result.name, email: result.email });
        setAuthState('googleNewUser');
        if (__DEV__) console.log('[auth] Google: new user, showing confirmation');
      }
    } catch (err: unknown) {
      setPendingOAuthFlow(false);
      alert('Google Sign-In Failed', toUserMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  // ── Google Confirm (State ④ → onboarding) ──────────────────────────────────

  const handleGoogleConfirm = () => {
    onboardingContext.reset();
    onboardingContext.updateData({ isGoogleAuth: true });
    setPendingOAuthFlow(false);
    router.replace('/(auth)/onboarding/step1-boards');
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  const isInteractionDisabled = checking;

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={[
        styles.scrollContent,
        { paddingTop: insets.top + Spacing.lg },
      ]}
      bottomOffset={20}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
    >
      {/* ── State ①: Initial ─────────────────────────────────────────────── */}
      {authState === 'initial' && (
        <View style={styles.container}>
          {/* Brand */}
          <Text style={styles.brand}>Recall</Text>

          {/* Title area */}
          <View style={styles.titleArea}>
            <Text style={styles.heading}>Sign in or create an account</Text>
          </View>

          {/* Email input */}
          <View style={styles.inputGroup}>
            <Animated.View style={emailOpacity}>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'email' && styles.inputWrapperFocused,
                  emailValid && styles.inputWrapperValid,
                  emailInvalid && styles.inputWrapperError,
                ]}
              >
                <Envelope
                  size={18}
                  color={emailInvalid ? colors.red : colors.secondaryText}
                />
                <TextInput
                  ref={emailInputRef}
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    setSubmitted(false);
                  }}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => {
                    setFocusedField(null);
                    setEmailTouched(true);
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.secondaryText}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  maxLength={320}
                  returnKeyType="go"
                  onSubmitEditing={handleContinue}
                  editable={!isInteractionDisabled}
                  style={styles.input}
                  testID="auth.input.email"
                  accessibilityLabel="Email address"
                />
                {emailValid && !emailInvalid && (
                  <Check size={18} color={colors.green} weight="bold" />
                )}
                {emailInvalid && (
                  <X size={18} color={colors.red} weight="bold" />
                )}
              </View>
            </Animated.View>

            {/* Inline error */}
            {emailEmpty && (
              <Text style={styles.errorText}>Enter your email.</Text>
            )}
            {emailBadFormat && (
              <Text style={styles.errorText}>Enter a valid email.</Text>
            )}
          </View>

          {/* Continue button */}
          <TouchableOpacity
            style={[
              styles.continueButton,
              isInteractionDisabled && styles.buttonDisabled,
            ]}
            onPress={handleContinue}
            activeOpacity={0.8}
            disabled={isInteractionDisabled}
            testID="auth.button.continue"
            accessibilityLabel="Continue"
            accessibilityRole="button"
          >
            {checking ? (
              <ActivityIndicator color={colors.accentText} />
            ) : (
              <Text style={styles.continueButtonText}>Continue</Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google button */}
          <TouchableOpacity
            style={[
              styles.googleButton,
              (isInteractionDisabled || googleLoading) && styles.buttonDisabled,
            ]}
            onPress={handleGoogleSignIn}
            activeOpacity={0.85}
            disabled={isInteractionDisabled || googleLoading}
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

          {/* ToS + Privacy links */}
          <Text style={styles.legalText}>
            <Text
              style={styles.legalLink}
              onPress={() => router.push('/(auth)/terms' as any)}
              testID="auth.link.terms"
              accessibilityRole="link"
            >
              Terms of Service
            </Text>
            {'  ·  '}
            <Text
              style={styles.legalLink}
              onPress={() => router.push('/(auth)/privacy' as any)}
              testID="auth.link.privacy"
              accessibilityRole="link"
            >
              Privacy Policy
            </Text>
          </Text>
        </View>
      )}

      {/* ── State ②: Sign In ─────────────────────────────────────────────── */}
      {authState === 'signIn' && (
        <View style={styles.container}>
          {/* Brand */}
          <Text style={styles.brand}>Recall</Text>

          {/* Title area */}
          <View style={styles.titleArea}>
            <Text style={styles.heading}>Welcome back</Text>
          </View>

          {/* Email input — locked */}
          <View style={styles.inputGroup}>
            <Animated.View style={emailOpacity}>
              <View
                style={[
                  styles.inputWrapper,
                  styles.inputWrapperValid,
                ]}
              >
                <Envelope size={18} color={colors.secondaryText} />
                <TextInput
                  value={email}
                  editable={false}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.secondaryText}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  testID="auth.input.email"
                  accessibilityLabel="Email address"
                />
                <Check size={18} color={colors.green} weight="bold" />
              </View>
            </Animated.View>
          </View>

          {/* Password field — slides in */}
          <Animated.View
            entering={fadeEnter()}
            exiting={fadeExit()}
            style={styles.inputGroup}
          >
            <View
              style={[
                styles.inputWrapper,
                focusedField === 'password' && styles.inputWrapperFocused,
              ]}
            >
              <Lock size={18} color={colors.secondaryText} />
              <TextInput
                ref={passwordInputRef}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                placeholder="Enter your password"
                placeholderTextColor={colors.secondaryText}
                secureTextEntry={!showPassword}
                autoCorrect={false}
                autoCapitalize="none"
                autoFocus
                maxLength={128}
                returnKeyType="go"
                onSubmitEditing={handleSignIn}
                style={styles.input}
                testID="auth.input.password"
                accessibilityLabel="Password"
              />
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={{ top: Spacing.sm, bottom: Spacing.sm, left: Spacing.sm, right: Spacing.sm }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                testID="auth.button.togglePassword"
              >
                {showPassword ? (
                  <EyeSlash size={18} color={colors.secondaryText} />
                ) : (
                  <Eye size={18} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
          </Animated.View>

          {/* Sign In button */}
          <TouchableOpacity
            style={[
              styles.continueButton,
              (signingIn || isLockedOut) && styles.buttonDisabled,
            ]}
            onPress={handleSignIn}
            activeOpacity={0.8}
            disabled={signingIn || isLockedOut}
            testID="auth.button.signIn"
            accessibilityLabel="Sign in"
            accessibilityRole="button"
          >
            {signingIn ? (
              <ActivityIndicator color={colors.accentText} />
            ) : isLockedOut ? (
              <Text style={styles.continueButtonText} numberOfLines={1} adjustsFontSizeToFit>
                Try again in {lockoutSeconds}s
              </Text>
            ) : (
              <Text style={styles.continueButtonText}>Sign In</Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google button */}
          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={handleGoogleSignIn}
            activeOpacity={0.85}
            disabled={googleLoading}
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

          {/* Start over link */}
          <TouchableOpacity
            onPress={handleStartOver}
            style={styles.startOverLink}
            accessibilityRole="button"
            accessibilityLabel="Start over"
            testID="auth.button.startOver"
          >
            <Text style={styles.startOverText}>← Start over</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── State ③: Email Sign Up ────────────────────────────────────────── */}
      {authState === 'signUp' && (
        <View style={styles.container}>
          {/* Brand */}
          <Text style={styles.brand}>Recall</Text>

          {/* Title area */}
          <View style={styles.titleArea}>
            <Text style={styles.heading}>Create your account</Text>
          </View>

          {/* Email input — locked */}
          <View style={styles.inputGroup}>
            <Animated.View style={emailOpacity}>
              <View
                style={[
                  styles.inputWrapper,
                  styles.inputWrapperValid,
                ]}
              >
                <Envelope size={18} color={colors.secondaryText} />
                <TextInput
                  value={email}
                  editable={false}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.secondaryText}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  testID="auth.input.email"
                  accessibilityLabel="Email address"
                />
                <Check size={18} color={colors.green} weight="bold" />
              </View>
            </Animated.View>
          </View>

          {/* Full Name field — slides in */}
          <Animated.View
            entering={fadeEnter()}
            exiting={fadeExit()}
            style={styles.inputGroup}
          >
            <View
              style={[
                styles.inputWrapper,
                focusedField === 'fullName' && styles.inputWrapperFocused,
              ]}
            >
              <User size={18} color={colors.secondaryText} />
              <TextInput
                ref={fullNameInputRef}
                value={fullName}
                onChangeText={setFullName}
                onFocus={() => setFocusedField('fullName')}
                onBlur={() => setFocusedField(null)}
                placeholder="Your full name"
                placeholderTextColor={colors.secondaryText}
                autoCapitalize="words"
                autoCorrect={false}
                autoComplete="name"
                maxLength={100}
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                style={styles.input}
                testID="auth.input.fullName"
                accessibilityLabel="Full name"
              />
            </View>
          </Animated.View>

          {/* Password field — slides in */}
          <Animated.View
            entering={fadeEnter(STAGGER_MS)}
            exiting={fadeExit()}
            style={styles.inputGroup}
          >
            <View
              style={[
                styles.inputWrapper,
                focusedField === 'password' && styles.inputWrapperFocused,
                passwordValid && styles.inputWrapperValid,
              ]}
            >
              <Lock size={18} color={colors.secondaryText} />
              <TextInput
                ref={passwordInputRef}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                placeholder="Create a password"
                placeholderTextColor={colors.secondaryText}
                secureTextEntry={!showPassword}
                autoCorrect={false}
                autoCapitalize="none"
                maxLength={128}
                returnKeyType="next"
                style={styles.input}
                testID="auth.input.password"
                accessibilityLabel="Password"
              />
              {passwordValid && (
                <Check size={18} color={colors.green} weight="bold" />
              )}
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={{ top: Spacing.sm, bottom: Spacing.sm, left: Spacing.sm, right: Spacing.sm }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                testID="auth.button.togglePassword"
              >
                {showPassword ? (
                  <EyeSlash size={18} color={colors.secondaryText} />
                ) : (
                  <Eye size={18} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
            <Text style={styles.passwordHint}>
              8+ chars, 1 uppercase, 1 number
            </Text>
          </Animated.View>

          {/* ToS checkbox — slides in */}
          <Animated.View
            entering={fadeEnter(STAGGER_MS * 2)}
            exiting={fadeExit()}
            style={styles.tosRow}
          >
            <TouchableOpacity
              onPress={() => setTosAccepted((v) => !v)}
              style={styles.tosCheckboxTouchable}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityLabel="Agree to terms and privacy policy"
              accessibilityState={{ checked: tosAccepted }}
              testID="auth.checkbox.tos"
            >
              <View
                style={[
                  styles.checkbox,
                  tosAccepted
                    ? styles.checkboxChecked
                    : styles.checkboxUnchecked,
                ]}
              >
                {tosAccepted && (
                  <Check size={12} color={colors.accentText} weight="bold" />
                )}
              </View>
            </TouchableOpacity>
            <Text style={styles.tosText}>
              {'I agree to '}
              <Text
                style={styles.tosLink}
                onPress={() => router.push('/(auth)/terms' as any)}
                accessibilityRole="link"
              >
                Terms
              </Text>
              {' & '}
              <Text
                style={styles.tosLink}
                onPress={() => router.push('/(auth)/privacy' as any)}
                accessibilityRole="link"
              >
                Privacy Policy
              </Text>
            </Text>
          </Animated.View>

          {/* Continue to Setup button */}
          <TouchableOpacity
            style={[
              styles.continueButton,
              (!tosAccepted || !fullName.trim() || !passwordValid) && styles.buttonDisabled,
            ]}
            onPress={handleCreateAccount}
            activeOpacity={0.8}
            disabled={!tosAccepted || !fullName.trim() || !passwordValid || creatingAccount}
            testID="auth.button.createAccount"
            accessibilityLabel="Continue to setup"
            accessibilityRole="button"
          >
            {creatingAccount ? (
              <ActivityIndicator color={colors.accentText} />
            ) : (
              <Text style={styles.continueButtonText}>Continue to Setup</Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google button */}
          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={handleGoogleSignIn}
            activeOpacity={0.85}
            disabled={googleLoading}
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

          {/* Start over link */}
          <TouchableOpacity
            onPress={handleStartOver}
            style={styles.startOverLink}
            accessibilityRole="button"
            accessibilityLabel="Start over"
            testID="auth.button.startOver"
          >
            <Text style={styles.startOverText}>← Start over</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── State ④: Google New User ──────────────────────────────────────── */}
      {authState === 'googleNewUser' && (
        <View style={styles.container}>
          {/* Brand */}
          <Text style={styles.brand}>Recall</Text>

          {/* Title area */}
          <View style={styles.titleArea}>
            <Text style={styles.heading}>Confirm your details</Text>
          </View>

          {/* Google profile card */}
          <Animated.View
            entering={fadeEnter()}
            style={styles.profileCardSpaced}
          >
            <View style={styles.profileAvatar}>
              <GoogleLogo />
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName} numberOfLines={1}>
                {googleUser?.name}
              </Text>
              <Text style={styles.profileEmail} numberOfLines={1}>
                {googleUser?.email}
              </Text>
            </View>
          </Animated.View>

          {/* ToS checkbox — slides in */}
          <Animated.View
            entering={fadeEnter(STAGGER_MS)}
            exiting={fadeExit()}
            style={styles.tosRow}
          >
            <TouchableOpacity
              onPress={() => setTosAccepted((v) => !v)}
              style={styles.tosCheckboxTouchable}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityLabel="Agree to terms and privacy policy"
              accessibilityState={{ checked: tosAccepted }}
              testID="auth.checkbox.tos"
            >
              <View
                style={[
                  styles.checkbox,
                  tosAccepted ? styles.checkboxChecked : styles.checkboxUnchecked,
                ]}
              >
                {tosAccepted && (
                  <Check size={12} color={colors.accentText} weight="bold" />
                )}
              </View>
            </TouchableOpacity>
            <Text style={styles.tosText}>
              {'I agree to '}
              <Text
                style={styles.tosLink}
                onPress={() => router.push('/(auth)/terms' as any)}
                accessibilityRole="link"
              >
                Terms
              </Text>
              {' & '}
              <Text
                style={styles.tosLink}
                onPress={() => router.push('/(auth)/privacy' as any)}
                accessibilityRole="link"
              >
                Privacy Policy
              </Text>
            </Text>
          </Animated.View>

          {/* Continue to Setup button */}
          <TouchableOpacity
            style={[
              styles.continueButton,
              !tosAccepted && styles.buttonDisabled,
            ]}
            onPress={handleGoogleConfirm}
            activeOpacity={0.8}
            disabled={!tosAccepted}
            testID="auth.button.googleConfirm"
            accessibilityLabel="Continue to setup"
            accessibilityRole="button"
          >
            <Text style={styles.continueButtonText}>Continue to Setup</Text>
          </TouchableOpacity>

          {/* Start over link — signs out Google session first */}
          <TouchableOpacity
            onPress={handleStartOver}
            style={styles.startOverLink}
            accessibilityRole="button"
            accessibilityLabel="Start over"
            testID="auth.button.startOver"
          >
            <Text style={styles.startOverText}>← Start over</Text>
          </TouchableOpacity>
        </View>
      )}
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
      paddingVertical: Spacing.smd,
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
      paddingVertical: Spacing.smd,
    },
    googleButtonText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    divider: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: Spacing.smd,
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
    },
    legalLink: {
      color: colors.secondaryText,
      fontFamily: FontFamily.semiBold,
    },
    startOverLink: {
      alignSelf: 'center',
      marginTop: Spacing.xl,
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
      color: colors.secondaryText,
      fontFamily: FontFamily.semiBold,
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
