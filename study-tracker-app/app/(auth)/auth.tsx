import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Envelope, Check, X } from 'phosphor-react-native';
import * as SplashScreen from 'expo-splash-screen';
import GoogleLogo from '@/src/components/common/GoogleLogo';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import * as db from '@/src/services/supabaseService';

// ── State machine ────────────────────────────────────────────────────────────

type AuthState = 'initial' | 'signIn' | 'signUp' | 'googleNewUser';

// ── Helpers ──────────────────────────────────────────────────────────────────

const isValidEmail = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// ── Component ────────────────────────────────────────────────────────────────

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // State machine
  const [authState, setAuthState] = useState<AuthState>('initial');

  // Email field
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [checking, setChecking] = useState(false);

  const emailInputRef = useRef<TextInput>(null);

  // Derived validation
  const emailValid = emailTouched && isValidEmail(email);
  const emailInvalid = submitted && !isValidEmail(email);

  // Auto-focus email on mount + hide splash
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(() => {
      emailInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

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
    } catch {
      alert(
        'Connection Error',
        'Check your connection and try again.',
      );
    } finally {
      setChecking(false);
    }
  }, 2000);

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
            <Text style={styles.heading}>Sign in or create{'\n'}an account</Text>
          </View>

          {/* Email input */}
          <View style={styles.inputGroup}>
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

            {/* Inline error */}
            {emailInvalid && (
              <Text style={styles.errorText}>
                Please enter a valid email address.
              </Text>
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

          {/* Google icon button */}
          <TouchableOpacity
            style={[
              styles.googleButton,
              isInteractionDisabled && styles.buttonDisabled,
            ]}
            onPress={() => {
              // Google OAuth — handled in Task 5 (State ④ googleNewUser)
            }}
            activeOpacity={0.85}
            disabled={isInteractionDisabled}
            testID="auth.button.google"
            accessibilityLabel="Continue with Google"
            accessibilityRole="button"
          >
            <GoogleLogo />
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

      {/* ── State ②: Sign In — implemented in Task 3 ─────────────────────── */}
      {authState === 'signIn' && null}

      {/* ── State ③: Email Sign Up — implemented in Task 4 ───────────────── */}
      {authState === 'signUp' && null}

      {/* ── State ④: Google New User — implemented in Task 5 ─────────────── */}
      {authState === 'googleNewUser' && null}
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
      paddingBottom: Spacing.lg,
    },
    container: {
      flex: 1,
      justifyContent: 'center',
    },
    brand: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    titleArea: {
      marginBottom: Spacing.xl,
    },
    heading: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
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
      paddingVertical: Spacing.mld,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    continueButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    buttonDisabled: {
      opacity: 0.4,
    },
    googleButton: {
      width: 52,
      height: 52,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginBottom: Spacing.xl,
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
  });
