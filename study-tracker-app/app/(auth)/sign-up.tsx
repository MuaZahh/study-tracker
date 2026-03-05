import React, { useState, useMemo } from 'react';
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
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

export default function SignUpScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { alert } = useAlert();
  const { updateData, reset } = useOnboarding();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const handleSignUp = () => {
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      alert('Error', 'Please fill in all fields.');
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
    // Clear any previous onboarding data, then store credentials
    reset();
    updateData({
      credentials: {
        email: email.trim(),
        password,
        fullName: fullName.trim(),
      },
    });
    router.push('/(auth)/onboarding/step1-boards');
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
        >
          <View style={styles.inner}>
            <StepProgressBar currentStep={1} />

            <View style={styles.heroSection}>
              <Text style={styles.heroSubtitle}>Welcome to Study Tracker. Let's get you set up and ready to crush your exams.</Text>
            </View>

            <View style={styles.form}>
              <Text style={styles.label}>Full Name</Text>
              <View style={styles.nameFieldWrapper}>
                <TextInput
                  style={styles.nameInput}
                  value={fullName}
                  onChangeText={setFullName}
                  maxLength={30}
                  placeholder="Enter your full name"
                  placeholderTextColor={colors.secondaryText}
                  autoCapitalize="words"
                />
                <Text style={styles.charCount}>{fullName.length}/30</Text>
              </View>

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Enter your email"
                placeholderTextColor={colors.secondaryText}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={styles.label}>Password</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor={colors.secondaryText}
                  secureTextEntry={!showPassword}
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowPassword(prev => !prev)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={colors.secondaryText} />
                  ) : (
                    <Eye size={20} color={colors.secondaryText} />
                  )}
                </TouchableOpacity>
              </View>
              <Text style={styles.passwordHint}>Must be 8+ characters with an uppercase letter and a number.</Text>

              <TouchableOpacity
                style={styles.button}
                onPress={handleSignUp}
                activeOpacity={0.8}
              >
                <Text style={styles.buttonText}>Continue</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.spacer} />

            <TouchableOpacity
              style={styles.switchRow}
              onPress={() => router.replace('/(auth)/sign-in')}
            >
              <Text style={styles.switchText}>
                Already have an account? <Text style={styles.switchLink}>Sign In</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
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
      marginTop: Spacing.md,
      marginBottom: Spacing.lg,
      paddingRight: Spacing.xl,
    },
    heroSubtitle: {
      ...Typography.h2,
      color: colors.primaryText,
      lineHeight: ms(30),
    },
    form: {
      gap: 0,
    },
    label: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    input: {
      backgroundColor: colors.white,
      borderRadius: BorderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    nameFieldWrapper: {
      marginBottom: Spacing.sm,
    },
    nameInput: {
      backgroundColor: colors.white,
      borderRadius: BorderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    charCount: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: 4,
    },
    passwordWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: Spacing.xs,
    },
    passwordInput: {
      flex: 1,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    eyeButton: {
      paddingHorizontal: Spacing.md,
    },
    passwordHint: {
      fontSize: 13,
      fontWeight: '400',
      color: isDark ? '#AAAAAA' : '#555555',
      marginBottom: Spacing.lg,
    },
    button: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 6,
      alignItems: 'center',
      marginTop: Spacing.sm,
    },
    buttonText: {
      ...Typography.button,
    },
    spacer: {
      flex: 1,
    },
    switchRow: {
      alignItems: 'center',
      paddingVertical: Spacing.lg,
    },
    switchText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    switchLink: {
      color: colors.focusBlue,
      fontWeight: '600',
    },
  });
