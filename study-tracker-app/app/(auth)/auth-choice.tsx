import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Envelope } from 'phosphor-react-native';
import GoogleLogo from '@/src/components/common/GoogleLogo';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';

export default function AuthChoiceScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { reset, updateData } = useOnboarding();
  const [googleLoading, setGoogleLoading] = useState(false);
  const lastGoogleTime = useRef<number>(0);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleGoogleSignUp = async () => {
    if (Date.now() - lastGoogleTime.current < 2000) return;
    lastGoogleTime.current = Date.now();
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) return; // user cancelled
      if (result.isExistingUser) {
        router.replace('/(tabs)' as any);
        return;
      }
      // New user — session active, onboarded=false keeps us in auth group
      reset();
      updateData({ isGoogleAuth: true });
      router.push('/(auth)/onboarding/step1-boards');
    } catch {
      alert('Google Sign-Up Failed', 'Something went wrong. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSignUp = () => {
    router.push('/(auth)/sign-up');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heading}>Create your account</Text>
          <Text style={styles.subtitle}>Choose how you'd like to get started.</Text>
        </View>

        <View style={styles.options}>
          {/* Google */}
          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={handleGoogleSignUp}
            activeOpacity={0.85}
            disabled={googleLoading}
            testID="auth-choice.button.google"
          >
            {googleLoading ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <GoogleLogo />
            )}
            <Text style={styles.googleButtonText}>Continue with Google</Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Email */}
          <TouchableOpacity
            style={styles.emailButton}
            onPress={handleEmailSignUp}
            activeOpacity={0.85}
            testID="auth-choice.button.email"
          >
            <Envelope size={20} color={colors.accentText} />
            <Text style={styles.emailButtonText}>Continue with Email</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Already have an account?{' '}
            <Text style={styles.footerLink} onPress={() => router.replace('/(auth)/sign-in')} testID="auth-choice.link.sign-in">
              Sign In
            </Text>
          </Text>
        </View>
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
    content: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
      justifyContent: 'space-between',
      paddingBottom: Spacing.xl,
    },
    hero: {
      paddingTop: Spacing.xl * 2,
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
    options: {},
    googleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md + 4,
      minHeight: ms(56),
    },
    buttonDisabled: {
      opacity: 0.4,
    },
    googleButtonText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    emailButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md + 4,
      minHeight: ms(56),
    },
    emailButtonText: {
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
    footer: {
      alignItems: 'center',
    },
    footerText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    footerLink: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
