import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { CheckCircle, MagnifyingGlass } from 'phosphor-react-native';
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

const TOTAL_STEPS = 12;
const CURRENT_STEP = 8;
const NEXT_ROUTE = '/(auth)/onboarding/step9-goals' as const;
const BACK_ROUTE_SUBJECTS = '/(auth)/onboarding/step7-subjects' as const;
const BACK_ROUTE_BOARDS = '/(auth)/onboarding/step6-boards' as const;

function formatCityName(tz: string): string {
  return tz.split('/').pop()?.replace(/_/g, ' ') ?? tz;
}

export default function Step8TimezoneScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, updateData } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const flatListRef = useRef<FlatList>(null);

  const detectedTimezone = useMemo(() => getDeviceTimezone(), []);

  const [selectedTimezone, setSelectedTimezone] = useState(
    () => data.timezoneOffset || detectedTimezone,
  );
  const [searchQuery, setSearchQuery] = useState('');

  const isAutoDetected = selectedTimezone === detectedTimezone;

  const filteredTimezones = useMemo(() => {
    if (searchQuery.trim().length === 0) return TIMEZONES;
    const query = searchQuery.toLowerCase();
    return TIMEZONES.filter((tz) => tz.toLowerCase().includes(query));
  }, [searchQuery]);

  const handleContinue = useCallback(() => {
    updateData({ timezoneOffset: selectedTimezone });
    router.push(NEXT_ROUTE);
  }, [selectedTimezone, updateData, router]);

  const handleSkip = useCallback(() => {
    updateData({ timezoneOffset: detectedTimezone });
    router.push(NEXT_ROUTE);
  }, [detectedTimezone, updateData, router]);

  // If user skipped boards (no tiers selected), back goes to boards, not subjects
  const skippedBoards = data.selectedTiers.length === 0;
  const handleBack = useCallback(() => {
    router.push(skippedBoards ? BACK_ROUTE_BOARDS : BACK_ROUTE_SUBJECTS);
  }, [router, skippedBoards]);

  const handleSelectTimezone = useCallback((tz: string) => {
    setSelectedTimezone(tz);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  const renderTimezoneItem = useCallback(
    ({ item }: { item: string }) => (
      <TouchableOpacity
        style={[
          styles.tzItem,
          item === selectedTimezone && styles.tzItemSelected,
        ]}
        onPress={() => handleSelectTimezone(item)}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.tzItemText,
            item === selectedTimezone && styles.tzItemTextSelected,
          ]}
          numberOfLines={1}
        >
          {item.replace(/_/g, ' ')}
        </Text>
        <Text
          style={[
            styles.tzItemOffset,
            item === selectedTimezone && styles.tzItemTextSelected,
          ]}
        >
          {getGMTOffset(item)}
        </Text>
      </TouchableOpacity>
    ),
    [selectedTimezone, styles, handleSelectTimezone],
  );

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline="Where in the world are you?"
      subtitle="We'll use this to schedule your revisions at the right time."
      onBack={handleBack}
      onContinue={handleContinue}
      showSkip
      onSkip={handleSkip}
    >
      {/* Detected timezone card */}
      <View style={styles.detectedCard}>
        <View style={styles.detectedInfo}>
          <Text style={styles.detectedCity}>
            {formatCityName(selectedTimezone)}
          </Text>
          <Text style={styles.detectedOffset}>
            {getGMTOffset(selectedTimezone)}
          </Text>
        </View>
        {isAutoDetected ? (
          <View style={styles.detectedBadge}>
            <CheckCircle
              size={ms(16)}
              color={colors.successGreen}
              weight="fill"
            />
            <Text style={styles.detectedLabel}>Detected automatically</Text>
          </View>
        ) : null}
      </View>

      {/* Search bar */}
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
          testID="step8.input.searchTimezone"
        />
      </View>

      {/* Timezone list */}
      <FlatList
        ref={flatListRef}
        data={filteredTimezones}
        keyExtractor={(item) => item}
        renderItem={renderTimezoneItem}
        contentContainerStyle={styles.tzList}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.flatList}
      />
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Detected timezone card
    detectedCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginBottom: Spacing.md,
    },
    detectedInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    detectedCity: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    detectedOffset: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    detectedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      marginTop: Spacing.sm,
    },
    detectedLabel: {
      ...Typography.captionSmall,
      color: colors.successGreen,
    },

    // Search bar
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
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

    // Timezone list
    flatList: {
      flex: 1,
    },
    tzList: {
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
