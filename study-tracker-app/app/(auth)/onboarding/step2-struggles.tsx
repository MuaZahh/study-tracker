import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { SelectionRow } from '@/src/components/common/SelectionRow';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 13;
const CURRENT_STEP = 2;
const NEXT_ROUTE = '/(auth)/onboarding/step3-motivation' as const;
const BACK_ROUTE = '/(auth)/onboarding/step1-feeling' as const;
const OTHER_VALUE = 'other';
const OTHER_MAX_LENGTH = 200;

interface StruggleOption {
  readonly label: string;
  readonly value: string;
}

const STRUGGLE_OPTIONS: readonly StruggleOption[] = [
  { label: 'I procrastinate', value: 'procrastinate' },
  { label: 'I forget what I studied', value: 'forget_material' },
  { label: "I don't know where to start", value: 'dont_know_where_to_start' },
  { label: "I can't stay focused", value: 'cant_stay_focused' },
  { label: 'Other', value: OTHER_VALUE },
] as const;

function parseOtherText(values: readonly string[]): string {
  const otherEntry = values.find((v) => v.startsWith('other: '));
  return otherEntry ? otherEntry.slice(7) : '';
}

function hasOtherSelected(values: readonly string[]): boolean {
  return values.some((v) => v === OTHER_VALUE || v.startsWith('other: '));
}

export default function Step2StrugglesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const otherInputRef = useRef<TextInput>(null);

  const [selected, setSelected] = useState<readonly string[]>(
    data.studyStruggles.filter((v) => v !== OTHER_VALUE && !v.startsWith('other: ')),
  );
  const [otherSelected, setOtherSelected] = useState(() => hasOtherSelected(data.studyStruggles));
  const [otherText, setOtherText] = useState(() => parseOtherText(data.studyStruggles));

  useEffect(() => {
    if (otherSelected) {
      // Small delay to allow layout before focusing. 300ms is conservative enough
      // for slow Android devices where 100ms can race with the TextInput mount.
      const timeout = setTimeout(() => otherInputRef.current?.focus(), 300);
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
    updateData({ studyStruggles: buildResult() });
    router.push(NEXT_ROUTE);
  }, [buildResult, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ studyStruggles: [] });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const hasSelection = selected.length > 0 || (otherSelected && otherText.trim().length > 0);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="What's your biggest struggle?"
      subtitle="Pick as many as you like."
      onBack={handleBack}
      continueDisabled={!hasSelection}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.rowsContainer}>
        {STRUGGLE_OPTIONS.map((option) => (
          <SelectionRow
            key={option.value}
            label={option.label}
            selected={
              option.value === OTHER_VALUE
                ? otherSelected
                : selected.includes(option.value)
            }
            onPress={() => handleToggle(option.value)}
            testID={`step2.row.${option.value}`}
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
          accessibilityLabel="Tell us more about your struggles"
          testID="step2.input.other"
        />
      )}
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    rowsContainer: {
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
