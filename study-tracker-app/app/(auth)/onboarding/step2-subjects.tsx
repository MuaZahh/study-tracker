import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    TextInput,
    FlatList,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretRight, CaretLeft, MagnifyingGlass } from 'phosphor-react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { TIMEZONES, getDeviceTimezone, getGMTOffset } from '@/src/constants/timezones';

export default function Step2TimezoneScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const detectedTz = useMemo(() => getDeviceTimezone(), []);

    const [selectedTz, setSelectedTz] = useState<string>(
        data.timezoneOffset || detectedTz,
    );
    const [search, setSearch] = useState('');
    const navigatingRef = useRef(false);

    const filteredTimezones = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return TIMEZONES;
        return TIMEZONES.filter((tz) => {
            if (tz.toLowerCase().includes(q)) return true;
            const offset = getGMTOffset(tz).toLowerCase();
            return offset.includes(q);
        });
    }, [search]);

    const handleSelect = useCallback((tz: string) => {
        setSelectedTz(tz);
    }, []);

    const handleNext = useDebouncePress(() => {
        if (navigatingRef.current || !selectedTz) return;
        navigatingRef.current = true;
        updateData({ timezoneOffset: selectedTz });
        router.push('/(auth)/onboarding/step3-timezone');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    });

    const renderItem = useCallback(({ item }: { item: string }) => {
        const isSelected = item === selectedTz;
        const offset = getGMTOffset(item);
        return (
            <TouchableOpacity
                style={[styles.tzCard, isSelected && styles.tzCardActive]}
                onPress={() => handleSelect(item)}
                activeOpacity={0.7}
                testID={`onboarding-step2.timezone.${item}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
            >
                <View style={styles.radioContainer}>
                    <View style={[styles.radioOuter, isSelected && styles.radioOuterActive]}>
                        {isSelected && <View style={styles.radioInner} />}
                    </View>
                    <Text
                        style={[styles.tzName, isSelected && styles.tzNameActive]}
                        numberOfLines={1}
                    >
                        {item}
                    </Text>
                    <Text style={[styles.tzOffset, isSelected && { color: colors.accent }]}>
                        {offset}
                    </Text>
                </View>
            </TouchableOpacity>
        );
    }, [selectedTz, handleSelect, styles, colors.accent]);

    const keyExtractor = useCallback((item: string) => item, []);

    const detectedOffset = useMemo(() => getGMTOffset(detectedTz), [detectedTz]);

    const ListHeaderComponent = useMemo(() => (
        <View>
            {/* Detected timezone — always shown at top */}
            <Text style={styles.sectionLabel}>YOUR TIMEZONE</Text>
            <TouchableOpacity
                style={[
                    styles.detectedCard,
                    selectedTz === detectedTz && styles.detectedCardActive,
                ]}
                onPress={() => handleSelect(detectedTz)}
                activeOpacity={0.7}
                testID="onboarding-step2.timezone.detected"
                accessibilityRole="radio"
                accessibilityState={{ checked: selectedTz === detectedTz }}
            >
                <View style={styles.radioContainer}>
                    <View style={[
                        styles.radioOuter,
                        selectedTz === detectedTz && styles.radioOuterActive,
                    ]}>
                        {selectedTz === detectedTz && <View style={styles.radioInner} />}
                    </View>
                    <Text style={[
                        styles.tzName,
                        selectedTz === detectedTz && styles.tzNameActive,
                    ]}>
                        {detectedTz}
                    </Text>
                    <Text style={[
                        styles.tzOffset,
                        selectedTz === detectedTz && { color: colors.accent },
                    ]}>
                        {detectedOffset}
                    </Text>
                </View>
            </TouchableOpacity>

            {/* Search bar */}
            <Text style={styles.sectionLabel}>ALL TIMEZONES</Text>
            <View style={styles.searchContainer}>
                <MagnifyingGlass size={16} color={colors.secondaryText} />
                <TextInput
                    style={styles.searchInput}
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search timezones..."
                    placeholderTextColor={colors.secondaryText}
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="search"
                    testID="onboarding-step2.input.search"
                />
            </View>
        </View>
    // eslint-disable-next-line react-hooks/exhaustive-deps
    ), [selectedTz, detectedTz, detectedOffset, search, colors, styles]);

    const ItemSeparator = useCallback(
        () => <View style={styles.separator} />,
        [styles],
    );

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <CaretLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Where are you based?</Text>
                <Text style={styles.subtitle}>
                    We reset your daily goals at midnight in your timezone.
                </Text>
            </View>

            <KeyboardAvoidingView
                style={styles.listWrapper}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <FlatList
                    data={filteredTimezones}
                    keyExtractor={keyExtractor}
                    renderItem={renderItem}
                    ListHeaderComponent={ListHeaderComponent}
                    ItemSeparatorComponent={ItemSeparator}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    initialNumToRender={20}
                    maxToRenderPerBatch={30}
                    windowSize={10}
                    removeClippedSubviews
                    testID="onboarding-step2.list.timezones"
                />
            </KeyboardAvoidingView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.button, !selectedTz && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={!selectedTz}
                    activeOpacity={0.8}
                    testID="onboarding-step2.button.continue"
                >
                    <Text style={styles.buttonText}>Continue</Text>
                    <CaretRight size={20} color={colors.accentText} />
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: colors.offWhite,
        },
        header: {
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.sm,
            paddingBottom: Spacing.md,
        },
        backButton: {
            marginBottom: Spacing.md,
            alignSelf: 'flex-start',
            padding: Spacing.xs,
            marginLeft: -Spacing.xs,
        },
        title: {
            ...Typography.h1,
            color: colors.primaryText,
            marginBottom: Spacing.xs,
        },
        subtitle: {
            ...Typography.body,
            color: colors.secondaryText,
        },
        listWrapper: {
            flex: 1,
        },
        listContent: {
            paddingHorizontal: Spacing.lg,
            paddingBottom: Spacing.lg,
        },
        sectionLabel: {
            ...Typography.overline,
            color: colors.secondaryText,
            marginTop: Spacing.md,
            marginBottom: Spacing.smd,
        },
        // Detected card
        detectedCard: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
            marginBottom: Spacing.sm,
        },
        detectedCardActive: {
            borderColor: colors.accent,
            backgroundColor: `${colors.accent}08`,
        },
        // Search bar
        searchContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card2,
            borderRadius: BorderRadius.lg,
            paddingHorizontal: Spacing.smd,
            paddingVertical: Spacing.sm,
            gap: Spacing.sm,
            marginBottom: Spacing.sm,
        },
        searchInput: {
            flex: 1,
            ...Typography.body,
            color: colors.primaryText,
            padding: 0,
        },
        // Timezone list items
        tzCard: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
        },
        tzCardActive: {
            borderColor: colors.accent,
            backgroundColor: `${colors.accent}08`,
        },
        separator: {
            height: Spacing.sm,
        },
        radioContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.md,
        },
        radioOuter: {
            width: ms(22, 0.3),
            height: ms(22, 0.3),
            borderRadius: ms(11, 0.3),
            borderWidth: 2,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
        },
        radioOuterActive: {
            borderColor: colors.accent,
        },
        radioInner: {
            width: ms(12, 0.3),
            height: ms(12, 0.3),
            borderRadius: ms(6, 0.3),
            backgroundColor: colors.accent,
        },
        tzName: {
            ...Typography.body,
            color: colors.primaryText,
            flex: 1,
        },
        tzNameActive: {
            ...Typography.bodyBold,
            color: colors.accent,
        },
        tzOffset: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
            marginLeft: Spacing.sm,
            flexShrink: 0,
        },
        // Footer
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            backgroundColor: colors.offWhite,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        button: {
            backgroundColor: colors.accent,
            borderRadius: BorderRadius.md,
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: Spacing.xs,
        },
        buttonDisabled: {
            opacity: 0.4,
        },
        buttonText: {
            ...Typography.button,
            color: colors.accentText,
        },
    });
