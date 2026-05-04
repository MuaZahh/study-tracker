import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { SelectionRow } from '@/src/components/common/SelectionRow';
import {
  useOnboarding,
  CommitmentLevel,
} from '@/src/components/onboarding/OnboardingContext';
import {
  BorderRadius,
  FontFamily,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 13;
const NEXT_ROUTE = '/(auth)/onboarding/step10-paywall' as const;
const BACK_ROUTE = '/(auth)/onboarding/step9-goals' as const;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface CommitmentOption {
  readonly label: string;
  readonly value: CommitmentLevel;
}

const OPTIONS: readonly CommitmentOption[] = [
  { label: "Extremely committed — I'm going all in", value: 'extreme' },
  { label: "Very committed — I'll make it happen", value: 'very' },
  { label: "Committed — I'll try my best", value: 'committed' },
  { label: 'Just trying it out for now', value: 'trying' },
] as const;

const AFFIRMATIONS: Record<CommitmentLevel, string> = {
  extreme: 'That energy is rare. Recall matches it.',
  very: "That's the mindset that gets results. Consistent beats intense.",
  committed: "Trying your best is enough. Recall makes 'best' easier.",
  trying: 'No pressure. Plenty start here and surprise themselves.',
};

const SUCCESS_GOAL_LABELS: Record<string, string> = {
  top_grades: 'top grades',
  pass_everything: 'passing everything',
  improve_grades: 'improving your grades',
  feel_prepared: 'feeling prepared',
};

function resolveGoalLabel(successGoal: string | null): string {
  if (!successGoal) return 'your goals';
  if (successGoal.startsWith('other: ')) {
    const text = successGoal.slice(7).trim().slice(0, 40);
    return text.length > 0 ? text : 'your goals';
  }
  return SUCCESS_GOAL_LABELS[successGoal] ?? 'your goals';
}

export default function CommitmentScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selected, setSelected] = useState<CommitmentLevel | null>(
    data.commitmentLevel,
  );

  const goalLabel = useMemo(
    () => resolveGoalLabel(data.successGoal),
    [data.successGoal],
  );

  const handleSelect = useCallback((value: CommitmentLevel) => {
    setSelected(value);
  }, []);

  const handleContinue = useCallback(() => {
    if (selected === null) return;
    updateData({ commitmentLevel: selected });
    router.push(NEXT_ROUTE);
  }, [selected, updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline={data.firstName ? `${data.firstName}, how committed are you to ${goalLabel}?` : `How committed are you to ${goalLabel}?`}
      subtitle="Be honest with yourself — it matters."
      onBack={handleBack}
      continueDisabled={selected === null}
      onContinue={handleContinue}
    >
      <View style={styles.rowsContainer}>
        {OPTIONS.map((option) => (
          <SelectionRow
            key={option.value}
            label={option.label}
            selected={selected === option.value}
            onPress={() => handleSelect(option.value)}
            testID={`commitment.row.${option.value}`}
          />
        ))}
      </View>

      {selected !== null && (
        <Animated.View
          key={selected}
          entering={FadeIn.duration(280).easing(EASE_OUT)}
          style={styles.affirmationCard}
        >
          <Animated.Text style={styles.affirmationText}>
            {AFFIRMATIONS[selected]}
          </Animated.Text>
        </Animated.View>
      )}
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    rowsContainer: {
      gap: Spacing.smd,
    },
    affirmationCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.md,
      marginTop: Spacing.lg,
    },
    affirmationText: {
      ...Typography.body,
      color: colors.primaryText,
      fontFamily: FontFamily.semiBold,
    },
  });
