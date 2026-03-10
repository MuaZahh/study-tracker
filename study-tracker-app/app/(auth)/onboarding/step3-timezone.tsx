import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretRight, ArrowLeft} from 'phosphor-react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

const TIMEZONES = [
    { id: '+00:00', label: 'UK (GMT)' },
    { id: '+04:00', label: 'UAE (GMT+4)' },
    { id: '+05:30', label: 'Sri Lanka / India (GMT+5:30)' },
    { id: '+08:00', label: 'Singapore (GMT+8)' },
    { id: '-05:00', label: 'US Eastern (GMT-5)' },
    { id: '-08:00', label: 'US Pacific (GMT-8)' },
];

function detectTimezoneOffset(): string | null {
    try {
        const offsetMinutes = new Date().getTimezoneOffset();
        // getTimezoneOffset returns minutes BEHIND UTC, so negate it
        const totalMinutes = -offsetMinutes;
        const hours = Math.floor(Math.abs(totalMinutes) / 60);
        const mins = Math.abs(totalMinutes) % 60;
        const sign = totalMinutes >= 0 ? '+' : '-';
        const offsetStr = `${sign}${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        // Check if it matches one of our presets
        const match = TIMEZONES.find(tz => tz.id === offsetStr);
        return match ? match.id : null;
    } catch {
        return null;
    }
}

export default function Step3TimezoneScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const detectedTz = useMemo(() => detectTimezoneOffset(), []);
    const [selectedTz, setSelectedTz] = useState<string>(data.timezoneOffset || detectedTz || '');
    const [isAutoDetected, setIsAutoDetected] = useState(!data.timezoneOffset && !!detectedTz);
    const navigatingRef = useRef(false);

    const handleSelectManual = (tzId: string) => {
        setSelectedTz(tzId);
        setIsAutoDetected(false);
    };

    const handleSelectDetected = () => {
        if (detectedTz) {
            setSelectedTz(detectedTz);
            setIsAutoDetected(true);
        }
    };

    const handleFinish = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ timezoneOffset: selectedTz });
        router.push('/(auth)/onboarding/step4-complete');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    const detectedTzData = detectedTz ? TIMEZONES.find(tz => tz.id === detectedTz) : null;
    // Manual options: show all timezones except the detected one (it's shown separately)
    const manualTimezones = detectedTz
        ? TIMEZONES.filter(tz => tz.id !== detectedTz)
        : TIMEZONES;

    return (
        <SafeAreaView style={styles.container}>
            <StepProgressBar currentStep={3} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Where are you based?</Text>
                <Text style={styles.subtitle}>We reset your daily goals at midnight in your timezone.</Text>
            </View>

            <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false} bounces={false} scrollEnabled={false}>
                {/* Auto-detected card */}
                {detectedTzData && (
                    <TouchableOpacity
                        style={[
                            styles.detectedCard,
                            isAutoDetected && selectedTz === detectedTz && styles.detectedCardActive,
                        ]}
                        onPress={handleSelectDetected}
                        activeOpacity={0.7}
                    >
                        {/* Badge */}
                        <View style={styles.detectedBadge}>
                            <Text style={styles.detectedBadgeText}>Detected automatically</Text>
                        </View>
                        {/* Radio + label */}
                        <View style={styles.radioContainer}>
                            <View style={[
                                styles.radioOuter,
                                isAutoDetected && selectedTz === detectedTz && styles.radioOuterActive,
                            ]}>
                                {isAutoDetected && selectedTz === detectedTz && <View style={styles.radioInner} />}
                            </View>
                            <Text style={[
                                styles.tzName,
                                isAutoDetected && selectedTz === detectedTz && styles.tzNameActive,
                            ]}>
                                {detectedTzData.label}
                            </Text>
                        </View>
                    </TouchableOpacity>
                )}

                {/* Divider */}
                {detectedTzData && (
                    <Text style={styles.dividerLabel}>
                        {manualTimezones.length > 0 ? 'Or select manually' : ''}
                    </Text>
                )}

                {/* Manual timezone options */}
                <View style={styles.tzContainer}>
                    {manualTimezones.map((tz) => {
                        const active = selectedTz === tz.id && !isAutoDetected;
                        return (
                            <TouchableOpacity
                                key={tz.id}
                                style={[styles.tzCard, active && styles.tzCardActive]}
                                onPress={() => handleSelectManual(tz.id)}
                                activeOpacity={0.7}
                            >
                                <View style={styles.radioContainer}>
                                    <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                                        {active && <View style={styles.radioInner} />}
                                    </View>
                                    <Text style={[styles.tzName, active && styles.tzNameActive]}>
                                        {tz.label}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.button, !selectedTz && styles.buttonDisabled]}
                    onPress={handleFinish}
                    disabled={!selectedTz}
                    activeOpacity={0.8}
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
        // Auto-detected card
        detectedCard: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingTop: Spacing.lg,
            paddingBottom: Spacing.md,
            paddingHorizontal: Spacing.md,
            marginTop: Spacing.sm,
            marginBottom: Spacing.md,
            overflow: 'visible',
        },
        detectedCardActive: {
            borderColor: colors.accent,
            backgroundColor: `${colors.accent}08`,
        },
        detectedBadge: {
            position: 'absolute',
            top: -10,
            left: Spacing.md,
            backgroundColor: colors.accent,
            borderRadius: 999,
            paddingVertical: 3,
            paddingHorizontal: 12,
        },
        detectedBadgeText: {
            ...Typography.overline,
            color: colors.accentText,
            fontSize: 10,
        },
        dividerLabel: {
            ...Typography.overline,
            color: colors.secondaryText,
            marginBottom: Spacing.sm,
            marginTop: Spacing.xs,
        },
        tzContainer: {
            gap: Spacing.sm,
        },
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
        },
        tzNameActive: {
            ...Typography.bodyBold,
            color: colors.accent,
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
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: Spacing.xs,
        },
        buttonDisabled: {
            opacity: 0.35,
        },
        buttonText: {
            ...Typography.button,
            color: colors.accentText,
        },
    });
