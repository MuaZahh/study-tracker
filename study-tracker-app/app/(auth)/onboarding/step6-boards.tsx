import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretDown, CaretLeft, CaretRight } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { SelectionRow } from '@/src/components/common/SelectionRow';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { CURRICULUMS, BoardDef } from '@/src/data/onboarding/curriculums';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 12;
const CURRENT_STEP = 7;
const NEXT_ROUTE = '/(auth)/onboarding/step7-subjects';
const BACK_ICON_SIZE = 20;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const CHEVRON_SIZE = 18;

interface SelectedTier {
  readonly boardId: string;
  readonly tierId: string;
}

export default function Step6BoardsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // First board expanded by default
  const [expandedBoardId, setExpandedBoardId] = useState<string | null>(
    CURRICULUMS.length > 0 ? CURRICULUMS[0].id : null,
  );

  // Multi-select tiers
  const [selectedTiers, setSelectedTiers] = useState<readonly SelectedTier[]>(
    data.selectedTiers.length > 0 ? data.selectedTiers : [],
  );

  const handleBack = useDebouncePress(() => {
    router.push('/(auth)/onboarding/personalized-solution');
  });

  const toggleBoard = useCallback(
    (board: BoardDef, index: number) => {
      if (index > 0) return;
      setExpandedBoardId((prev) => (prev === board.id ? null : board.id));
    },
    [],
  );

  const toggleTier = useCallback((boardId: string, tierId: string) => {
    setSelectedTiers((prev) => {
      const exists = prev.some(
        (t) => t.boardId === boardId && t.tierId === tierId,
      );
      if (exists) {
        return prev.filter(
          (t) => !(t.boardId === boardId && t.tierId === tierId),
        );
      }
      return [...prev, { boardId, tierId }];
    });
  }, []);

  const isTierSelected = useCallback(
    (boardId: string, tierId: string) =>
      selectedTiers.some(
        (t) => t.boardId === boardId && t.tierId === tierId,
      ),
    [selectedTiers],
  );

  const handleContinue = useDebouncePress(() => {
    if (selectedTiers.length > 0) {
      updateData({ selectedTiers: [...selectedTiers] });
      router.push(NEXT_ROUTE);
    }
  });

  const handleSkip = useDebouncePress(() => {
    updateData({ selectedTiers: [], selectedSubjects: [] });
    router.push('/(auth)/onboarding/step8-timezone');
  });

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: insets.bottom + Spacing.md },
      ]}
    >
      {/* Top row: back chevron + progress bar */}
      <View style={styles.topRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={BACK_HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="onboarding.button.back"
        >
          <CaretLeft
            size={BACK_ICON_SIZE}
            color={colors.secondaryText}
            weight="bold"
          />
        </Pressable>
        <View style={styles.progressBarWithBack}>
          <OnboardingProgressBar progress={CURRENT_STEP / TOTAL_STEPS} />
        </View>
      </View>

      {/* Headline */}
      <View style={styles.headlineArea}>
        <Text style={styles.headline}>What are you studying for?</Text>
        <Text style={styles.subtitle}>Pick your exam board and level.</Text>
      </View>

      {/* Accordion list */}
      <ScrollView
        style={styles.accordionScroll}
        contentContainerStyle={styles.accordionContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {CURRICULUMS.map((board, index) => {
          const isActive = index === 0;
          const isExpanded = expandedBoardId === board.id && isActive;

          return (
            <View key={board.id} style={styles.boardSection}>
              {/* Board header */}
              <TouchableOpacity
                onPress={() => toggleBoard(board, index)}
                style={[
                  styles.boardHeader,
                  !isActive && styles.boardHeaderDisabled,
                ]}
                activeOpacity={isActive ? 0.7 : 1}
                disabled={!isActive}
                accessibilityRole="button"
                accessibilityLabel={
                  isActive
                    ? `${board.shortName ?? board.name}, ${isExpanded ? 'collapse' : 'expand'}`
                    : `${board.shortName ?? board.name}, coming soon`
                }
                testID={`step6.board.${board.id}`}
              >
                <View style={styles.boardHeaderContent}>
                  <Text style={styles.boardName} numberOfLines={1}>
                    {board.shortName ?? board.name}
                  </Text>
                  {!isActive ? (
                    <Text style={styles.comingSoonLabel}>Coming soon</Text>
                  ) : isExpanded ? (
                    <CaretDown
                      size={CHEVRON_SIZE}
                      color={colors.secondaryText}
                      weight="bold"
                    />
                  ) : (
                    <CaretRight
                      size={CHEVRON_SIZE}
                      color={colors.secondaryText}
                      weight="bold"
                    />
                  )}
                </View>
              </TouchableOpacity>

              {/* Tier rows (expanded) */}
              {isExpanded && (
                <View style={styles.tiersContainer}>
                  {board.tiers.map((tier) => (
                    <SelectionRow
                      key={tier.id}
                      label={tier.name}
                      selected={isTierSelected(board.id, tier.id)}
                      onPress={() => toggleTier(board.id, tier.id)}
                      testID={`step6.tier.${board.id}.${tier.id}`}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Bottom: Continue + Skip */}
      <View style={styles.bottomArea}>
        <TouchableOpacity
          style={[
            styles.continueButton,
            selectedTiers.length === 0 && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          activeOpacity={0.7}
          disabled={selectedTiers.length === 0}
          accessibilityRole="button"
          accessibilityLabel="Continue"
          testID="step6.button.continue"
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleSkip}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Skip"
          testID="step6.button.skip"
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
      paddingHorizontal: Spacing.lg,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: Spacing.md,
    },
    progressBarWithBack: {
      flex: 1,
      marginLeft: Spacing.smd,
    },
    headlineArea: {
      marginTop: Spacing.lg,
      marginBottom: Spacing.lg,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    accordionScroll: {
      flex: 1,
    },
    accordionContent: {
      gap: Spacing.smd,
      paddingBottom: Spacing.md,
    },
    boardSection: {
      gap: Spacing.sm,
    },
    boardHeader: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      paddingHorizontal: Spacing.mld,
      paddingVertical: Spacing.md,
    },
    boardHeaderDisabled: {
      opacity: 0.4,
    },
    boardHeaderContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    boardName: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.sm,
    },
    comingSoonLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    tiersContainer: {
      paddingHorizontal: Spacing.xs,
      gap: Spacing.sm,
    },
    bottomArea: {
      paddingTop: Spacing.md,
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    continueButtonDisabled: {
      opacity: 0.4,
    },
    continueButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    skipText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.smd,
    },
  });
