import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretRight, CaretLeft} from 'phosphor-react-native';
import { useOnboarding, SelectedTier } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { CURRICULUMS } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, FontFamily, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';


export default function Step1BoardsScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedTiers, setSelectedTiers] = useState<SelectedTier[]>(data.selectedTiers || []);
    const navigatingRef = useRef(false);

    const toggleTier = (boardId: string, tierId: string) => {
        setSelectedTiers((prev) => {
            const exists = prev.find(t => t.boardId === boardId && t.tierId === tierId);
            if (exists) {
                return prev.filter(t => !(t.boardId === boardId && t.tierId === tierId));
            } else {
                return [...prev, { boardId, tierId }];
            }
        });
    };

    const isSelected = (boardId: string, tierId: string) => {
        return selectedTiers.some(t => t.boardId === boardId && t.tierId === tierId);
    };

    const handleNext = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedTiers });
        router.push('/(auth)/onboarding/step2-subjects');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    const handleSkip = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedTiers: [], selectedSubjects: [] });
        router.push('/(auth)/onboarding/step3-timezone');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7}>
                    <CaretLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>What are you studying?</Text>
                <Text style={styles.subtitle}>Select all the exam boards and levels you're taking.</Text>
            </View>

            <View style={styles.body}>
                {CURRICULUMS.map((board) => (
                    <View key={board.id} style={styles.boardCard}>
                        <Text style={styles.boardName}>{board.name}</Text>
                        <View style={styles.tierGrid}>
                            {board.tiers.map((tier) => {
                                const active = isSelected(board.id, tier.id);
                                return (
                                    <TouchableOpacity
                                        key={tier.id}
                                        style={[styles.tierPill, active && styles.tierPillActive]}
                                        onPress={() => toggleTier(board.id, tier.id)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[styles.tierLabel, active && styles.tierLabelActive]}>
                                            {tier.name}
                                        </Text>
                                        <View style={[styles.tierCount, active && styles.tierCountActive]}>
                                            <Text style={[styles.tierCountText, active && styles.tierCountTextActive]}>
                                                {tier.subjects.length}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ))}
            </View>

            <View style={styles.footer}>
                <View style={styles.skipSection}>
                    <Text style={styles.skipNote}>You can always add subjects later in Settings</Text>
                    <TouchableOpacity onPress={handleSkip} activeOpacity={0.7} testID="onboarding-step1.button.skip">
                        <Text style={styles.skipText}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity
                    style={[styles.button, selectedTiers.length === 0 && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={selectedTiers.length === 0}
                    activeOpacity={0.8}
                    testID="onboarding-step1.button.continue"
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
            paddingTop: Spacing.xs,
            paddingBottom: Spacing.sm,
        },
        backButton: {
            marginBottom: Spacing.sm,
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
        body: {
            flex: 1,
            paddingHorizontal: Spacing.lg,
            gap: sh(20),
        },
        boardCard: {
            backgroundColor: colors.card,
            borderRadius: ms(16),
            padding: sw(16),
            borderWidth: 1,
            borderColor: colors.border,
        },
        boardName: {
            ...Typography.caption,
            fontFamily: FontFamily.semiBold,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            color: colors.secondaryText,
            marginBottom: 14,
        },
        tierGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: sw(8),
        },
        tierPill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: sw(6),
            paddingVertical: sh(10),
            paddingHorizontal: sw(14),
            backgroundColor: colors.card2,
            borderWidth: 1.5,
            borderColor: colors.border,
            borderRadius: ms(12),
            minWidth: sw(90),
            justifyContent: 'center',
        },
        tierPillActive: {
            backgroundColor: colors.accent,
            borderColor: colors.accent,
        },
        tierLabel: {
            ...Typography.body,
            fontFamily: FontFamily.semiBold,
            color: colors.primaryText,
        },
        tierLabelActive: {
            color: colors.accentText,
        },
        tierCount: {
            backgroundColor: colors.accentDim,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: BorderRadius.full,
        },
        tierCountActive: {
            backgroundColor: colors.accentText + '40',
        },
        tierCountText: {
            ...Typography.captionSmall,
            fontFamily: FontFamily.semiBold,
            color: colors.gray,
        },
        tierCountTextActive: {
            color: colors.accentText + '99',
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
        skipSection: {
            alignItems: 'center',
            marginBottom: Spacing.md,
        },
        skipNote: {
            ...Typography.captionSmall,
            color: colors.gray,
            textAlign: 'center',
            marginBottom: 8,
        },
        skipText: {
            ...Typography.bodySmallBold,
            color: colors.primaryText,
            textAlign: 'center',
        },
    });
