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
const CURRENT_STEP = 5;
// step6-boards will be created in a later task
const NEXT_ROUTE = '/(auth)/onboarding/step6-boards';
const BACK_ROUTE = '/(auth)/onboarding/step4-success' as const;
const OTHER_VALUE = 'other';
const OTHER_MAX_LENGTH = 200;

interface RevisionOption {
  readonly label: string;
  readonly value: string;
}

const REVISION_OPTIONS: readonly RevisionOption[] = [
  { label: 'Re-read my notes', value: 'reread_notes' },
  { label: 'Practice questions', value: 'practice_questions' },
  { label: 'Flashcards', value: 'flashcards' },
  { label: 'Watch videos', value: 'watch_videos' },
  { label: "I don't really have a method", value: 'no_method' },
  { label: 'Other', value: OTHER_VALUE },
] as const;

function parseOtherText(values: readonly string[]): string {
  const otherEntry = values.find((v) => v.startsWith('other: '));
  return otherEntry ? otherEntry.slice(7) : '';
}

function hasOtherSelected(values: readonly string[]): boolean {
  return values.some((v) => v === OTHER_VALUE || v.startsWith('other: '));
}

export default function Step5RevisionScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const otherInputRef = useRef<TextInput>(null);

  const [selected, setSelected] = useState<readonly string[]>(
    data.revisionMethods.filter((v) => v !== OTHER_VALUE && !v.startsWith('other: ')),
  );
  const [otherSelected, setOtherSelected] = useState(() => hasOtherSelected(data.revisionMethods));
  const [otherText, setOtherText] = useState(() => parseOtherText(data.revisionMethods));

  useEffect(() => {
    if (otherSelected) {
      const timeout = setTimeout(() => otherInputRef.current?.focus(), 100);
      return () => clearTimeout(timeout);
    }
  }, [otherSelected]);

  const handleToggle = useCallback((value: string) => {
    if (value === OTHER_VALUE) {
      setOtherSelected((prev) => !prev);
      return;
    }
    setSelected((prev) =>
      prev.includes(value)
        ? prev.filter((v) => v !== value)
        : [...prev, value],
    );
  }, []);

  const buildResult = useCallback((): string[] => {
    const result = [...selected];
    if (otherSelected && otherText.trim().length > 0) {
      return [...result, `other: ${otherText.trim()}`];
    }
    return result;
  }, [selected, otherSelected, otherText]);

  const handleContinue = useCallback(() => {
    updateData({ revisionMethods: buildResult() });
    router.push(NEXT_ROUTE as never);
  }, [buildResult, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ revisionMethods: [] });
    router.push(NEXT_ROUTE as never);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const hasSelection = selected.length > 0 || (otherSelected && otherText.trim().length > 0);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="How do you usually revise?"
      onBack={handleBack}
      continueDisabled={!hasSelection}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.chipsContainer}>
        {REVISION_OPTIONS.map((option) => (
          <OnboardingChip
            key={option.value}
            label={option.label}
            selected={
              option.value === OTHER_VALUE
                ? otherSelected
                : selected.includes(option.value)
            }
            onPress={() => handleToggle(option.value)}
            testID={`step5.chip.${option.value}`}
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
          accessibilityLabel="Tell us more about your revision methods"
          testID="step5.input.other"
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
