import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, ChevronDown, ChevronUp, ArrowLeft } from 'lucide-react-native';
import { useOnboarding, SelectedTier } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { CURRICULUMS } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';

import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

export default function Step1BoardsScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedTiers, setSelectedTiers] = useState<SelectedTier[]>(data.selectedTiers || []);
    const navigatingRef = useRef(false);
    // Auto-expand all boards on first render
    const [expandedBoards, setExpandedBoards] = useState<Record<string, boolean>>({});

    const toggleBoard = (boardId: string) => {
        setExpandedBoards(prev => ({ ...prev, [boardId]: !prev[boardId] }));
    };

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
        <SafeAreaView style={styles.container}>
            <StepProgressBar currentStep={2} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>What are you studying?</Text>
                <Text style={styles.subtitle}>Select all the exam boards and levels you are currently taking.</Text>
            </View>

            <View style={styles.body}>
                {CURRICULUMS.map((board) => {
                    const isExpanded = expandedBoards[board.id] === true;
                    return (
                        <View key={board.id} style={styles.boardGroup}>
                            <TouchableOpacity
                                style={styles.boardHeaderRow}
                                onPress={() => toggleBoard(board.id)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.boardTitle}>{board.name}</Text>
                                {isExpanded ? (
                                    <ChevronUp size={20} color={colors.secondaryText} />
                                ) : (
                                    <ChevronDown size={20} color={colors.secondaryText} />
                                )}
                            </TouchableOpacity>

                            {isExpanded && (
                                <View style={styles.tierContainer}>
                                    {board.tiers.map((tier) => {
                                        const active = isSelected(board.id, tier.id);
                                        return (
                                            <TouchableOpacity
                                                key={tier.id}
                                                style={[styles.tierCard, active && styles.tierCardActive]}
                                                onPress={() => toggleTier(board.id, tier.id)}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={[styles.tierName, active && styles.tierNameActive]}>
                                                    {tier.name}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    );
                })}
            </View>

            <View style={styles.footer}>
                <View style={styles.skipSection}>
                    <Text style={styles.skipNote}>You can always add subjects later in Settings</Text>
                    <TouchableOpacity onPress={handleSkip} activeOpacity={0.7}>
                        <Text style={styles.skipText}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity
                    style={[styles.button, selectedTiers.length === 0 && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={selectedTiers.length === 0}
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
        body: {
            flex: 1,
            paddingHorizontal: Spacing.lg,
        },
        boardGroup: {
            gap: Spacing.md,
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            borderWidth: 1,
            borderColor: colors.border,
        },
        boardHeaderRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        boardTitle: {
            ...Typography.h3,
            color: colors.primaryText,
            flex: 1,
            marginRight: Spacing.sm,
        },
        tierContainer: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: Spacing.sm,
        },
        tierCard: {
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.md,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 80,
        },
        tierCardActive: {
            borderColor: colors.focusBlue,
            backgroundColor: colors.focusBlue,
            borderWidth: 0,
        },
        tierName: {
            ...Typography.bodyBold,
            color: colors.primaryText,
        },
        tierNameActive: {
            color: '#FFF',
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
        skipSection: {
            alignItems: 'center',
            marginBottom: Spacing.md,
        },
        skipNote: {
            fontSize: 12,
            color: colors.secondaryText,
            textAlign: 'center',
            marginBottom: 8,
        },
        skipText: {
            fontSize: 14,
            color: colors.secondaryText,
            textAlign: 'center',
        },
    });
