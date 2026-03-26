import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { OnboardingChip } from '@/src/components/onboarding/OnboardingChip';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 4;
const NEXT_ROUTE = '/(auth)/onboarding/step5-revision' as const;
const BACK_ROUTE = '/(auth)/onboarding/step3-motivation' as const;
const OTHER_VALUE = 'other';
const OTHER_MAX_LENGTH = 200;

interface SuccessOption {
  readonly label: string;
  readonly value: string;
}

const SUCCESS_OPTIONS: readonly SuccessOption[] = [
  { label: 'Get top grades', value: 'top_grades' },
  { label: 'Pass everything', value: 'pass_everything' },
  { label: 'Improve my grades', value: 'improve_grades' },
  { label: 'Just feel prepared', value: 'feel_prepared' },
  { label: 'Other', value: OTHER_VALUE },
] as const;

export default function Step4SuccessScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const otherInputRef = useRef<TextInput>(null);

  const isOtherInitial = data.successGoal?.startsWith('other: ') ?? false;
  const [selected, setSelected] = useState<string | null>(
    isOtherInitial ? null : data.successGoal,
  );
  const [otherSelected, setOtherSelected] = useState(isOtherInitial);
  const [otherText, setOtherText] = useState(
    isOtherInitial ? data.successGoal!.slice(7) : '',
  );

  useEffect(() => {
    if (otherSelected) {
      const timeout = setTimeout(() => otherInputRef.current?.focus(), 100);
      return () => clearTimeout(timeout);
    }
  }, [otherSelected]);

  const handleSelect = useCallback((value: string) => {
    if (value === OTHER_VALUE) {
      setSelected(null);
      setOtherSelected(true);
      return;
    }
    setOtherSelected(false);
    setSelected((prev) => (prev === value ? null : value));
  }, []);

  const buildResult = useCallback((): string | null => {
    if (otherSelected && otherText.trim().length > 0) {
      return `other: ${otherText.trim()}`;
    }
    return selected;
  }, [selected, otherSelected, otherText]);

  const handleContinue = useCallback(() => {
    updateData({ successGoal: buildResult() });
    router.push(NEXT_ROUTE);
  }, [buildResult, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ successGoal: null });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const hasSelection = selected !== null || (otherSelected && otherText.trim().length > 0);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="What does success look like for you?"
      onBack={handleBack}
      continueDisabled={!hasSelection}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.chipsContainer}>
        {SUCCESS_OPTIONS.map((option) => (
          <OnboardingChip
            key={option.value}
            label={option.label}
            selected={
              option.value === OTHER_VALUE
                ? otherSelected
                : selected === option.value
            }
            onPress={() => handleSelect(option.value)}
            testID={`step4.chip.${option.value}`}
          />
        ))}
      </View>

      {otherSelected && (
        <TextInput
          ref={otherInputRef}
          style={styles.otherInput}
          value={otherText}
          onChangeText={setOtherText}
          placeholder="Tell us more..."
          placeholderTextColor={colors.secondaryText}
          maxLength={OTHER_MAX_LENGTH}
          multiline
          accessibilityLabel="Tell us more about your success goal"
          testID="step4.input.other"
        />
      )}
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    chipsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.smd,
    },
    otherInput: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      color: colors.primaryText,
      ...Typography.body,
      marginTop: Spacing.md,
    },
  });
