import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, CheckCircle, MagnifyingGlass } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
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
  const insets = useSafeAreaInsets();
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

  const handleContinue = useDebouncePress(() => {
    updateData({ timezoneOffset: selectedTimezone });
    router.push(NEXT_ROUTE);
  });

  const handleSkip = useDebouncePress(() => {
    updateData({ timezoneOffset: detectedTimezone });
    router.push(NEXT_ROUTE);
  });

  const skippedBoards = data.selectedTiers.length === 0;
  const handleBack = useDebouncePress(() => {
    router.push(skippedBoards ? BACK_ROUTE_BOARDS : BACK_ROUTE_SUBJECTS);
  });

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

  // Header rendered inside FlatList to avoid nested ScrollView
  const ListHeader = useMemo(() => (
    <View>
      {/* Headline */}
      <Text style={styles.headline}>Where in the world are you?</Text>
      <Text style={styles.subtitle}>
        We'll use this to schedule your revisions at the right time.
      </Text>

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
        {isAutoDetected && (
          <View style={styles.detectedBadge}>
            <CheckCircle size={ms(16)} color={colors.green} weight="fill" />
            <Text style={styles.detectedLabel}>Detected automatically</Text>
          </View>
        )}
      </View>

      {/* Search bar */}
      <View style={styles.searchContainer}>
        <MagnifyingGlass size={ms(18)} color={colors.secondaryText} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search timezones..."
          placeholderTextColor={colors.secondaryText}
          testID="step8.input.searchTimezone"
        />
      </View>
    </View>
  ), [selectedTimezone, isAutoDetected, searchQuery, colors, styles]);

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + Spacing.md }]}>
      {/* Top row: back chevron + progress bar */}
      <View style={styles.topRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <CaretLeft size={20} color={colors.secondaryText} weight="bold" />
        </Pressable>
        <View style={styles.progressBarArea}>
          <OnboardingProgressBar progress={CURRENT_STEP / TOTAL_STEPS} />
        </View>
      </View>

      {/* FlatList with header — no nested ScrollView */}
      <FlatList
        ref={flatListRef}
        data={filteredTimezones}
        keyExtractor={(item) => item}
        renderItem={renderTimezoneItem}
        ListHeaderComponent={ListHeader}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        style={styles.flatList}
      />

      {/* Bottom: Continue + Skip */}
      <View style={styles.bottomArea}>
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleContinue}
          activeOpacity={0.8}
          testID="step8.button.continue"
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.skipLink}
          onPress={handleSkip}
          activeOpacity={0.7}
          testID="step8.button.skip"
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
    progressBarArea: {
      flex: 1,
      marginLeft: Spacing.smd,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
      marginTop: Spacing.lg,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      marginBottom: Spacing.lg,
    },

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
      color: colors.green,
    },

    // Search bar
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.smd,
      gap: Spacing.sm,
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
    listContent: {
      paddingBottom: Spacing.md,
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

    // Bottom
    bottomArea: {
      paddingTop: Spacing.smd,
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    continueButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    skipLink: {
      alignSelf: 'center',
      marginTop: Spacing.smd,
    },
    skipText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
  });
