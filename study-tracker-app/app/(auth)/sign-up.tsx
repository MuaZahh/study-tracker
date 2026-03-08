import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as db from '@/src/services/supabaseService';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {User, Envelope, Lock, Eye, EyeSlash} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </Svg>
  );
}

export default function SignUpScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { updateData, reset } = useOnboarding();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigatingRef = useRef(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const emailError = emailTouched && email.length > 0 && !isValidEmail(email);

  const handleSignUp = () => {
    if (navigatingRef.current) return;
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      alert('Error', 'Please fill in all fields.');
      return;
    }
    if (!isValidEmail(email)) {
      alert('Error', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      alert('Error', 'Password must be at least 8 characters.');
      return;
    }
    if (!/[A-Z]/.test(password)) {
      alert('Error', 'Password must contain at least one uppercase letter.');
      return;
    }
    if (!/[0-9]/.test(password)) {
      alert('Error', 'Password must contain at least one number.');
      return;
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
  };

  const handleGoogleSignUp = async () => {
    if (googleLoading || navigatingRef.current) return;
    setGoogleLoading(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) {
        setGoogleLoading(false); // user cancelled
        return;
      }
      reset();
      updateData({ isGoogleAuth: true });
      setGoogleLoading(false);
      navigatingRef.current = true;
      router.push('/(auth)/onboarding/step1-boards');
      setTimeout(() => { navigatingRef.current = false; }, 1000);
    } catch (err: any) {
      setGoogleLoading(false);
      alert('Google Sign-In Failed', err.message ?? 'Something went wrong.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.inner}>
            <StepProgressBar currentStep={1} />

            <View style={styles.heroSection}>
              <Text style={styles.heading}>Create Account</Text>
              <Text style={styles.subtitle}>
                Let's get you set up and ready to crush your exams.
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Full Name</Text>
                <View style={styles.inputWrapper}>
                  <User size={18} color={colors.secondaryText} />
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    maxLength={30}
                    placeholder="Enter your full name"
                    placeholderTextColor={colors.grayDark}
                    autoCapitalize="words"
                  />
                </View>
                <Text style={styles.charCount}>{fullName.length}/30</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputWrapper, emailError && styles.inputWrapperError]}>
                  <Envelope size={18} color={emailError ? colors.destructiveRed : colors.secondaryText} />
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    onBlur={() => setEmailTouched(true)}
                    placeholder="you@example.com"
                    placeholderTextColor={colors.grayDark}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                {emailError && (
                  <Text style={styles.errorHint}>Please enter a valid email address.</Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.inputWrapper}>
                  <Lock size={18} color={colors.secondaryText} />
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="At least 8 characters"
                    placeholderTextColor={colors.grayDark}
                    secureTextEntry={!showPassword}
                    autoCorrect={false}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(prev => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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

              {/* OR divider */}
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Google button */}
              <TouchableOpacity
                style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
                onPress={handleGoogleSignUp}
                activeOpacity={0.85}
                disabled={googleLoading}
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

              <TouchableOpacity
                style={styles.button}
                onPress={handleSignUp}
                activeOpacity={0.8}
              >
                <Text style={styles.buttonText}>Continue</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.spacer} />

            <View style={styles.switchRow}>
              <Text style={styles.switchText}>
                Already have an account?{' '}
                <Text style={styles.switchLink} onPress={() => router.replace('/(auth)/sign-in')}>
                  Sign In
                </Text>
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    flex: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
    },
    inner: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
    },
    heroSection: {
      marginTop: Spacing.xl + Spacing.md,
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
      lineHeight: 22,
    },
    form: {
      gap: 0,
    },
    inputGroup: {
      marginBottom: Spacing.md,
    },
    label: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      marginBottom: 6,
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    inputWrapperError: {
      borderColor: colors.destructiveRed,
    },
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    charCount: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: 4,
    },
    passwordHint: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 6,
    },
    errorHint: {
      ...Typography.bodySmall,
      color: colors.destructiveRed,
      marginTop: 6,
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 2,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: Spacing.sm,
    },
    buttonDisabled: {
      opacity: 0.6,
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
      marginTop: Spacing.sm,
    },
    googleButtonText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    buttonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    spacer: {
      flex: 1,
      minHeight: Spacing.sm,
    },
    switchRow: {
      alignItems: 'center',
      paddingVertical: Spacing.md,
    },
    switchText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    switchLink: {
      ...Typography.bodyBold,
      color: colors.accent,
    },
  });
