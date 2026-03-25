import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Envelope, Lock, Eye, EyeSlash, Check, X } from 'phosphor-react-native';
import { useFocusEffect } from '@react-navigation/native';
import GoogleLogo from '@/src/components/common/GoogleLogo';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';

import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import * as SplashScreen from 'expo-splash-screen';
import * as db from '@/src/services/supabaseService';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  return 'Unable to sign in. Please check your connection and try again.';
}

// Module-level flag survives component remount after signOut
let pendingNewUserAlert = false;

export default function SignInScreen() {
  const router = useRouter();
  const { signIn, signOut, setPendingOAuthFlow } = useAuth();

  const { colors } = useTheme();
  const { alert } = useAlert();

  // Show "no account" alert after remount (signOut causes remount)
  useEffect(() => {
    if (pendingNewUserAlert) {
      pendingNewUserAlert = false;
      alert('No Account Found', 'It looks like you don\'t have an account yet. Please sign up first.', [
        { text: 'Go to Sign Up', onPress: () => router.replace('/(auth)/sign-up') },
        { text: 'Cancel' },
      ]);
    }
  }, []);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [submitted, setSubmitted] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const lockoutTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const emailValid = emailTouched && isValidEmail(email);
  const emailInvalid = submitted && !isValidEmail(email);
  const passwordValid = password.length >= 8;
  const passwordInvalid = submitted && !passwordValid;
  const isLockedOut = lockoutSeconds > 0;

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Lockout countdown timer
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

  useFocusEffect(useCallback(() => {
    setLoading(false);
    setGoogleLoading(false);
  }, []));

  const handleGoogleSignIn = useDebouncePress(async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    // Block auto-routing while we handle the OAuth result
    setPendingOAuthFlow(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) {
        // User cancelled — release the lock
        setPendingOAuthFlow(false);
        return;
      }
      if (result.isExistingUser) {
        // Flow 3: Existing user — release the lock and let AuthContext route to tabs.
        if (__DEV__) console.log('[SignIn] Google OAuth: existing user detected, releasing lock');
        setPendingOAuthFlow(false);
        return;
      }
      if (__DEV__) console.log('[SignIn] Google OAuth: NEW user detected, redirecting to sign-up');
      // Set flag before signOut — signOut causes remount, useEffect picks up the flag
      pendingNewUserAlert = true;
      try {
        await signOut();
      } catch {
        // signOut failed — reset the flag so it doesn't stick permanently
        pendingNewUserAlert = false;
      }
      setPendingOAuthFlow(false);
      return;
    } catch (err: any) {
      setPendingOAuthFlow(false);
      alert('Google Sign-In Failed', toUserMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  }, 2000);

  const handleSignIn = useDebouncePress(async () => {
    setSubmitted(true);
    if (!isValidEmail(email) || !passwordValid || isLockedOut) return;
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      setFailedAttempts(0);
      setLockoutUntil(null);
    } catch (error: any) {
      alert('Sign In Failed', toUserMessage(error));
      setFailedAttempts(prev => {
        const next = prev + 1;
        if (next >= 5) {
          setLockoutUntil(Date.now() + 30000);
        }
        return next;
      });
      setLoading(false);
    }
  }, 2000);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        bottomOffset={20}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        <Text style={styles.brand}>Recall</Text>

        <View style={styles.titleArea}>
          <Text style={styles.heading}>Welcome</Text>
          <Text style={styles.subtitle}>Sign in to your account</Text>
        </View>

        <View style={styles.formArea}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>EMAIL</Text>
            <View style={[
              styles.inputWrapper,
              focusedField === 'email' && styles.inputWrapperFocused,
              emailValid && styles.inputWrapperValid,
              emailInvalid && styles.inputWrapperError,
            ]}>
              <Envelope size={18} color={emailInvalid ? colors.red : colors.secondaryText} />
              <TextInput
                value={email}
                onChangeText={(v) => { setEmail(v); setSubmitted(false); }}
                onFocus={() => setFocusedField('email')}
                onBlur={() => { setFocusedField(null); setEmailTouched(true); }}
                placeholder="you@example.com"
                placeholderTextColor={colors.secondaryText}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={320}
                style={styles.input}
                testID="sign-in.input.email"
              />
              {emailValid && <Check size={18} color={colors.green} weight="bold" />}
              {emailInvalid && <X size={18} color={colors.red} weight="bold" />}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={[
              styles.inputWrapper,
              focusedField === 'password' && styles.inputWrapperFocused,
              passwordValid && styles.inputWrapperValid,
              passwordInvalid && styles.inputWrapperError,
            ]}>
              <Lock size={18} color={passwordInvalid ? colors.red : colors.secondaryText} />
              <TextInput
                value={password}
                onChangeText={(v) => { setPassword(v); setSubmitted(false); }}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                placeholder="Enter your password"
                placeholderTextColor={colors.secondaryText}
                secureTextEntry={!showPassword}
                autoCorrect={false}
                autoCapitalize="none"
                maxLength={128}
                style={styles.input}
                testID="sign-in.input.password"
              />
              {passwordValid && <Check size={18} color={colors.green} weight="bold" />}
              {passwordInvalid && <X size={18} color={colors.red} weight="bold" />}
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={{ top: Spacing.sm, bottom: Spacing.sm, left: Spacing.sm, right: Spacing.sm }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                testID="sign-in.button.toggle-password"
              >
                {showPassword ? (
                  <EyeSlash size={18} color={colors.secondaryText} />
                ) : (
                  <Eye size={18} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
          </View>

        </View>

        <View style={styles.bottomSection}>
        <TouchableOpacity
          style={[styles.button, (loading || isLockedOut || googleLoading) && styles.buttonDisabled]}
          onPress={handleSignIn}
          activeOpacity={0.8}
          disabled={loading || isLockedOut || googleLoading}
          testID="sign-in.button.submit"
          accessibilityLabel="Sign in"
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color={colors.accentText} />
          ) : isLockedOut ? (
            <Text style={styles.buttonText} numberOfLines={1} adjustsFontSizeToFit>Too many attempts. Try again in {lockoutSeconds}s</Text>
          ) : (
            <Text style={styles.buttonText}>Sign In</Text>
          )}
        </TouchableOpacity>

        {/* OR divider */}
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
          testID="sign-in.button.google"
          accessibilityLabel="Continue with Google"
          accessibilityRole="button"
        >
          {googleLoading ? (
            <ActivityIndicator size="small" color={colors.secondaryText} />
          ) : (
            <>
              <GoogleLogo />
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.tosHint}>
          By signing in, you agree to our{' '}
          <Text style={styles.tosLink} onPress={() => router.push('/(auth)/terms' as any)} accessibilityRole="link">
            Terms of Service
          </Text>{' '}and{' '}
          <Text style={styles.tosLink} onPress={() => router.push('/(auth)/privacy' as any)} accessibilityRole="link">
            Privacy Policy
          </Text>
        </Text>

        </View>
      </KeyboardAwareScrollView>

      {/* Switch link — pinned to bottom */}
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Don't have an account?{' '}</Text>
        <TouchableOpacity
          onPress={() => router.replace('/(auth)/sign-up')}
          testID="sign-in.link.sign-up"
          activeOpacity={0.7}
          accessibilityRole="link"
          accessibilityLabel="Go to sign up"
        >
          <Text style={styles.switchLink}>Sign Up</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.lg,
    },
    brand: {
      ...Typography.overline,
      color: colors.primaryText,
      letterSpacing: 0.1 * ms(11, 0.3),
      marginBottom: Spacing.xl,
    },
    titleArea: {
      marginBottom: Spacing.lg,
    },
    heading: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    formArea: {
      gap: 0,
    },
    inputGroup: {
      marginBottom: Spacing.md,
    },
    label: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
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
      borderWidth: 1.5,
      borderColor: colors.accent + '4D',
    },
    inputWrapperValid: {
      borderWidth: 1.5,
      borderColor: colors.green + '4D',
    },
    inputWrapperError: {
      borderWidth: 1.5,
      borderColor: colors.red + '4D',
    },
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    // Bottom section
    bottomSection: {
      marginTop: Spacing.lg,
      paddingBottom: Spacing.lg,
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.mld,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonDisabled: {
      opacity: 0.4,
    },
    buttonText: {
      ...Typography.button,
      color: colors.accentText,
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
    googleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.mld,
    },
    googleButtonText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    tosHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.smd,
      lineHeight: ms(18, 0.3),
    },
    tosLink: {
      color: colors.accent,
      fontFamily: FontFamily.semiBold,
    },
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: Spacing.lg,
      gap: Spacing.xs,
    },
    switchText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    switchLink: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
