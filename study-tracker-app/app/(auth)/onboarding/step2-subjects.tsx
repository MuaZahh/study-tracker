import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, ChevronDown, ChevronUp, ArrowLeft, Check, Search } from 'lucide-react-native';
import { useOnboarding, SelectedSubject } from '@/src/components/onboarding/OnboardingContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { getBoard, getTier } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

function parseSubjectName(name: string) {
    const m = name.match(/\((\d+)\)\s*$/);
    return { displayName: m ? name.replace(/\s*\(\d+\)\s*$/, '') : name, code: m?.[1] ?? null };
}

export default function Step2SubjectsScreen() {
    const router = useRouter();
    const { data, updateData } = useOnboarding();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [selectedSubjects, setSelectedSubjects] = useState<SelectedSubject[]>(data.selectedSubjects || []);
    const navigatingRef = useRef(false);
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
    const [searchQuery, setSearchQuery] = useState('');

    const toggleSection = (sectionId: string) => {
        setExpandedSections(prev => ({ ...prev, [sectionId]: !prev[sectionId] }));
    };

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

    const availableSections = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return allSections;
        return allSections
            .map(section => ({
                ...section,
                subjects: section.subjects.filter((s: any) => s.name.toLowerCase().includes(q)),
            }))
            .filter(section => section.subjects.length > 0);
    }, [allSections, searchQuery]);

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

    return (
        <SafeAreaView style={styles.container}>
            <StepProgressBar currentStep={2} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Pick your subjects</Text>
                <Text style={styles.subtitle}>Select the subjects you want to track for your chosen boards.</Text>
            </View>

            <View style={styles.searchContainer}>
                <Search size={18} color={colors.secondaryText} />
                <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search subjects..."
                    placeholderTextColor={colors.secondaryText}
                    autoCorrect={false}
                    autoCapitalize="none"
                />
            </View>

            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {availableSections.map((section) => {
                    const sectionId = `${section.boardId}-${section.tierId}`;
                    const isExpanded = expandedSections[sectionId] === true;
                    const count = section.subjects.length;

                    return (
                        <View key={sectionId}>
                            <TouchableOpacity
                                style={styles.sectionHeader}
                                onPress={() => toggleSection(sectionId)}
                                activeOpacity={0.6}
                            >
                                <Text style={styles.sectionTitle}>{section.boardName} {section.tierName}</Text>
                                <View style={styles.sectionRight}>
                                    <View style={styles.countBadge}>
                                        <Text style={styles.countBadgeText}>{count}</Text>
                                    </View>
                                    {isExpanded
                                        ? <ChevronUp size={18} color={colors.secondaryText} />
                                        : <ChevronDown size={18} color={colors.secondaryText} />}
                                </View>
                            </TouchableOpacity>

                            {isExpanded && <ScrollView style={styles.subjectScroll} nestedScrollEnabled showsVerticalScrollIndicator>
                                {section.subjects.map((subject: any, index: number) => {
                                    const active = isSelected(section.boardId, section.tierId, subject.id);
                                    const { displayName, code } = parseSubjectName(subject.name);
                                    const isLast = index === section.subjects.length - 1;
                                    return (
                                        <TouchableOpacity
                                            key={subject.id}
                                            style={[
                                                styles.subjectRow,
                                                active && styles.subjectRowActive,
                                                !isLast && styles.subjectRowBorder,
                                            ]}
                                            onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                            activeOpacity={0.6}
                                        >
                                            {active && <View style={styles.accentBar} />}
                                            <View style={styles.subjectInfo}>
                                                <Text style={styles.subjectName}>{displayName}</Text>
                                                {(code || subject.syllabusYear) && (
                                                    <Text style={styles.subjectMeta}>
                                                        {[code, subject.syllabusYear && `Syllabus ${subject.syllabusYear}`].filter(Boolean).join(' · ')}
                                                    </Text>
                                                )}
                                            </View>
                                            {active && (
                                                <View style={styles.checkCircle}>
                                                    <Check size={12} color="#FFF" strokeWidth={3} />
                                                </View>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>}
                        </View>
                    );
                })}
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.skipSection}>
                    <Text style={styles.skipNote}>You can always add subjects later in Settings</Text>
                    <TouchableOpacity onPress={handleSkip} activeOpacity={0.7}>
                        <Text style={styles.skipText}>Skip for now</Text>
                    </TouchableOpacity>
                </View>

                <TouchableOpacity
                    style={[styles.button, selectedSubjects.length === 0 && styles.buttonDisabled]}
                    onPress={handleNext}
                    disabled={selectedSubjects.length === 0}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>
                        {selectedSubjects.length > 0 ? `Continue (${selectedSubjects.length} selected)` : 'Continue'}
                    </Text>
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
        searchContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.white,
            borderRadius: BorderRadius.sm,
            borderWidth: 1,
            borderColor: colors.border,
            marginHorizontal: Spacing.lg,
            marginBottom: Spacing.sm,
            paddingHorizontal: Spacing.md,
            gap: Spacing.sm,
        },
        searchInput: {
            flex: 1,
            paddingVertical: Spacing.sm + 2,
            ...Typography.body,
            color: colors.primaryText,
        },
        scroll: {
            flex: 1,
        },
        scrollContent: {
            paddingBottom: Spacing.sm,
        },

        // Section header
        sectionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: 12,
            paddingHorizontal: Spacing.lg,
        },
        sectionTitle: {
            fontSize: 16,
            fontWeight: '700',
            color: colors.primaryText,
            flex: 1,
            marginRight: Spacing.sm,
        },
        sectionRight: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.sm,
        },
        countBadge: {
            backgroundColor: colors.border,
            borderRadius: 999,
            paddingHorizontal: 8,
            paddingVertical: 2,
        },
        countBadgeText: {
            fontSize: 12,
            fontWeight: '600',
            color: colors.primaryText,
        },

        // Subject rows
        subjectScroll: {
            maxHeight: Dimensions.get('window').height * 0.33,
        },
        subjectRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 14,
            paddingHorizontal: Spacing.lg,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        subjectRowActive: {
            backgroundColor: `${colors.focusBlue}14`,
            borderLeftWidth: 3,
            borderLeftColor: colors.focusBlue,
        },
        subjectRowBorder: {},
        accentBar: {
            display: 'none',
        },
        subjectInfo: {
            flex: 1,
            marginRight: Spacing.md,
        },
        subjectName: {
            fontSize: 15,
            color: colors.primaryText,
        },
        subjectMeta: {
            fontSize: 12,
            color: colors.secondaryText,
            marginTop: 2,
        },
        checkCircle: {
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: colors.focusBlue,
            alignItems: 'center',
            justifyContent: 'center',
        },

        // Footer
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
