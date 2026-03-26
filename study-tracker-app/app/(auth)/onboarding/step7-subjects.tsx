import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MagnifyingGlass } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { OnboardingChip } from '@/src/components/onboarding/OnboardingChip';
import {
  useOnboarding,
  SelectedSubject,
} from '@/src/components/onboarding/OnboardingContext';
import { getTier, SubjectDef } from '@/src/data/onboarding/curriculums';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 7;
const NEXT_ROUTE = '/(auth)/onboarding/step8-timezone' as const;
const BACK_ROUTE = '/(auth)/onboarding/step6-boards' as const;

/** Strip subject codes like "(0620)" from display names. */
function parseSubjectName(name: string): string {
  return name.replace(/\s*\(\d+\)\s*$/, '');
}

/**
 * Popularity-based ordering for subjects.
 * Subjects matching earlier keywords sort first.
 */
const POPULARITY_ORDER: readonly string[] = [
  // Sciences
  'physics',
  'chemistry',
  'biology',
  'environmental',
  'marine',
  // Maths
  'mathematics',
  'additional mathematics',
  'international mathematics',
  // Languages
  'english first',
  'english literature',
  'english as a second',
  'french',
  'spanish',
  // Tech
  'computer science',
  'ict',
  'information',
  // Business
  'economics',
  'business',
  'accounting',
  'travel',
  // Humanities
  'history',
  'geography',
  'sociology',
  'psychology',
  'religious',
  'global perspectives',
  // Creative
  'art',
  'music',
  'physical education',
  'food',
  'design',
] as const;

function getPopularityIndex(subjectName: string): number {
  const lower = subjectName.toLowerCase();
  const idx = POPULARITY_ORDER.findIndex((keyword) => lower.includes(keyword));
  return idx === -1 ? POPULARITY_ORDER.length : idx;
}

function sortByPopularity(subjects: readonly SubjectDef[]): readonly SubjectDef[] {
  return [...subjects].sort(
    (a, b) => getPopularityIndex(a.name) - getPopularityIndex(b.name),
  );
}

export default function Step7SubjectsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Read tier from previous step
  const tier = useMemo(() => {
    if (data.selectedTiers.length === 0) return null;
    const first = data.selectedTiers[0];
    return getTier(first.boardId, first.tierId) ?? null;
  }, [data.selectedTiers]);

  const boardId = data.selectedTiers[0]?.boardId ?? '';
  const tierId = data.selectedTiers[0]?.tierId ?? '';

  // Subjects sorted by popularity
  const sortedSubjects = useMemo(
    () => (tier ? sortByPopularity(tier.subjects) : []),
    [tier],
  );

  // Local selection state -- initialised from context so back-nav preserves picks
  const [selected, setSelected] = useState<readonly SelectedSubject[]>(
    data.selectedSubjects,
  );
  const [search, setSearch] = useState('');

  // Filtered by search
  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedSubjects;
    return sortedSubjects.filter((s) =>
      parseSubjectName(s.name).toLowerCase().includes(q),
    );
  }, [sortedSubjects, search]);

  const isSelected = useCallback(
    (subjectId: string) => selected.some((s) => s.subjectId === subjectId),
    [selected],
  );

  const handleToggle = useCallback(
    (subjectId: string) => {
      setSelected((prev) =>
        prev.some((s) => s.subjectId === subjectId)
          ? prev.filter((s) => s.subjectId !== subjectId)
          : [...prev, { boardId, tierId, subjectId }],
      );
    },
    [boardId, tierId],
  );

  const handleClearAll = useCallback(() => {
    setSelected([]);
  }, []);

  const handleContinue = useCallback(() => {
    updateData({ selectedSubjects: [...selected] });
    router.push(NEXT_ROUTE);
  }, [selected, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ selectedSubjects: [] });
    router.push(NEXT_ROUTE);
  }, [updateData, router]);

  const handleBack = useCallback(() => {
    // Preserve selections when going back
    updateData({ selectedSubjects: [...selected] });
    router.push(BACK_ROUTE);
  }, [selected, updateData, router]);

  const count = selected.length;
  const continueLabel = count > 0 ? `Continue (${count})` : 'Continue';

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Nice \u2014 let\u2019s set up your subjects."
      onBack={handleBack}
      continueLabel={continueLabel}
      continueDisabled={count === 0}
      onContinue={handleContinue}
      showSkip
      skipLabel="Skip for now"
      onSkip={handleSkip}
    >
      {/* Search bar */}
      <View style={styles.searchBar}>
        <MagnifyingGlass size={16} color={colors.secondaryText} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search subjects..."
          placeholderTextColor={colors.secondaryText}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search subjects"
          testID="step7.input.search"
        />
      </View>

      {/* Counter row */}
      <View style={styles.counterRow}>
        <Text style={styles.counterText}>
          {count > 0 ? `${count} subject${count === 1 ? '' : 's'} selected` : 'Tap to select'}
        </Text>
        {count > 0 && (
          <TouchableOpacity
            onPress={handleClearAll}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Clear all selected subjects"
            testID="step7.button.clearAll"
          >
            <Text style={styles.clearAllText}>Clear all</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Wrap chips */}
      <View style={styles.chipsContainer}>
        {filteredSubjects.map((subject) => (
          <OnboardingChip
            key={subject.id}
            label={parseSubjectName(subject.name)}
            selected={isSelected(subject.id)}
            onPress={() => handleToggle(subject.id)}
            testID={`step7.chip.${subject.id}`}
          />
        ))}
      </View>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
      gap: Spacing.sm,
      marginBottom: Spacing.md,
    },
    searchInput: {
      flex: 1,
      ...Typography.body,
      color: colors.primaryText,
      padding: 0,
    },
    counterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.md,
    },
    counterText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    clearAllText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    chipsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.smd,
    },
  });
