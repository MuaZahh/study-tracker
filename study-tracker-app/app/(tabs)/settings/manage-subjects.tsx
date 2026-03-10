import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {ArrowLeft, CaretDown, CaretUp, Check, BookOpen, MagnifyingGlass} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { CURRICULUMS, getSubject } from '@/src/data/onboarding/curriculums';
import { OnboardingSubjectPayload, applySubjectChanges, backfillCurriculumMetadata } from '@/src/services/supabaseService';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface Selection {
    boardId: string;
    tierId: string;
    subjectId: string;
}

function buildSections() {
    const sections: { boardId: string; tierId: string; boardName: string; tierName: string; subjects: any[] }[] = [];
    for (const board of CURRICULUMS) {
        for (const tier of board.tiers) {
            sections.push({
                boardId: board.id,
                tierId: tier.id,
                boardName: board.shortName || board.name,
                tierName: tier.name,
                subjects: tier.subjects,
            });
        }
    }
    return sections;
}

function parseSubjectName(name: string) {
    const m = name.match(/\((\d+)\)\s*$/);
    return { displayName: m ? name.replace(/\s*\(\d+\)\s*$/, '') : name, code: m?.[1] ?? null };
}

export default function ManageSubjectsScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { colors } = useTheme();
    const { subjects: contextSubjects, refreshSubjects } = useSubjects();
    const { alert } = useAlert();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const allSections = useMemo(() => buildSections(), []);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [existingKeys, setExistingKeys] = useState<Set<string>>(new Set());
    const [selectedSubjects, setSelectedSubjects] = useState<Selection[]>([]);
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
    const [searchQuery, setSearchQuery] = useState('');
    const mountedRef = useRef(true);

    useEffect(() => {
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        (async () => {
            try {
                await backfillCurriculumMetadata(contextSubjects);
                if (!mountedRef.current) return;
                // After backfill, refresh to get updated metadata
                await refreshSubjects();
            } catch (error) {
                console.error('Failed to backfill metadata:', error);
            } finally {
                if (mountedRef.current) setLoading(false);
            }
        })();
    }, []);

    // Build existing keys from context subjects (updates reactively after refresh)
    useEffect(() => {
        const keys = new Set<string>();
        for (const s of contextSubjects) {
            if (s.board_id && s.tier_id && s.curriculum_subject_id) {
                keys.add(`${s.board_id}|${s.tier_id}|${s.curriculum_subject_id}`);
            }
        }
        setExistingKeys(keys);
    }, [contextSubjects]);

    const isSearching = searchQuery.trim().length > 0;

    const sections = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return allSections
            .map(section => ({
                ...section,
                subjects: section.subjects.filter((subject: any) => {
                    if (existingKeys.has(`${section.boardId}|${section.tierId}|${subject.id}`)) return false;
                    if (q && !subject.name.toLowerCase().includes(q)) return false;
                    return true;
                }),
            }))
            .filter(section => section.subjects.length > 0);
    }, [allSections, existingKeys, searchQuery]);

    const toggleSection = (sectionId: string) => {
        setExpandedSections(prev => ({ ...prev, [sectionId]: !prev[sectionId] }));
    };

    const toggleSubject = (boardId: string, tierId: string, subjectId: string) => {
        setSelectedSubjects(prev => {
            const exists = prev.find(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);
            if (exists) return prev.filter(s => !(s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId));
            return [...prev, { boardId, tierId, subjectId }];
        });
    };

    const isSelected = (boardId: string, tierId: string, subjectId: string) =>
        selectedSubjects.some(s => s.boardId === boardId && s.tierId === tierId && s.subjectId === subjectId);

    const selectedInSection = (boardId: string, tierId: string) =>
        selectedSubjects.filter(s => s.boardId === boardId && s.tierId === tierId).length;

    const doSave = async () => {
        setSaving(true);
        try {
            const addPayloads: OnboardingSubjectPayload[] = selectedSubjects.map(s => {
                const subject = getSubject(s.boardId, s.tierId, s.subjectId);
                return {
                    boardId: s.boardId,
                    tierId: s.tierId,
                    subjectId: s.subjectId,
                    subjectName: subject?.name ?? s.subjectId,
                    syllabusYear: subject?.syllabusYear,
                    chapters: subject?.chapters ?? [],
                };
            });

            await applySubjectChanges(addPayloads, [], contextSubjects.length);
            await refreshSubjects();
            router.back();
        } catch (error) {
            alert('Error', 'Failed to save changes. Please try again.');
            console.error('Failed to save subject changes:', error);
        } finally {
            if (mountedRef.current) setSaving(false);
        }
    };

    if (loading) {
        return (
            <View style={[styles.container, { paddingTop: insets.top }]}>
                <View style={styles.header}>
                    <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                        <ArrowLeft size={24} color={colors.primaryText} />
                    </TouchableOpacity>
                    <Text style={styles.title}>Add Subjects</Text>
                </View>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.accent} />
                </View>
            </View>
        );
    }

    const allAdded = sections.length === 0;

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Add Subjects</Text>
                <Text style={styles.subtitle}>
                    {allAdded
                        ? "You've added all available subjects."
                        : 'Choose new subjects to track.'}
                </Text>
            </View>

            <View style={styles.searchContainer}>
                <MagnifyingGlass size={18} color={colors.secondaryText} />
                <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="MagnifyingGlass subjects..."
                    placeholderTextColor={colors.secondaryText}
                    autoCorrect={false}
                    autoCapitalize="none"
                />
            </View>

            {allAdded ? (
                <View style={styles.emptyState}>
                    <View style={styles.emptyIconCircle}>
                        <BookOpen size={32} color={colors.secondaryText} />
                    </View>
                    <Text style={styles.emptyTitle}>All caught up</Text>
                    <Text style={styles.emptyText}>
                        Every available subject has been added.
                    </Text>
                </View>
            ) : (
                <ScrollView
                    style={styles.sectionsScroll}
                    contentContainerStyle={styles.sectionsContent}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                >
                    {sections.map(section => {
                        const sectionId = `${section.boardId}-${section.tierId}`;
                        const isExpanded = isSearching || expandedSections[sectionId] === true;
                        const count = section.subjects.length;
                        const selCount = selectedInSection(section.boardId, section.tierId);

                        return (
                            <View key={sectionId} style={styles.sectionCard}>
                                <TouchableOpacity
                                    style={styles.sectionHeader}
                                    onPress={() => toggleSection(sectionId)}
                                    activeOpacity={0.6}
                                >
                                    <View style={styles.sectionHeaderLeft}>
                                        <Text style={styles.sectionTitle}>{section.boardName} {section.tierName}</Text>
                                        <View style={styles.sectionBadges}>
                                            <View style={styles.countBadge}>
                                                <Text style={styles.countBadgeText}>{count}</Text>
                                            </View>
                                            {selCount > 0 && (
                                                <View style={[styles.countBadge, styles.selectedBadge]}>
                                                    <Text style={styles.selectedBadgeText}>{selCount} picked</Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                    {isExpanded
                                        ? <CaretUp size={18} color={colors.secondaryText} />
                                        : <CaretDown size={18} color={colors.secondaryText} />}
                                </TouchableOpacity>

                                {isExpanded && (
                                    <ScrollView
                                        style={styles.subjectList}
                                        nestedScrollEnabled
                                        showsVerticalScrollIndicator
                                        bounces={false}
                                    >
                                        {section.subjects.map((subject: any) => {
                                            const active = isSelected(section.boardId, section.tierId, subject.id);
                                            const { displayName, code } = parseSubjectName(subject.name);
                                            return (
                                                <TouchableOpacity
                                                    key={subject.id}
                                                    style={[
                                                        styles.subjectRow,
                                                        active && styles.subjectRowActive,
                                                    ]}
                                                    onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                                    activeOpacity={0.6}
                                                >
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
                                                            <Check size={12} color={colors.accentText} />
                                                        </View>
                                                    )}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                )}
                            </View>
                        );
                    })}
                </ScrollView>
            )}

            <View style={[styles.footer, { paddingBottom: insets.bottom + 80 }]}>
                <TouchableOpacity
                    style={[styles.button, selectedSubjects.length === 0 && styles.buttonDisabled]}
                    onPress={doSave}
                    disabled={selectedSubjects.length === 0 || saving}
                    activeOpacity={0.8}
                >
                    {saving ? (
                        <ActivityIndicator color={colors.accentText} size="small" />
                    ) : (
                        <Text style={styles.buttonText}>
                            {selectedSubjects.length > 0
                                ? `Add ${selectedSubjects.length} Subject${selectedSubjects.length !== 1 ? 's' : ''}`
                                : 'Add Subjects'}
                        </Text>
                    )}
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
            ...Typography.h2,
            color: colors.primaryText,
            marginBottom: Spacing.xs,
        },
        subtitle: {
            ...Typography.body,
            color: colors.secondaryText,
            lineHeight: 22,
        },
        searchContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card,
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
        loadingContainer: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
        },
        emptyState: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: Spacing.xl,
            paddingBottom: sh(100),
        },
        emptyIconCircle: {
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: `${colors.border}40`,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: Spacing.lg,
        },
        emptyTitle: {
            ...Typography.h3,
            color: colors.primaryText,
            marginBottom: Spacing.xs,
        },
        emptyText: {
            ...Typography.body,
            color: colors.secondaryText,
            textAlign: 'center',
        },
        sectionsScroll: {
            flex: 1,
        },
        sectionsContent: {
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.xs,
            paddingBottom: Spacing.sm,
            gap: Spacing.sm,
        },
        sectionCard: {
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
        },
        sectionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
        },
        sectionHeaderLeft: {
            flex: 1,
            marginRight: Spacing.sm,
        },
        sectionTitle: {
            ...Typography.bodyBold,
            color: colors.primaryText,
            marginBottom: 4,
        },
        sectionBadges: {
            flexDirection: 'row',
            gap: 6,
        },
        countBadge: {
            backgroundColor: colors.border,
            borderRadius: 999,
            paddingHorizontal: 8,
            paddingVertical: 2,
        },
        countBadgeText: {
            ...Typography.caption,
            color: colors.primaryText,
        },
        selectedBadge: {
            backgroundColor: `${colors.accent}20`,
        },
        selectedBadgeText: {
            ...Typography.caption,
            color: colors.accent,
        },
        subjectList: {
            maxHeight: 300,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        subjectRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 14,
            paddingHorizontal: Spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        subjectRowActive: {
            backgroundColor: `${colors.accent}14`,
            borderLeftWidth: 3,
            borderLeftColor: colors.accent,
        },
        subjectInfo: {
            flex: 1,
            marginRight: Spacing.md,
        },
        subjectName: {
            ...Typography.body,
            color: colors.primaryText,
        },
        subjectMeta: {
            ...Typography.caption,
            color: colors.secondaryText,
            marginTop: 2,
        },
        checkCircle: {
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
        },
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.sm,
            paddingBottom: Spacing.lg,
            backgroundColor: colors.offWhite,
        },
        button: {
            backgroundColor: colors.accent,
            borderRadius: BorderRadius.md,
            height: 56,
            alignItems: 'center',
            justifyContent: 'center',
        },
        buttonDisabled: {
            opacity: 0.35,
        },
        buttonText: {
            ...Typography.button,
            color: colors.accentText,
        },
    });
