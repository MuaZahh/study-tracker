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
const CURRENT_STEP = 6;
const NEXT_ROUTE = '/(auth)/onboarding/step7-subjects';
const BACK_ICON_SIZE = 20;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const CHEVRON_SIZE = 18;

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

  // Track selected tier locally
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(
    data.selectedTiers[0]?.boardId ?? null,
  );
  const [selectedTierId, setSelectedTierId] = useState<string | null>(
    data.selectedTiers[0]?.tierId ?? null,
  );

  const handleBack = useDebouncePress(() => {
    router.push('/(auth)/onboarding/step5-revision');
  });

  const toggleBoard = useCallback(
    (board: BoardDef, index: number) => {
      if (index > 0) return;
      setExpandedBoardId((prev) => (prev === board.id ? null : board.id));
    },
    [],
  );

  const handleTierSelect = (boardId: string, tierId: string) => {
    setSelectedBoardId(boardId);
    setSelectedTierId(tierId);
  };

  const handleContinue = useDebouncePress(() => {
    if (selectedBoardId && selectedTierId) {
      updateData({ selectedTiers: [{ boardId: selectedBoardId, tierId: selectedTierId }] });
      router.push(NEXT_ROUTE);
    }
  });

  const handleSkip = useDebouncePress(() => {
    updateData({ selectedTiers: [], selectedSubjects: [] });
    // Skip both boards AND subjects — go straight to setup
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

      {/* Accordion list — centered vertically */}
      <View style={styles.accordionArea}>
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
                  <Text
                    style={[
                      styles.boardName,
                      !isActive && styles.boardNameDisabled,
                    ]}
                    numberOfLines={1}
                  >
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

              {/* Tier pills (expanded) */}
              {isExpanded && (
                <View style={styles.tiersContainer}>
                  {board.tiers.map((tier) => {
                    const isSelected = selectedBoardId === board.id && selectedTierId === tier.id;
                    return (
                      <TouchableOpacity
                        key={tier.id}
                        style={[
                          styles.tierPill,
                          isSelected && { backgroundColor: colors.accent, borderColor: colors.accent },
                        ]}
                        onPress={() => handleTierSelect(board.id, tier.id)}
                        activeOpacity={0.7}
                        testID={`step6.tier.${board.id}.${tier.id}`}
                      >
                        <Text style={[
                          styles.tierPillText,
                          isSelected && { color: colors.accentText },
                        ]}>{tier.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* Bottom: Continue + Skip */}
      <View style={styles.bottomArea}>
        <TouchableOpacity
          style={[styles.continueButton, (!selectedTierId) && styles.continueButtonDisabled]}
          onPress={handleContinue}
          activeOpacity={0.8}
          disabled={!selectedTierId}
          testID="step6.button.continue"
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.skipLink}
          onPress={handleSkip}
          activeOpacity={0.7}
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
    accordionArea: {
      flex: 1,
      justifyContent: 'center',
      gap: Spacing.smd,
    },
    boardSection: {
      gap: Spacing.smd,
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
    boardNameDisabled: {
      color: colors.primaryText,
    },
    comingSoonLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    tiersContainer: {
      flexDirection: 'column',
      gap: Spacing.sm,
      paddingHorizontal: Spacing.xs,
    },
    tierPill: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.mld,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tierPillText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'center',
    },
    bottomArea: {
      paddingBottom: Spacing.md,
      gap: Spacing.smd,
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
    skipLink: {
      alignSelf: 'center',
    },
    skipText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
  });
