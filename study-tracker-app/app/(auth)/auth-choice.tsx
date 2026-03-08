import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Envelope, ArrowLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, ms } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </Svg>
  );
}

export default function AuthChoiceScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { reset, updateData } = useOnboarding();
  const [googleLoading, setGoogleLoading] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleGoogleSignUp = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) {
        setGoogleLoading(false);
        return;
      }
      reset();
      updateData({ isGoogleAuth: true });
      setGoogleLoading(false);
      router.push('/(auth)/onboarding/step1-boards');
    } catch (err: any) {
      setGoogleLoading(false);
      alert('Google Sign-Up Failed', err.message ?? 'Something went wrong.');
    }
  };

  const handleEmailSignUp = () => {
    router.push('/(auth)/sign-up');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
        <ArrowLeft size={ms(22)} color={colors.primaryText} />
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.brand}>Recall</Text>
          <Text style={styles.heading}>Create your account</Text>
          <Text style={styles.subtitle}>Choose how you'd like to get started.</Text>
        </View>

        <View style={styles.options}>
          {/* Google */}
          <TouchableOpacity
            style={[styles.option, googleLoading && styles.optionDisabled]}
            onPress={handleGoogleSignUp}
            activeOpacity={0.85}
            disabled={googleLoading}
          >
            {googleLoading ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <GoogleLogo />
            )}
            <Text style={styles.optionText}>Continue with Google</Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Email */}
          <TouchableOpacity
            style={[styles.option, styles.optionEmail]}
            onPress={handleEmailSignUp}
            activeOpacity={0.85}
          >
            <Envelope size={20} color={colors.accentText} />
            <Text style={[styles.optionText, styles.optionEmailText]}>Continue with Email</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Already have an account?{' '}
            <Text style={styles.footerLink} onPress={() => router.replace('/(auth)/sign-in')}>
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
    backBtn: {
      padding: Spacing.md,
      paddingLeft: sw(20),
      alignSelf: 'flex-start',
    },
    content: {
      flex: 1,
      paddingHorizontal: sw(24),
      justifyContent: 'space-between',
      paddingBottom: Spacing.xl,
    },
    hero: {
      paddingTop: Spacing.xl,
    },
    brand: {
      ...Typography.h2,
      color: colors.accent,
      marginBottom: Spacing.xl,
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
    options: {
      gap: 0,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 4,
      borderWidth: 1,
      borderColor: colors.border,
      minHeight: ms(56),
    },
    optionDisabled: {
      opacity: 0.6,
    },
    optionEmail: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    optionText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    optionEmailText: {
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
      ...Typography.caption,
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
      ...Typography.bodyBold,
      color: colors.accent,
    },
  });
