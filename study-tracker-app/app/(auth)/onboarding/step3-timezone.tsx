import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretRight, CaretLeft, Minus, Plus, Sun, Moon, DeviceMobile, Tree, Drop, Flower, CloudSun } from 'phosphor-react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors, ThemeMode, PREMIUM_THEMES } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

const MIN_GOAL_HOURS = 1;
const MAX_GOAL_HOURS = 40;

interface ThemeOption {
    readonly mode: ThemeMode;
    readonly label: string;
    readonly Icon: typeof Sun;
}

const ALL_THEME_OPTIONS: readonly ThemeOption[] = [
    { mode: 'light', label: 'Light', Icon: Sun },
    { mode: 'dark', label: 'Dark', Icon: Moon },
    { mode: 'amoled', label: 'AMOLED', Icon: Moon },
    { mode: 'midnight', label: 'Midnight', Icon: Drop },
    { mode: 'forest', label: 'Forest', Icon: Tree },
    { mode: 'rose', label: 'Rosé', Icon: Flower },
    { mode: 'sunset', label: 'Sunset', Icon: CloudSun },
    { mode: 'system', label: 'System', Icon: DeviceMobile },
] as const;

// During onboarding, users are never subscribed yet — only show free themes
const THEME_OPTIONS: readonly ThemeOption[] = ALL_THEME_OPTIONS.filter(
    (opt) => !PREMIUM_THEMES.has(opt.mode)
);

export default function Step3CustomizeScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors, theme, setTheme } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [goalHours, setGoalHours] = useState(data.weeklyGoalHours);
    const navigatingRef = useRef(false);

    const handleFinish = useDebouncePress(() => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ weeklyGoalHours: goalHours });
        router.push('/(auth)/onboarding/step4-complete');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    });

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Go back">
                    <CaretLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Customize your experience</Text>
                <Text style={styles.subtitle}>Set your weekly study goal and pick a theme.</Text>
            </View>

            <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                {/* Weekly Study Goal */}
                <Text style={styles.sectionLabel}>WEEKLY STUDY GOAL</Text>
                <View style={styles.goalCard}>
                    <TouchableOpacity
                        style={[styles.goalBtn, goalHours <= MIN_GOAL_HOURS && styles.goalBtnDisabled]}
                        onPress={() => setGoalHours((h) => Math.max(MIN_GOAL_HOURS, h - 1))}
                        disabled={goalHours <= MIN_GOAL_HOURS}
                        activeOpacity={0.6}
                        accessibilityRole="button"
                        accessibilityLabel="Decrease weekly study goal"
                    >
                        <Minus size={ms(18)} color={goalHours <= MIN_GOAL_HOURS ? colors.grayDark : colors.primaryText} weight="bold" />
                    </TouchableOpacity>
                    <View style={styles.goalValueContainer}>
                        <Text style={styles.goalValue}>{goalHours}</Text>
                        <Text style={styles.goalUnit}>hrs/week</Text>
                    </View>
                    <TouchableOpacity
                        style={[styles.goalBtn, goalHours >= MAX_GOAL_HOURS && styles.goalBtnDisabled]}
                        onPress={() => setGoalHours((h) => Math.min(MAX_GOAL_HOURS, h + 1))}
                        disabled={goalHours >= MAX_GOAL_HOURS}
                        activeOpacity={0.6}
                        accessibilityRole="button"
                        accessibilityLabel="Increase weekly study goal"
                    >
                        <Plus size={ms(18)} color={goalHours >= MAX_GOAL_HOURS ? colors.grayDark : colors.primaryText} weight="bold" />
                    </TouchableOpacity>
                </View>

                {/* Theme */}
                <Text style={styles.sectionLabel}>THEME</Text>
                <View style={styles.themeRow}>
                    {THEME_OPTIONS.map((option) => {
                        const isActive = theme === option.mode;
                        return (
                            <TouchableOpacity
                                key={option.mode}
                                style={[styles.themePill, isActive && styles.themePillActive]}
                                onPress={() => {
                                    setTheme(option.mode);
                                    updateData({ themeMode: option.mode });
                                }}
                                activeOpacity={0.7}
                                accessibilityRole="radio"
                                accessibilityState={{ checked: isActive }}
                            >
                                <option.Icon
                                    size={ms(16)}
                                    color={isActive ? colors.accentText : colors.secondaryText}
                                />
                                <Text style={[styles.themePillLabel, isActive && styles.themePillLabelActive]}>
                                    {option.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <View style={{ height: Spacing.lg }} />
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={styles.button}
                    onPress={handleFinish}
                    activeOpacity={0.8}
                    testID="onboarding-step3.button.continue"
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
        content: {
            flex: 1,
        },
        contentInner: {
            paddingHorizontal: Spacing.lg,
        },
        sectionLabel: {
            ...Typography.overline,
            color: colors.secondaryText,
            marginTop: Spacing.lg,
            marginBottom: Spacing.smd,
        },
        goalCard: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            flexDirection: 'row' as const,
            alignItems: 'center' as const,
            justifyContent: 'space-between' as const,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
        },
        goalBtn: {
            width: ms(40, 0.3),
            height: ms(40, 0.3),
            borderRadius: ms(20, 0.3),
            backgroundColor: colors.card2,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
        },
        goalBtnDisabled: {
            opacity: 0.4,
        },
        goalValueContainer: {
            alignItems: 'center' as const,
        },
        goalValue: {
            ...Typography.h2,
            color: colors.primaryText,
        },
        goalUnit: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
            marginTop: Spacing.xs,
        },
        themeRow: {
            flexDirection: 'row' as const,
            gap: Spacing.sm,
        },
        themePill: {
            flex: 1,
            flexDirection: 'row' as const,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
            gap: Spacing.xs,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingVertical: Spacing.smd,
        },
        themePillActive: {
            backgroundColor: colors.accent,
            borderColor: colors.accent,
        },
        themePillLabel: {
            ...Typography.caption,
            color: colors.secondaryText,
        },
        themePillLabelActive: {
            color: colors.accentText,
        },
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
            paddingVertical: Spacing.mld,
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
