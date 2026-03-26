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
import { OnboardingChip } from '@/src/components/onboarding/OnboardingChip';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { CURRICULUMS, BoardDef } from '@/src/data/onboarding/curriculums';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 6;
const NEXT_ROUTE = '/(auth)/onboarding/step7-subjects';
const BACK_ICON_SIZE = 20;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const CHEVRON_SIZE = 18;

export default function Step6BoardsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // First board expanded by default
  const [expandedBoardId, setExpandedBoardId] = useState<string | null>(
    CURRICULUMS.length > 0 ? CURRICULUMS[0].id : null,
  );

  const handleBack = useDebouncePress(() => {
    router.back();
  });

  const toggleBoard = useCallback(
    (board: BoardDef, index: number) => {
      // Only the first board is active; others are "coming soon"
      if (index > 0) return;

      setExpandedBoardId((prev) => (prev === board.id ? null : board.id));
    },
    [],
  );

  const handleTierSelect = useDebouncePress(
    (boardId: string, tierId: string) => {
      updateData({ selectedTiers: [{ boardId, tierId }] });
      router.push(NEXT_ROUTE);
    },
  );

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
      </View>

      {/* Accordion list */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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
                  {board.tiers.map((tier) => (
                    <OnboardingChip
                      key={tier.id}
                      label={tier.name}
                      selected={false}
                      onPress={() => handleTierSelect(board.id, tier.id)}
                      testID={`step6.tier.${board.id}.${tier.id}`}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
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
    scrollView: {
      flex: 1,
      marginTop: Spacing.lg,
    },
    scrollContent: {
      flexGrow: 1,
      gap: Spacing.smd,
    },
    boardSection: {
      gap: Spacing.sm,
    },
    boardHeader: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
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
      ...Typography.bodyLead,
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
      paddingLeft: Spacing.lg,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.sm,
    },
  });
