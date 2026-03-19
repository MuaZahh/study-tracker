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
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import * as SplashScreen from 'expo-splash-screen';
import * as db from '@/src/services/supabaseService';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  return 'Something went wrong. Please try again.';
}

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { reset, updateData } = useOnboarding();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lastSignInTime = useRef<number>(0);
  const lastGoogleSignInTime = useRef<number>(0);

  const [submitted, setSubmitted] = useState(false);
  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const emailValid = emailTouched && isValidEmail(email);
  const emailInvalid = submitted && !isValidEmail(email);
  const passwordValid = password.length >= 8;
  const passwordInvalid = submitted && !passwordValid;

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(false);
    setGoogleLoading(false);
  }, []));

  const handleGoogleSignIn = async () => {
    if (Date.now() - lastGoogleSignInTime.current < 2000) return;
    lastGoogleSignInTime.current = Date.now();
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) return; // user cancelled
      if (result.isExistingUser) {
        router.replace('/(tabs)' as any);
        return;
      }
      // Has Google account but never finished onboarding — resume it
      reset();
      updateData({ isGoogleAuth: true });
      router.push('/(auth)/onboarding/step1-boards');
    } catch (err: any) {
      alert('Google Sign-In Failed', toUserMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignIn = async () => {
    if (Date.now() - lastSignInTime.current < 2000) return;
    lastSignInTime.current = Date.now();
    setSubmitted(true);
    if (!isValidEmail(email) || !passwordValid) return;
    setLoading(true);
    try {
      await signIn(email.trim(), password);
    } catch (error: any) {
      alert('Sign In Failed', toUserMessage(error));
      setLoading(false);
    }
  };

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
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {showPassword ? (
                  <EyeSlash size={18} color={colors.secondaryText} />
                ) : (
                  <Eye size={18} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(auth)/forgot-password')}
            style={styles.forgotRow}
            testID="sign-in.link.forgot-password"
          >
            <Text style={styles.forgotLink}>Forgot Password?</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomSection}>
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleSignIn}
          activeOpacity={0.8}
          disabled={loading}
          testID="sign-in.button.submit"
        >
          {loading ? (
            <ActivityIndicator color={colors.accentText} />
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

        </View>
      </KeyboardAwareScrollView>

      {/* Switch link — pinned to bottom */}
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Don't have an account?{' '}</Text>
        <TouchableOpacity
          onPress={() => router.replace('/(auth)/sign-up')}
          testID="sign-in.link.sign-up"
          activeOpacity={0.7}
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
    forgotRow: {
      alignSelf: 'flex-end',
      marginBottom: Spacing.sm,
      marginTop: Spacing.xs,
    },
    forgotLink: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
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
      paddingVertical: Spacing.md + 2,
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
      height: 1,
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
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 2,
    },
    googleButtonText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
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
