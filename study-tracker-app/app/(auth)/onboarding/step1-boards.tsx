import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretRight, MagnifyingGlass } from 'phosphor-react-native';
import Svg, { Path } from 'react-native-svg';
import { useOnboarding, SelectedTier, SelectedSubject } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { CURRICULUMS, getBoard, getTier } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, FontFamily, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

function parseSubjectName(name: string) {
    const m = name.match(/\((\d+)\)\s*$/);
    return {
        displayName: m ? name.replace(/\s*\(\d+\)\s*$/, '') : name,
        code: m ? m[1] : null,
    };
}

export default function Step1BoardsScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedTiers, setSelectedTiers] = useState<SelectedTier[]>(data.selectedTiers || []);
    const [selectedSubjects, setSelectedSubjects] = useState<SelectedSubject[]>(data.selectedSubjects || []);
    const [searchQuery, setSearchQuery] = useState('');
    const navigatingRef = useRef(false);

    // Board/tier toggle
    const toggleTier = (boardId: string, tierId: string) => {
        setSelectedTiers((prev) => {
            const exists = prev.find(t => t.boardId === boardId && t.tierId === tierId);
            if (exists) {
                // Also remove subjects for the deselected tier
                setSelectedSubjects((prevSubs) =>
                    prevSubs.filter(s => !(s.boardId === boardId && s.tierId === tierId))
                );
                return prev.filter(t => !(t.boardId === boardId && t.tierId === tierId));
            }
            return [...prev, { boardId, tierId }];
        });
    };

    const isTierSelected = (boardId: string, tierId: string) =>
        selectedTiers.some(t => t.boardId === boardId && t.tierId === tierId);

    // Subject toggle
    const toggleSubject = (boardId: string, tierId: string, subjectId: string) => {
        setSelectedSubjects((prev) => {
            const exists = prev.find(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);
            if (exists) return prev.filter(s => !(s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId));
            return [...prev, { boardId, tierId, subjectId }];
        });
    };

    const isSubjectSelected = (boardId: string, tierId: string, subjectId: string) =>
        selectedSubjects.some(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);

    // Build subject sections from selected tiers
    const subjectSections = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const sections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[] = [];
        selectedTiers.forEach((st) => {
            const board = getBoard(st.boardId);
            const tier = getTier(st.boardId, st.tierId);
            if (board && tier) {
                const filtered = q
                    ? tier.subjects.filter((s: any) => s.name.toLowerCase().includes(q))
                    : tier.subjects;
                if (filtered.length > 0) {
                    sections.push({
                        boardName: board.shortName || board.name,
                        tierName: tier.name,
                        boardId: board.id,
                        tierId: tier.id,
                        subjects: filtered,
                    });
                }
            }
        });
        return sections;
    }, [selectedTiers, searchQuery]);

    const hasSubjectsToShow = selectedTiers.length > 0;
    const canContinue = selectedTiers.length > 0 && selectedSubjects.length > 0;

    const handleNext = useDebouncePress(() => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedTiers, selectedSubjects });
        router.push('/(auth)/onboarding/step2-subjects');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    });

    const handleSkip = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedTiers: [], selectedSubjects: [] });
        router.push('/(auth)/onboarding/step2-subjects');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.header}>
                <Text style={styles.title}>What are you studying?</Text>
                <Text style={styles.subtitle}>Select your exam boards, then pick your subjects.</Text>
            </View>

            <ScrollView
                style={styles.scrollArea}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
            >
                {/* Board/tier selection */}
                {CURRICULUMS.map((board) => (
                    <View key={board.id} style={styles.boardCard}>
                        <Text style={styles.boardName}>{board.name}</Text>
                        <View style={styles.tierGrid}>
                            {board.tiers.map((tier) => {
                                const active = isTierSelected(board.id, tier.id);
                                return (
                                    <TouchableOpacity
                                        key={tier.id}
                                        style={[styles.tierPill, active && styles.tierPillActive]}
                                        onPress={() => toggleTier(board.id, tier.id)}
                                        activeOpacity={0.7}
                                        accessibilityRole="radio"
                                        accessibilityState={{ checked: active }}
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

                {/* Subjects section — only visible when tiers are selected */}
                {hasSubjectsToShow && (
                    <>
                        <View style={styles.divider} />
                        <Text style={styles.subjectsSectionTitle}>Pick your subjects</Text>

                        {/* Search bar */}
                        <View style={styles.searchContainer}>
                            <MagnifyingGlass size={16} color={colors.secondaryText} />
                            <TextInput
                                style={styles.searchInput}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder="Search subjects..."
                                placeholderTextColor={colors.secondaryText}
                                autoCorrect={false}
                                autoCapitalize="none"
                                testID="onboarding-step1.input.search"
                            />
                        </View>

                        {/* Subject lists by tier */}
                        {subjectSections.length === 0 ? (
                            <Text style={styles.emptyText}>No subjects match your search</Text>
                        ) : (
                            subjectSections.map((section) => (
                                <View key={`${section.boardId}-${section.tierId}`}>
                                    <Text style={styles.sectionLabel}>{section.tierName}</Text>
                                    <View style={styles.listCard}>
                                        {section.subjects.map((subject: any, i: number) => {
                                            const active = isSubjectSelected(section.boardId, section.tierId, subject.id);
                                            const { displayName, code } = parseSubjectName(subject.name);
                                            const isLast = i === section.subjects.length - 1;
                                            return (
                                                <TouchableOpacity
                                                    key={subject.id}
                                                    style={[styles.row, active && styles.rowActive, !isLast && styles.rowBorder]}
                                                    onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                                    activeOpacity={0.6}
                                                    accessibilityRole="checkbox"
                                                    accessibilityState={{ checked: active }}
                                                >
                                                    <View style={[styles.checkbox, active && styles.checkboxSelected]}>
                                                        {active && (
                                                            <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                                                                <Path d="M2 6L5 9L10 3" stroke={colors.offWhite} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                                                            </Svg>
                                                        )}
                                                    </View>
                                                    <Text style={[styles.rowName, active && styles.rowNameSelected]} numberOfLines={1}>
                                                        {displayName}
                                                    </Text>
                                                    {code && (
                                                        <Text style={styles.rowCode}>{code}</Text>
                                                    )}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            ))
                        )}
                    </>
                )}

                <View style={{ height: Spacing.md }} />
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.skipSection}>
                    <Text style={styles.skipNote}>You can always add subjects later in Settings</Text>
                    <TouchableOpacity onPress={handleSkip} activeOpacity={0.7} testID="onboarding-step1.button.skip" accessibilityRole="button" accessibilityLabel="Skip subject selection">
                        <Text style={styles.skipText}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity
                    style={[styles.button, !canContinue && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={!canContinue}
                    activeOpacity={0.8}
                    testID="onboarding-step1.button.continue"
                >
                    <Text style={styles.buttonText}>
                        {selectedSubjects.length > 0 ? `Continue (${selectedSubjects.length} selected)` : 'Continue'}
                    </Text>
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
        title: {
            ...Typography.h1,
            color: colors.primaryText,
            marginBottom: Spacing.xs,
        },
        subtitle: {
            ...Typography.body,
            color: colors.secondaryText,
        },
        scrollArea: {
            flex: 1,
        },
        scrollContent: {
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
            marginBottom: Spacing.smd,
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
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: ms(10),
            paddingVertical: sh(3),
            borderRadius: BorderRadius.full,
        },
        tierCountActive: {
            borderColor: colors.accentText + '50',
        },
        tierCountText: {
            ...Typography.captionSmall,
            fontFamily: FontFamily.semiBold,
            color: colors.gray,
        },
        tierCountTextActive: {
            color: colors.accentText,
        },
        // Divider between boards and subjects
        divider: {
            height: 1,
            backgroundColor: colors.border,
            marginVertical: Spacing.xs,
        },
        subjectsSectionTitle: {
            ...Typography.h3,
            color: colors.primaryText,
        },
        // Search bar
        searchContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card2,
            borderRadius: BorderRadius.sm,
            paddingHorizontal: sw(14),
            height: sh(42),
            gap: sw(10),
        },
        searchInput: {
            flex: 1,
            ...Typography.bodySmall,
            color: colors.primaryText,
            paddingVertical: 0,
        },
        // Subject section
        sectionLabel: {
            ...Typography.overline,
            fontFamily: FontFamily.semiBold,
            letterSpacing: 0.6,
            color: colors.secondaryText,
            paddingTop: Spacing.xs,
            paddingBottom: Spacing.sm,
        },
        listCard: {
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
        },
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: sh(12),
            paddingHorizontal: sw(14),
            gap: sw(12),
        },
        rowActive: {
            backgroundColor: `${colors.accent}10`,
        },
        rowBorder: {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
        },
        checkbox: {
            width: ms(22, 0.3),
            height: ms(22, 0.3),
            borderRadius: ms(6, 0.3),
            borderWidth: 2,
            borderColor: colors.track,
            alignItems: 'center',
            justifyContent: 'center',
        },
        checkboxSelected: {
            backgroundColor: colors.accent,
            borderColor: colors.accent,
        },
        rowName: {
            flex: 1,
            ...Typography.bodySmall,
            fontFamily: FontFamily.medium,
            color: colors.primaryText,
        },
        rowNameSelected: {
            fontFamily: FontFamily.semiBold,
        },
        rowCode: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        emptyText: {
            ...Typography.bodySmall,
            textAlign: 'center',
            paddingVertical: Spacing.xxl,
            color: colors.secondaryText,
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
            opacity: 0.4,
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
            marginBottom: Spacing.sm,
        },
        skipText: {
            ...Typography.bodySmallBold,
            color: colors.primaryText,
            textAlign: 'center',
        },
    });
