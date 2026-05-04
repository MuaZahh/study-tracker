import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MagnifyingGlass } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { SelectionRow } from '@/src/components/common/SelectionRow';
import {
  useOnboarding,
  SelectedSubject,
} from '@/src/components/onboarding/OnboardingContext';
import { getTier, SubjectDef } from '@/src/data/onboarding/curriculums';
import {
  Typography,
  FontFamily,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 10;
const NEXT_ROUTE = '/(auth)/onboarding/step8-timezone' as const;
const BACK_ROUTE = '/(auth)/onboarding/step6-boards' as const;

/** Strip subject codes like "(0620)" from display names and extract code. */
function parseSubjectName(name: string): { displayName: string; code: string | null } {
  const m = name.match(/\((\w+)\)\s*$/);
  return {
    displayName: m ? name.replace(/\s*\(\w+\)\s*$/, '') : name,
    code: m ? m[1] : null,
  };
}

/**
 * Popularity-based ordering for subjects.
 * Subjects matching earlier keywords sort first.
 */
const POPULARITY_ORDER: readonly string[] = [
  'physics', 'chemistry', 'biology', 'environmental', 'marine', 'human biology', 'science',
  'mathematics', 'additional mathematics', 'further', 'statistics',
  'english first', 'english language', 'english literature', 'english as a second', 'esl',
  'french', 'spanish', 'german', 'arabic', 'chinese', 'urdu',
  'computer science', 'ict', 'information',
  'economics', 'business', 'accounting', 'commerce',
  'history', 'geography', 'sociology', 'psychology', 'religious', 'global', 'citizenship',
  'art', 'music', 'physical education', 'drama', 'design', 'food',
] as const;

function getPopularityIndex(subjectName: string): number {
  const lower = subjectName.toLowerCase();
  const idx = POPULARITY_ORDER.findIndex((keyword) => lower.includes(keyword));
  return idx === -1 ? POPULARITY_ORDER.length : idx;
}

// A subject with its tier info attached
interface SubjectWithTier extends SubjectDef {
  boardId: string;
  tierId: string;
  tierName: string;
}

export default function Step7SubjectsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Build subjects from ALL selected tiers
  const { allSubjects, tierNames } = useMemo(() => {
    const subjects: SubjectWithTier[] = [];
    const names: { id: string; name: string }[] = [];

    for (const st of data.selectedTiers) {
      const tier = getTier(st.boardId, st.tierId);
      if (!tier) continue;
      const tierLabel = tier.name;
      names.push({ id: st.tierId, name: tierLabel });
      for (const subject of tier.subjects) {
        subjects.push({
          ...subject,
          boardId: st.boardId,
          tierId: st.tierId,
          tierName: tierLabel,
        });
      }
    }

    // Sort by popularity (immutable)
    const sorted = [...subjects].sort((a, b) => getPopularityIndex(a.name) - getPopularityIndex(b.name));

    return { allSubjects: sorted, tierNames: names };
  }, [data.selectedTiers]);

  // Filter tab state — null means "All"
  const [activeTierFilter, setActiveTierFilter] = useState<string | null>(null);
  const showTabs = tierNames.length > 1;

  // Local selection state — initialised from context so back-nav preserves picks
  const [selected, setSelected] = useState<readonly SelectedSubject[]>(
    data.selectedSubjects,
  );
  const [search, setSearch] = useState('');

  // Filtered subjects by tier tab + search
  const filteredSubjects = useMemo(() => {
    let subjects = allSubjects;

    // Filter by tier tab
    if (activeTierFilter) {
      subjects = subjects.filter((s) => s.tierId === activeTierFilter);
    }

    // Filter by search
    const q = search.trim().toLowerCase();
    if (q) {
      subjects = subjects.filter((s) =>
        parseSubjectName(s.name).displayName.toLowerCase().includes(q),
      );
    }

    return subjects;
  }, [allSubjects, activeTierFilter, search]);

  const isSelected = useCallback(
    (subjectId: string, tierId: string) =>
      selected.some((s) => s.subjectId === subjectId && s.tierId === tierId),
    [selected],
  );

  const handleToggle = useCallback(
    (subject: SubjectWithTier) => {
      setSelected((prev) =>
        prev.some((s) => s.subjectId === subject.id && s.tierId === subject.tierId)
          ? prev.filter((s) => !(s.subjectId === subject.id && s.tierId === subject.tierId))
          : [...prev, { boardId: subject.boardId, tierId: subject.tierId, subjectId: subject.id }],
      );
    },
    [],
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
    updateData({ selectedSubjects: [...selected] });
    router.push(BACK_ROUTE);
  }, [selected, updateData, router]);

  const count = selected.length;
  const continueLabel = count > 0 ? `Continue (${count})` : 'Continue';

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Pick your subjects."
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

      {/* Tier filter tabs */}
      {showTabs && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          style={styles.tabsScroll}
          contentContainerStyle={styles.tabsContent}
          bounces={false}
        >
          <TouchableOpacity
            style={[styles.tab, activeTierFilter === null && styles.tabActive]}
            onPress={() => setActiveTierFilter(null)}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, activeTierFilter === null && styles.tabTextActive]}>All</Text>
          </TouchableOpacity>
          {tierNames.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[styles.tab, activeTierFilter === t.id && styles.tabActive]}
              onPress={() => setActiveTierFilter(t.id)}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabText, activeTierFilter === t.id && styles.tabTextActive]}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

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

      {/* Subject rows */}
      <View style={styles.rowsContainer}>
        {filteredSubjects.map((subject) => {
          const { displayName, code } = parseSubjectName(subject.name);
          return (
            <SelectionRow
              key={`${subject.tierId}_${subject.id}`}
              label={displayName}
              secondaryLabel={code ?? undefined}
              selected={isSelected(subject.id, subject.tierId)}
              onPress={() => handleToggle(subject)}
              testID={`step7.row.${subject.id}`}
            />
          );
        })}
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
      borderWidth: 1,
      borderColor: colors.border,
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
    // Tier filter tabs
    tabsScroll: {
      marginBottom: Spacing.md,
      flexGrow: 0,
    },
    tabsContent: {
      gap: Spacing.sm,
    },
    tab: {
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.md,
      borderRadius: BorderRadius.full,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    tabText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    tabTextActive: {
      color: colors.accentText,
      fontFamily: FontFamily.semiBold,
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
    rowsContainer: {
      gap: Spacing.smd,
    },
  });
