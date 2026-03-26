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
const CURRENT_STEP = 3;
const NEXT_ROUTE = '/(auth)/onboarding/step4-success' as const;
const BACK_ROUTE = '/(auth)/onboarding/step2-struggles' as const;
const OTHER_VALUE = 'other';
const OTHER_MAX_LENGTH = 200;

interface MotivationOption {
  readonly label: string;
  readonly value: string;
}

const MOTIVATION_OPTIONS: readonly MotivationOption[] = [
  { label: 'Make my family proud', value: 'family_proud' },
  { label: 'Get into my dream uni', value: 'dream_uni' },
  { label: 'Prove I can do it', value: 'prove_myself' },
  { label: 'I just want to pass', value: 'just_pass' },
  { label: 'Other', value: OTHER_VALUE },
] as const;

export default function Step3MotivationScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const otherInputRef = useRef<TextInput>(null);

  const isOtherInitial = data.studyMotivation?.startsWith('other: ') ?? false;
  const [selected, setSelected] = useState<string | null>(
    isOtherInitial ? null : data.studyMotivation,
  );
  const [otherSelected, setOtherSelected] = useState(isOtherInitial);
  const [otherText, setOtherText] = useState(
    isOtherInitial ? data.studyMotivation!.slice(7) : '',
  );

  useEffect(() => {
    if (otherSelected) {
      const timeout = setTimeout(() => otherInputRef.current?.focus(), 100);
      return () => clearTimeout(timeout);
    }
  }, [otherSelected]);

  const handleSelect = useCallback((value: string) => {
    if (value === OTHER_VALUE) {
      // Single-select: selecting Other deselects presets
      setSelected(null);
      setOtherSelected(true);
      return;
    }
    // Selecting a preset deselects Other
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
    updateData({ studyMotivation: buildResult() });
    router.push(NEXT_ROUTE);
  }, [buildResult, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ studyMotivation: null });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const hasSelection = selected !== null || (otherSelected && otherText.trim().length > 0);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Why do you want to do well?"
      onBack={handleBack}
      continueDisabled={!hasSelection}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.chipsContainer}>
        {MOTIVATION_OPTIONS.map((option) => (
          <OnboardingChip
            key={option.value}
            label={option.label}
            selected={
              option.value === OTHER_VALUE
                ? otherSelected
                : selected === option.value
            }
            onPress={() => handleSelect(option.value)}
            testID={`step3.chip.${option.value}`}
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
          accessibilityLabel="Tell us more about your motivation"
          testID="step3.input.other"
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
