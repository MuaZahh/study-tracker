import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { setReturnAuthState } from '@/app/(auth)/auth';
import {
  BorderRadius,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';

const NEXT_ROUTE = '/(auth)/onboarding/step1-feeling' as const;
const MIN_LEN = 2;
const MAX_LEN = 30;

/**
 * Name ask — first onboarding screen after auth.
 * Uses the shared OnboardingScreenWrapper for layout consistency.
 * Progress bar shows empty (0) — matches the "intro tier" feel before the
 * real question sequence begins at step1-feeling.
 * Pre-populates `data.firstName` for Google users (from their Google display
 * name) so they see their name and can confirm/edit before continuing.
 */
export default function NameScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { session, signOut } = useAuth();
  const { data, updateData, reset: resetOnboarding } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const inputRef = useRef<TextInput>(null);

  const [name, setName] = useState(data.firstName ?? '');

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, []);

  const trimmed = name.trim();
  const isValid = trimmed.length >= MIN_LEN && trimmed.length <= MAX_LEN;

  const commitAndNavigate = useCallback(() => {
    if (!isValid) return;
    updateData({ firstName: trimmed });
    router.push(NEXT_ROUTE);
  }, [isValid, trimmed, updateData, router]);

  const handleBack = useCallback(async () => {
    // Email flow now creates Supabase credentials before onboarding; going "back"
    // tears down that session so the user isn't stuck signed-in behind "Create Account".
    if (!data.isGoogleAuth && session) {
      try {
        await signOut();
      } catch {
        /* still navigate below */
      }
      resetOnboarding();
      router.replace('/(auth)/auth');
      return;
    }

    // Google: _pendingGoogleUser restores state ④. Legacy email (no session): restore sign-up state.
    if (!data.isGoogleAuth) setReturnAuthState('signUp');
    router.replace('/(auth)/auth');
  }, [data.isGoogleAuth, router, resetOnboarding, session, signOut]);

  return (
    <OnboardingScreenWrapper
      progress={0}
      headline="What should we call you?"
      subtitle="First name is fine."
      onBack={handleBack}
      continueDisabled={!isValid}
      onContinue={commitAndNavigate}
    >
      <TextInput
        ref={inputRef}
        value={name}
        onChangeText={setName}
        placeholder="Add your name"
        placeholderTextColor={colors.secondaryText}
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        autoCorrect={false}
        maxLength={MAX_LEN}
        returnKeyType="go"
        onSubmitEditing={() => {
          if (!isValid) return;
          commitAndNavigate();
        }}
        style={styles.input}
        testID="name.input.firstName"
        accessibilityLabel="First name"
      />
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      color: colors.primaryText,
      ...Typography.body,
    },
  });
