import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Minus, Plus } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  ThemeColors,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const TOTAL_STEPS = 12;
const CURRENT_STEP = 9;
const NEXT_ROUTE = '/(auth)/onboarding/step10-summary' as const;
const BACK_ROUTE = '/(auth)/onboarding/step8-timezone' as const;

const MIN_GOAL_HOURS = 1;
const MAX_GOAL_HOURS = 40;
const DEFAULT_GOAL_HOURS = 10;
const STEPPER_BUTTON_SIZE = 48;
const GOAL_FONT_SIZE = 48;

function getEncouragingCopy(hours: number): string {
  if (hours <= 5) return 'Every little bit counts. Consistency beats cramming.';
  if (hours <= 10) return "A solid commitment. You've got this.";
  if (hours <= 20) return "That's dedication. Remember to take breaks too.";
  return 'Impressive! Make sure to balance study with rest.';
}

export default function Step9GoalsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [goalHours, setGoalHours] = useState(
    () => data.weeklyGoalHours || DEFAULT_GOAL_HOURS,
  );

  const handleContinue = useCallback(() => {
    updateData({ weeklyGoalHours: goalHours });
    router.push(NEXT_ROUTE);
  }, [goalHours, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ weeklyGoalHours: DEFAULT_GOAL_HOURS });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const handleDecrement = useCallback(() => {
    setGoalHours((h) => Math.max(MIN_GOAL_HOURS, h - 1));
  }, []);

  const handleIncrement = useCallback(() => {
    setGoalHours((h) => Math.min(MAX_GOAL_HOURS, h + 1));
  }, []);

  const isAtMin = goalHours <= MIN_GOAL_HOURS;
  const isAtMax = goalHours >= MAX_GOAL_HOURS;
  const encouragingCopy = getEncouragingCopy(goalHours);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="How much time can you give?"
      subtitle="Be honest — even a little goes a long way."
      onBack={handleBack}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      <View style={styles.content}>
        {/* Stepper */}
        <View style={styles.stepperRow}>
          <TouchableOpacity
            style={[styles.stepperButton, isAtMin && styles.stepperButtonDisabled]}
            onPress={handleDecrement}
            disabled={isAtMin}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Decrease weekly study goal"
            testID="step9.button.decreaseGoal"
          >
            <Minus
              size={ms(20)}
              color={colors.secondaryText}
              weight="bold"
            />
          </TouchableOpacity>

          <View style={styles.goalValueContainer}>
            <Text style={styles.goalValue}>{goalHours}</Text>
            <Text style={styles.goalUnit}>hrs / week</Text>
          </View>

          <TouchableOpacity
            style={[styles.stepperButton, isAtMax && styles.stepperButtonDisabled]}
            onPress={handleIncrement}
            disabled={isAtMax}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Increase weekly study goal"
            testID="step9.button.increaseGoal"
          >
            <Plus
              size={ms(20)}
              color={colors.secondaryText}
              weight="bold"
            />
          </TouchableOpacity>
        </View>

        {/* Encouraging copy */}
        <Text style={styles.encouragingCopy}>{encouragingCopy}</Text>
      </View>

      {/* Bottom note */}
      <View style={styles.bottomNote}>
        <Text style={styles.bottomNoteText}>
          No pressure — you can always adjust this later.
        </Text>
      </View>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    content: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xl,
    },
    stepperButton: {
      width: STEPPER_BUTTON_SIZE,
      height: STEPPER_BUTTON_SIZE,
      borderRadius: STEPPER_BUTTON_SIZE / 2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperButtonDisabled: {
      opacity: 0.3,
    },
    goalValueContainer: {
      alignItems: 'center',
      minWidth: 100,
    },
    goalValue: {
      fontSize: ms(GOAL_FONT_SIZE, 0.3),
      fontWeight: '800',
      color: colors.primaryText,
    },
    goalUnit: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    encouragingCopy: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.xl,
      paddingHorizontal: Spacing.lg,
    },
    bottomNote: {
      paddingBottom: Spacing.md,
    },
    bottomNoteText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
  });
