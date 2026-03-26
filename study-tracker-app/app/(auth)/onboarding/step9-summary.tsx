import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';
import { getSubject } from '@/src/data/onboarding/curriculums';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 9;
const NEXT_ROUTE = '/(auth)/onboarding/step10-paywall' as const;
const BACK_ROUTE = '/(auth)/onboarding/step8-setup' as const;

interface SummaryStats {
  readonly subjectCount: number;
  readonly chapterCount: number;
  readonly weeklyHours: number;
}

function computeSummaryStats(data: {
  selectedSubjects: ReadonlyArray<{ boardId: string; tierId: string; subjectId: string }>;
  weeklyGoalHours: number;
}): SummaryStats {
  let chapterCount = 0;
  for (const s of data.selectedSubjects) {
    const subjectDef = getSubject(s.boardId, s.tierId, s.subjectId);
    if (subjectDef) {
      chapterCount += subjectDef.chapters.length;
    }
  }
  return {
    subjectCount: data.selectedSubjects.length,
    chapterCount,
    weeklyHours: data.weeklyGoalHours,
  };
}

export default function Step9SummaryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const stats = useMemo(() => computeSummaryStats(data), [data]);

  const handleContinue = useCallback(() => {
    // step10-paywall is created in a later task
    router.push(NEXT_ROUTE as never);
  }, [router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const hasSubjects = stats.subjectCount > 0;

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Your study plan is ready."
      onBack={handleBack}
      onContinue={handleContinue}
    >
      <View style={styles.content}>
        {hasSubjects ? (
          <View style={styles.pillsContainer}>
            <View style={styles.pill}>
              <Text style={styles.pillText}>
                {stats.subjectCount} {stats.subjectCount === 1 ? 'subject' : 'subjects'}
              </Text>
            </View>
            <View style={styles.pill}>
              <Text style={styles.pillText}>
                {stats.chapterCount} {stats.chapterCount === 1 ? 'chapter' : 'chapters'}
              </Text>
            </View>
            <View style={styles.pill}>
              <Text style={styles.pillText}>
                {stats.weeklyHours} hrs/week
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              Add subjects anytime from the home screen.
            </Text>
            <View style={styles.pillsContainer}>
              <View style={styles.pill}>
                <Text style={styles.pillText}>
                  {stats.weeklyHours} hrs/week
                </Text>
              </View>
            </View>
          </View>
        )}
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
      paddingVertical: Spacing.xl,
    },
    pillsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: Spacing.smd,
    },
    pill: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pillText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    emptyContainer: {
      alignItems: 'center',
      gap: Spacing.lg,
    },
    emptyText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
  });
