import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, ArrowLeft } from 'lucide-react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

const TIMEZONES = [
    { id: '+00:00', label: 'UK (GMT)' },
    { id: '+04:00', label: 'UAE (GMT+4)' },
    { id: '+05:30', label: 'Sri Lanka / India (GMT+5:30)' },
    { id: '+08:00', label: 'Singapore (GMT+8)' },
    { id: '-05:00', label: 'US Eastern (GMT-5)' },
    { id: '-08:00', label: 'US Pacific (GMT-8)' },
];

export default function Step3TimezoneScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedTz, setSelectedTz] = useState<string>(data.timezoneOffset || '');
    const navigatingRef = useRef(false);

    const handleFinish = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ timezoneOffset: selectedTz });
        router.push('/(auth)/onboarding/step4-complete');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    return (
        <SafeAreaView style={styles.container}>
            <StepProgressBar currentStep={3} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Where are you based?</Text>
                <Text style={styles.subtitle}>We use this to reset your daily habits and goals at midnight in your time.</Text>
            </View>

            <View style={styles.content}>
                <View style={styles.tzContainer}>
                    {TIMEZONES.map((tz) => {
                        const active = selectedTz === tz.id;
                        return (
                            <TouchableOpacity
                                key={tz.id}
                                style={[styles.tzCard, active && styles.tzCardActive]}
                                onPress={() => setSelectedTz(tz.id)}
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
            </View>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.button, !selectedTz && styles.buttonDisabled]}
                    onPress={handleFinish}
                    disabled={!selectedTz}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>Continue</Text>
                    <ChevronRight size={20} color="#FFF" />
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
            paddingHorizontal: Spacing.lg,
        },
        tzContainer: {
            gap: Spacing.sm,
        },
        tzCard: {
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
        },
        tzCardActive: {
            borderColor: colors.focusBlue,
            backgroundColor: `${colors.focusBlue}08`,
        },
        radioContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.md,
        },
        radioOuter: {
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 2,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
        },
        radioOuterActive: {
            borderColor: colors.focusBlue,
        },
        radioInner: {
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: colors.focusBlue,
        },
        tzName: {
            ...Typography.body,
            color: colors.primaryText,
        },
        tzNameActive: {
            ...Typography.bodyBold,
            color: colors.focusBlue,
        },
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            backgroundColor: colors.offWhite,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        button: {
            backgroundColor: colors.focusBlue,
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
            color: '#FFF',
        },
    });
