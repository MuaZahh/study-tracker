import React, { useState, useMemo, useRef } from 'react';
import Svg, { Path } from 'react-native-svg';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {User, Envelope, Lock, Eye, EyeSlash, Check} from 'phosphor-react-native';
import GoogleLogo from '@/src/components/common/GoogleLogo';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { checkEmailExists, signOut as dbSignOut } from '@/src/services/supabaseService';
import * as db from '@/src/services/supabaseService';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';


function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  return 'Unable to create account. Please check your connection and try again.';
}

export default function SignUpScreen() {
  const router = useRouter();
  const { setPendingOAuthFlow } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { updateData, reset } = useOnboarding();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [checking, setChecking] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [emailTosAccepted, setEmailTosAccepted] = useState(false);
  const [googleTosAccepted, setGoogleTosAccepted] = useState(false);
  const navigatingRef = useRef(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const nameValid = fullName.trim().length >= 2;
  const emailValid = emailTouched && isValidEmail(email);
  const passwordValid = password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);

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
        // Existing user on sign-up — session is already valid from Google OAuth.
        // Just release the lock and let routing handle it (routes to tabs).
        if (__DEV__) console.log('[SignUp] Google OAuth: existing user, signing in directly');
        setPendingOAuthFlow(false);
        return;
      }
      // Flow 2: New user — keep pendingOAuthFlow=true to prevent auto-routing
      // during onboarding. The session is active (Google created it).
      // Step 4 will clear pendingOAuthFlow when onboarding completes.
      reset();
      updateData({ isGoogleAuth: true });
      router.push('/(auth)/onboarding/step1-boards');
    } catch (err: any) {
      setPendingOAuthFlow(false);
      alert('Google Sign-Up Failed', toUserMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  }, 2000);

  const handleSignUp = useDebouncePress(async () => {
    if (navigatingRef.current || checking) return;
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      alert('Missing Info', 'Please fill in all fields.');
      return;
    }
    if (!isValidEmail(email)) {
      alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      alert('Weak Password', 'Password must be at least 8 characters.');
      return;
    }
    if (!/[A-Z]/.test(password)) {
      alert('Weak Password', 'Password must contain at least one uppercase letter.');
      return;
    }
    if (!/[0-9]/.test(password)) {
      alert('Weak Password', 'Password must contain at least one number.');
      return;
    }

    // Check if email already exists (read-only RPC — no account created)
    setChecking(true);
    try {
      const exists = await checkEmailExists(email.trim());
      if (exists) {
        alert(
          'Email Already Registered',
          'An account with this email already exists. Please sign in instead.',
          [
            { text: 'Sign In', onPress: () => router.replace('/(auth)/sign-in') },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
        return;
      }
    } catch {
      alert('Connection Error', 'Could not verify email. Please check your connection and try again.');
      return;
    } finally {
      setChecking(false);
    }

    reset();
    updateData({
      credentials: {
        email: email.trim(),
        password,
        fullName: fullName.trim(),
      },
    });
    navigatingRef.current = true;
    router.push('/(auth)/onboarding/step1-boards');
    setTimeout(() => { navigatingRef.current = false; }, 1000);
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
          <Text style={styles.heading}>Create Account</Text>
          <Text style={styles.subtitle}>
            Let's get you set up and ready to crush your exams.
          </Text>
        </View>

        <View style={styles.formArea}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>FULL NAME</Text>
            <View style={[
              styles.inputWrapper,
              focusedField === 'name' && styles.inputWrapperFocused,
              nameValid && styles.inputWrapperValid,
            ]}>
              <User size={18} color={colors.secondaryText} />
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                maxLength={30}
                placeholder="Enter your full name"
                placeholderTextColor={colors.secondaryText}
                autoCapitalize="words"
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                testID="sign-up.input.name"
              />
              {nameValid && <Check size={18} color={colors.green} weight="bold" />}
            </View>
            <Text style={styles.charCount}>{fullName.length}/30</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>EMAIL</Text>
            <View style={[
              styles.inputWrapper,
              focusedField === 'email' && styles.inputWrapperFocused,
              emailValid && styles.inputWrapperValid,
            ]}>
              <Envelope size={18} color={colors.secondaryText} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocusedField('email')}
                onBlur={() => { setFocusedField(null); setEmailTouched(true); }}
                placeholder="you@example.com"
                placeholderTextColor={colors.secondaryText}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={320}
                testID="sign-up.input.email"
              />
              {emailValid && <Check size={18} color={colors.green} weight="bold" />}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={[
              styles.inputWrapper,
              focusedField === 'password' && styles.inputWrapperFocused,
              passwordValid && styles.inputWrapperValid,
            ]}>
              <Lock size={18} color={colors.secondaryText} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="At least 8 characters"
                placeholderTextColor={colors.secondaryText}
                secureTextEntry={!showPassword}
                autoCorrect={false}
                autoCapitalize="none"
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                maxLength={128}
                testID="sign-up.input.password"
              />
              {passwordValid && <Check size={18} color={colors.green} weight="bold" />}
              <TouchableOpacity
                onPress={() => setShowPassword(prev => !prev)}
                hitSlop={{ top: Spacing.sm, bottom: Spacing.sm, left: Spacing.sm, right: Spacing.sm }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                testID="sign-up.button.toggle-password"
              >
                {showPassword ? (
                  <EyeSlash size={18} color={colors.secondaryText} />
                ) : (
                  <Eye size={18} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
            <Text style={styles.passwordHint}>
              8+ characters, one uppercase letter, one number.
            </Text>
          </View>
        </View>

        <View style={styles.bottomSection}>

        {/* Email ToS consent checkbox */}
        <TouchableOpacity
          style={styles.tosRow}
          onPress={() => setEmailTosAccepted((prev) => !prev)}
          activeOpacity={0.7}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: emailTosAccepted }}
        >
          <View style={[styles.tosCheckbox, emailTosAccepted && styles.tosCheckboxChecked]}>
            {emailTosAccepted && (
              <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                <Path d="M2 6L5 9L10 3" stroke={colors.accentText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </View>
          <Text style={styles.tosText}>
            I agree to the{' '}
            <Text style={styles.tosLink} onPress={() => router.push('/(auth)/terms' as any)} accessibilityRole="link">
              Terms of Service
            </Text>{' '}and{' '}
            <Text style={styles.tosLink} onPress={() => router.push('/(auth)/privacy' as any)} accessibilityRole="link">
              Privacy Policy
            </Text>
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, (!nameValid || !emailValid || !passwordValid || !emailTosAccepted || checking || googleLoading) && styles.buttonDisabled]}
          onPress={handleSignUp}
          activeOpacity={0.8}
          disabled={!nameValid || !emailValid || !passwordValid || !emailTosAccepted || checking || googleLoading}
          testID="sign-up.button.submit"
          accessibilityLabel="Sign up"
          accessibilityRole="button"
        >
          {checking ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.buttonText}>Continue</Text>
          )}
        </TouchableOpacity>

        {/* OR divider */}
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Google ToS consent checkbox */}
        <TouchableOpacity
          style={styles.tosRow}
          onPress={() => setGoogleTosAccepted((prev) => !prev)}
          activeOpacity={0.7}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: googleTosAccepted }}
        >
          <View style={[styles.tosCheckbox, googleTosAccepted && styles.tosCheckboxChecked]}>
            {googleTosAccepted && (
              <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                <Path d="M2 6L5 9L10 3" stroke={colors.accentText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </View>
          <Text style={styles.tosText}>
            I agree to the{' '}
            <Text style={styles.tosLink} onPress={() => router.push('/(auth)/terms' as any)} accessibilityRole="link">
              Terms of Service
            </Text>{' '}and{' '}
            <Text style={styles.tosLink} onPress={() => router.push('/(auth)/privacy' as any)} accessibilityRole="link">
              Privacy Policy
            </Text>
          </Text>
        </TouchableOpacity>

        {/* Google button */}
        <TouchableOpacity
          style={[styles.googleButton, (!googleTosAccepted || googleLoading || checking) && styles.buttonDisabled]}
          onPress={handleGoogleSignIn}
          activeOpacity={0.85}
          disabled={!googleTosAccepted || googleLoading || checking}
          testID="sign-up.button.google"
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

        {/* Switch link */}
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>Already have an account?{' '}</Text>
          <TouchableOpacity
            onPress={() => router.replace('/(auth)/sign-in')}
            testID="sign-up.link.sign-in"
            activeOpacity={0.7}
            accessibilityRole="link"
            accessibilityLabel="Go to sign in"
          >
            <Text style={styles.switchLink}>Sign In</Text>
          </TouchableOpacity>
        </View>

        </View>
      </KeyboardAwareScrollView>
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
      paddingTop: Spacing.md,
      paddingBottom: Spacing.lg,
    },
    brand: {
      ...Typography.overline,
      color: colors.primaryText,
      letterSpacing: 0.1 * ms(11, 0.3),
      marginBottom: Spacing.smd,
    },
    titleArea: {
      marginBottom: Spacing.smd,
    },
    heading: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    subtitle: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      lineHeight: ms(18, 0.3),
    },
    formArea: {
      gap: 0,
    },
    inputGroup: {
      marginBottom: Spacing.smd,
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
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    charCount: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: Spacing.xs,
    },
    passwordHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.sm,
    },
    // Bottom section
    bottomSection: {
      marginTop: Spacing.smd,
      paddingBottom: Spacing.sm,
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.smd,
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
    tosRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.smd,
    },
    tosCheckbox: {
      width: ms(22),
      height: ms(22),
      borderRadius: BorderRadius.sm,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tosCheckboxChecked: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    tosText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      flex: 1,
      lineHeight: ms(18, 0.3),
    },
    tosLink: {
      color: colors.accent,
      fontFamily: FontFamily.semiBold,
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
      paddingVertical: Spacing.smd,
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
      marginTop: Spacing.md,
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
