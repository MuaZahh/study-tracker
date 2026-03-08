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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {User, Envelope, Lock, Eye, EyeSlash} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';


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
