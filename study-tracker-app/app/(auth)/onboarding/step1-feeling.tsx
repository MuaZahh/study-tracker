import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { OnboardingChip } from '@/src/components/onboarding/OnboardingChip';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { setReturnAuthState } from '@/app/(auth)/auth';
import { Spacing, ThemeColors } from '@/src/constants/theme';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 1;
const NEXT_ROUTE = '/(auth)/onboarding/step2-struggles' as const;

interface FeelingOption {
  readonly emoji: string;
  readonly label: string;
  readonly value: string;
}

const FEELING_OPTIONS: readonly FeelingOption[] = [
  { emoji: '\u{1F60C}', label: 'Confident', value: 'confident' },
  { emoji: '\u{1F642}', label: 'Good', value: 'good' },
  { emoji: '\u{1F610}', label: 'Okay', value: 'okay' },
  { emoji: '\u{1F61F}', label: 'Worried', value: 'worried' },
  { emoji: '\u{1F630}', label: 'Stressed', value: 'stressed' },
] as const;

export default function Step1FeelingScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selected, setSelected] = useState<string | null>(data.examFeeling);

  const handleSelect = useCallback((value: string) => {
    setSelected(value);
  }, []);

  const handleContinue = useCallback(() => {
    updateData({ examFeeling: selected });
    router.push(NEXT_ROUTE);
  }, [selected, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ examFeeling: null });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="How are you feeling about your exams?"
      showBack
      onBack={() => {
        // Google users: _pendingGoogleUser is still set → auth restores state ④
        // Email users: set return state so auth restores state ③ (sign-up)
        if (!data.isGoogleAuth) {
          setReturnAuthState('signUp');
        }
        router.replace('/(auth)/auth');
      }}
      continueDisabled={selected === null}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.chipsContainer}>
        {FEELING_OPTIONS.map((option) => (
          <OnboardingChip
            key={option.value}
            emoji={option.emoji}
            label={option.label}
            selected={selected === option.value}
            onPress={() => handleSelect(option.value)}
            testID={`step1.chip.${option.value}`}
          />
        ))}
      </View>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (_colors: ThemeColors) =>
  StyleSheet.create({
    chipsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.smd,
    },
  });
