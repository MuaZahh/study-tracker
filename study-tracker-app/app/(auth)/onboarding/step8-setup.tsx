import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Minus, Plus, MagnifyingGlass, X } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { TIMEZONES, getDeviceTimezone, getGMTOffset } from '@/src/constants/timezones';

const TOTAL_STEPS = 11;
const CURRENT_STEP = 8;
const NEXT_ROUTE = '/(auth)/onboarding/step9-summary' as const;
const BACK_ROUTE = '/(auth)/onboarding/step7-subjects' as const;

const MIN_GOAL_HOURS = 1;
const MAX_GOAL_HOURS = 40;
const DEFAULT_GOAL_HOURS = 10;
const STEPPER_BUTTON_SIZE = 44;
const GOAL_FONT_SIZE = 40;

function formatTimezoneDisplay(tz: string): string {
  const city = tz.split('/').pop()?.replace(/_/g, ' ') ?? tz;
  return `${city} (${getGMTOffset(tz)})`;
}

export default function Step8SetupScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [timezone, setTimezone] = useState(
    () => data.timezoneOffset || getDeviceTimezone(),
  );
  const [goalHours, setGoalHours] = useState(
    () => data.weeklyGoalHours || DEFAULT_GOAL_HOURS,
  );
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTimezones = useMemo(() => {
    if (searchQuery.trim().length === 0) return TIMEZONES;
    const query = searchQuery.toLowerCase();
    return TIMEZONES.filter((tz) => tz.toLowerCase().includes(query));
  }, [searchQuery]);

  const handleContinue = useCallback(() => {
    updateData({ timezoneOffset: timezone, weeklyGoalHours: goalHours });
    router.push(NEXT_ROUTE);
  }, [timezone, goalHours, updateData, router]);

  const handleBack = useCallback(() => {
    router.push(BACK_ROUTE);
  }, [router]);

  const handleDecrement = useCallback(() => {
    setGoalHours((h) => Math.max(MIN_GOAL_HOURS, h - 1));
  }, []);

  const handleIncrement = useCallback(() => {
    setGoalHours((h) => Math.min(MAX_GOAL_HOURS, h + 1));
  }, []);

  const handleSelectTimezone = useCallback((tz: string) => {
    setTimezone(tz);
    setModalVisible(false);
    setSearchQuery('');
  }, []);

  const handleOpenModal = useCallback(() => {
    setModalVisible(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    setModalVisible(false);
    setSearchQuery('');
  }, []);

  const renderTimezoneItem = useCallback(
    ({ item }: { item: string }) => (
      <TouchableOpacity
        style={[
          styles.tzItem,
          item === timezone && styles.tzItemSelected,
        ]}
        onPress={() => handleSelectTimezone(item)}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.tzItemText,
            item === timezone && styles.tzItemTextSelected,
          ]}
          numberOfLines={1}
        >
          {item.replace(/_/g, ' ')}
        </Text>
        <Text
          style={[
            styles.tzItemOffset,
            item === timezone && styles.tzItemTextSelected,
          ]}
        >
          {getGMTOffset(item)}
        </Text>
      </TouchableOpacity>
    ),
    [timezone, styles, handleSelectTimezone],
  );

  const isAtMin = goalHours <= MIN_GOAL_HOURS;
  const isAtMax = goalHours >= MAX_GOAL_HOURS;

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Almost there"
      subtitle="Let's get the details right."
      onBack={handleBack}
      onContinue={handleContinue}
    >
      {/* Section 1: Timezone */}
      <Text style={styles.overline}>YOUR TIMEZONE</Text>
      <View style={styles.timezoneCard}>
        <Text style={styles.timezoneText} numberOfLines={1}>
          {formatTimezoneDisplay(timezone)}
        </Text>
        <TouchableOpacity
          style={styles.changePill}
          onPress={handleOpenModal}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Change timezone"
          testID="step8.button.changeTimezone"
        >
          <Text style={styles.changePillText}>Change</Text>
        </TouchableOpacity>
      </View>

      {/* Section 2: Weekly Study Goal */}
      <Text style={[styles.overline, styles.sectionGap]}>WEEKLY STUDY GOAL</Text>
      <View style={styles.goalCard}>
        <Text style={styles.goalQuestion}>
          How many hours a week can you study?
        </Text>

        <View style={styles.stepperRow}>
          <TouchableOpacity
            style={[styles.stepperButton, isAtMin && styles.stepperButtonDisabled]}
            onPress={handleDecrement}
            disabled={isAtMin}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Decrease weekly study goal"
            testID="step8.button.decreaseGoal"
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
            testID="step8.button.increaseGoal"
          >
            <Plus
              size={ms(20)}
              color={colors.secondaryText}
              weight="bold"
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>You can always change this later</Text>
      </View>

      {/* Timezone Picker Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseModal}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.offWhite }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Timezone</Text>
            <Pressable
              onPress={handleCloseModal}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close timezone picker"
              testID="step8.button.closeTimezoneModal"
            >
              <X size={24} color={colors.primaryText} weight="bold" />
            </Pressable>
          </View>

          <View style={styles.searchContainer}>
            <MagnifyingGlass
              size={ms(18)}
              color={colors.secondaryText}
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search timezones..."
              placeholderTextColor={colors.secondaryText}
              autoFocus
              testID="step8.input.searchTimezone"
            />
          </View>

          <FlatList
            data={filteredTimezones}
            keyExtractor={(item) => item}
            renderItem={renderTimezoneItem}
            contentContainerStyle={styles.tzList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        </View>
      </Modal>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overline: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.smd,
    },
    sectionGap: {
      marginTop: Spacing.xl,
    },

    // Timezone card
    timezoneCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    timezoneText: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.smd,
    },
    changePill: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.xs,
      paddingHorizontal: Spacing.smd,
    },
    changePillText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    // Goal card
    goalCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
      alignItems: 'center',
    },
    goalQuestion: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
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
      minWidth: 80,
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
    hint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.lg,
    },

    // Modal
    modalContainer: {
      flex: 1,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.lg,
      paddingBottom: Spacing.md,
    },
    modalTitle: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      marginHorizontal: Spacing.lg,
      marginBottom: Spacing.md,
      paddingHorizontal: Spacing.md,
    },
    searchIcon: {
      marginRight: Spacing.sm,
    },
    searchInput: {
      flex: 1,
      ...Typography.body,
      color: colors.primaryText,
      paddingVertical: Spacing.smd,
    },
    tzList: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.xl,
    },
    tzItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
      borderRadius: BorderRadius.md,
      marginBottom: Spacing.xs,
    },
    tzItemSelected: {
      backgroundColor: colors.accentDim,
    },
    tzItemText: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },
    tzItemTextSelected: {
      color: colors.accent,
    },
    tzItemOffset: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginLeft: Spacing.sm,
    },
  });
