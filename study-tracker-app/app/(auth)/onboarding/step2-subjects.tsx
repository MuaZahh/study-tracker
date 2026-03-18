import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretRight, CaretLeft, MagnifyingGlass} from 'phosphor-react-native';
import Svg, { Path } from 'react-native-svg';
import { useOnboarding, SelectedSubject } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { getBoard, getTier } from '@/src/data/onboarding/curriculums';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

function parseSubjectName(name: string) {
    const m = name.match(/\((\d+)\)\s*$/);
    return {
        displayName: m ? name.replace(/\s*\(\d+\)\s*$/, '') : name,
        code: m ? m[1] : null,
    };
}

export default function Step2SubjectsScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedSubjects, setSelectedSubjects] = useState<SelectedSubject[]>(data.selectedSubjects || []);
    const navigatingRef = useRef(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTier, setActiveTier] = useState('all');

    // Build sections from selected tiers
    const allSections = useMemo(() => {
        const sections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[] = [];
        data.selectedTiers.forEach((st) => {
            const board = getBoard(st.boardId);
            const tier = getTier(st.boardId, st.tierId);
            if (board && tier) {
                sections.push({
                    boardName: board.shortName || board.name,
                    tierName: tier.name,
                    boardId: board.id,
                    tierId: tier.id,
                    subjects: tier.subjects,
                });
            }
        });
        return sections;
    }, [data.selectedTiers]);

    // Filter by active tier tab and search query
    const filteredSections = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return allSections
            .filter(s => activeTier === 'all' || s.tierId === activeTier)
            .map(section => ({
                ...section,
                subjects: q
                    ? section.subjects.filter((s: any) => s.name.toLowerCase().includes(q))
                    : section.subjects,
            }))
            .filter(section => section.subjects.length > 0);
    }, [allSections, activeTier, searchQuery]);

    const toggleSubject = (boardId: string, tierId: string, subjectId: string) => {
        setSelectedSubjects((prev) => {
            const exists = prev.find(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);
            if (exists) return prev.filter(s => !(s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId));
            return [...prev, { boardId, tierId, subjectId }];
        });
    };

    const isSelected = (boardId: string, tierId: string, subjectId: string) =>
        selectedSubjects.some(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);

    const handleNext = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedSubjects });
        router.push('/(auth)/onboarding/step3-timezone');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    const handleSkip = () => {
        if (navigatingRef.current) return;
        navigatingRef.current = true;
        updateData({ selectedSubjects: [] });
        router.push('/(auth)/onboarding/step3-timezone');
        setTimeout(() => { navigatingRef.current = false; }, 1000);
    };

    const showTierTabs = allSections.length > 1;

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7}>
                    <CaretLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Pick your subjects</Text>
                <Text style={styles.subtitle}>Select the subjects you want to track.</Text>
            </View>

            {/* MagnifyingGlass bar */}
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
                    testID="onboarding-step2.input.search"
                />
            </View>

            {/* Tier filter tabs */}
            {showTierTabs && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tierTabsScroll} contentContainerStyle={styles.tierTabsContent} bounces={false} overScrollMode="never">
                    <TouchableOpacity
                        style={[styles.tierTab, activeTier === 'all' && styles.tierTabActive]}
                        onPress={() => setActiveTier('all')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tierTabText, activeTier === 'all' && styles.tierTabTextActive]}>All</Text>
                    </TouchableOpacity>
                    {allSections.map((section) => (
                        <TouchableOpacity
                            key={section.tierId}
                            style={[styles.tierTab, activeTier === section.tierId && styles.tierTabActive]}
                            onPress={() => setActiveTier(section.tierId)}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.tierTabText, activeTier === section.tierId && styles.tierTabTextActive]}>
                                {section.tierName}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}

            {/* Subject list */}
            <ScrollView style={styles.subjectsScroll} contentContainerStyle={styles.subjectsContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                {filteredSections.length === 0 ? (
                    <Text style={styles.emptyText}>No subjects found</Text>
                ) : (
                    filteredSections.map((section) => (
                        <View key={`${section.boardId}-${section.tierId}`}>
                            {activeTier === 'all' && (
                                <Text style={styles.sectionLabel}>{section.tierName}</Text>
                            )}
                            <View style={styles.listCard}>
                                {section.subjects.map((subject: any, i: number) => {
                                    const active = isSelected(section.boardId, section.tierId, subject.id);
                                    const { displayName, code } = parseSubjectName(subject.name);
                                    const isLast = i === section.subjects.length - 1;
                                    return (
                                        <TouchableOpacity
                                            key={subject.id}
                                            style={[styles.row, active && styles.rowActive, !isLast && styles.rowBorder]}
                                            onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                            activeOpacity={0.6}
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
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.skipSection}>
                    <Text style={styles.skipNote}>You can always add subjects later in Settings</Text>
                    <TouchableOpacity onPress={handleSkip} activeOpacity={0.7} testID="onboarding-step2.button.skip">
                        <Text style={styles.skipText}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity
                    style={[styles.button, selectedSubjects.length === 0 && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={selectedSubjects.length === 0}
                    activeOpacity={0.8}
                    testID="onboarding-step2.button.continue"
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
        searchContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card2,
            borderRadius: BorderRadius.sm,
            marginHorizontal: Spacing.lg,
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
        // Tier filter tabs
        tierTabsScroll: {
            flexGrow: 0,
        },
        tierTabsContent: {
            paddingHorizontal: Spacing.lg,
            paddingVertical: 10,
            gap: 8,
        },
        tierTab: {
            paddingHorizontal: sw(14),
            paddingVertical: sh(6),
            borderRadius: BorderRadius.full,
            backgroundColor: colors.card2,
            borderWidth: 1.5,
            borderColor: 'transparent',
        },
        tierTabActive: {
            backgroundColor: 'transparent',
            borderColor: colors.accent,
        },
        tierTabText: {
            ...Typography.caption,
            color: colors.secondaryText,
        },
        tierTabTextActive: {
            color: colors.primaryText,
        },
        // Subject pills scroll area
        subjectsScroll: {
            flex: 1,
        },
        subjectsContent: {
            paddingHorizontal: Spacing.lg,
            paddingBottom: Spacing.sm,
        },
        sectionLabel: {
            ...Typography.overline,
            fontFamily: FontFamily.semiBold,
            letterSpacing: 0.6,
            color: colors.secondaryText,
            paddingTop: 10,
            paddingBottom: 6,
        },
        listCard: {
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
            marginBottom: 4,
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
            backgroundColor: colors.primaryText,
            borderColor: colors.primaryText,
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
            paddingVertical: 40,
            color: colors.secondaryText,
        },
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            backgroundColor: colors.offWhite,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        skipSection: {
            alignItems: 'center',
            marginBottom: Spacing.md,
        },
        skipNote: {
            ...Typography.caption,
            color: colors.secondaryText,
            textAlign: 'center',
            marginBottom: 8,
        },
        skipText: {
            ...Typography.bodySmallBold,
            color: colors.secondaryText,
            textAlign: 'center',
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
