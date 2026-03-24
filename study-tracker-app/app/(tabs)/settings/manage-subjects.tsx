import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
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
import {
    CaretLeft,
    CaretRight,
    Check,
    MagnifyingGlass,
    Plus,
    Minus,
    Warning,
} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { CURRICULUMS, getBoard, getTier, getSubject } from '@/src/data/onboarding/curriculums';
import { OnboardingSubjectPayload, applySubjectChanges, backfillCurriculumMetadata } from '@/src/services/supabaseService';
import { supabase } from '@/src/lib/supabase';
import { Typography, Spacing, BorderRadius, FontFamily, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';
import { ManageSubjectsSkeleton } from '@/src/components/common/Skeleton';

// ── Types ──────────────────────────────────────────────────────────────────

interface SelectedTier {
    boardId: string;
    tierId: string;
}

interface SelectedSubject {
    boardId: string;
    tierId: string;
    subjectId: string;
}

type Step = 'boards' | 'subjects' | 'review';

// WARNING_COLOR removed — use colors.orange from theme directly

const MIN_GOAL_HOURS = 1;
const MAX_GOAL_HOURS = 40;

const STEP_LABELS = ['Boards', 'Subjects', 'Review'];

function stepToNumber(step: Step): number {
    switch (step) {
        case 'boards': return 1;
        case 'subjects': return 2;
        case 'review': return 3;
    }
}

// ── Helpers ────────────────────────────────────────────────────────────────

function parseSubjectName(name: string) {
    const m = name.match(/\((\d+)\)\s*$/);
    return {
        displayName: m ? name.replace(/\s*\(\d+\)\s*$/, '') : name,
        code: m ? m[1] : null,
    };
}

/** Build the set of curriculum keys from the user's current DB subjects. */
function buildExistingSubjects(subjects: { board_id?: string | null; tier_id?: string | null; curriculum_subject_id?: string | null }[]): SelectedSubject[] {
    const result: SelectedSubject[] = [];
    for (const s of subjects) {
        if (s.board_id && s.tier_id && s.curriculum_subject_id) {
            result.push({ boardId: s.board_id, tierId: s.tier_id, subjectId: s.curriculum_subject_id });
        }
    }
    return result;
}

/** Derive which tiers are in use from a list of selected subjects. */
function deriveTiersFromSubjects(subjects: SelectedSubject[]): SelectedTier[] {
    const seen = new Set<string>();
    const tiers: SelectedTier[] = [];
    for (const s of subjects) {
        const key = `${s.boardId}|${s.tierId}`;
        if (!seen.has(key)) {
            seen.add(key);
            tiers.push({ boardId: s.boardId, tierId: s.tierId });
        }
    }
    return tiers;
}

function subjectKey(s: SelectedSubject): string {
    return `${s.boardId}|${s.tierId}|${s.subjectId}`;
}

function tierKey(t: SelectedTier): string {
    return `${t.boardId}|${t.tierId}`;
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function ManageSubjectsScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { colors } = useTheme();
    const { subjects: contextSubjects, refreshSubjects } = useSubjects();
    const { alert } = useAlert();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const mountedRef = useRef(true);

    // ── Loading state ──────────────────────────────────────────────────────
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [step, setStep] = useState<Step>('boards');

    // ── Selection state (initialized from DB after backfill) ───────────────
    const [initialSubjects, setInitialSubjects] = useState<SelectedSubject[]>([]);
    const [selectedTiers, setSelectedTiers] = useState<SelectedTier[]>([]);
    const [selectedSubjects, setSelectedSubjects] = useState<SelectedSubject[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTier, setActiveTier] = useState('all');

    // ── Weekly goal state ────────────────────────────────────────────────
    const [goalHours, setGoalHours] = useState<number | null>(null);
    const goalSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            mountedRef.current = false;
            if (goalSaveTimer.current) clearTimeout(goalSaveTimer.current);
        };
    }, []);

    // Load current weekly goal from profile
    useEffect(() => {
        (async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;
                const { data } = await supabase
                    .from('profiles')
                    .select('weekly_goal_hours')
                    .eq('id', user.id)
                    .single();
                if (data?.weekly_goal_hours != null && mountedRef.current) {
                    setGoalHours(data.weekly_goal_hours);
                }
            } catch (error) {
                if (__DEV__) console.error('Failed to load weekly goal:', error);
            }
        })();
    }, []);

    const handleGoalChange = useCallback((newHours: number) => {
        setGoalHours(newHours);
        if (goalSaveTimer.current) clearTimeout(goalSaveTimer.current);
        goalSaveTimer.current = setTimeout(async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;
                await supabase
                    .from('profiles')
                    .update({ weekly_goal_hours: newHours })
                    .eq('id', user.id);
            } catch (error) {
                if (__DEV__) console.error('Failed to save weekly goal:', error);
            }
        }, 500);
    }, []);

    // Backfill metadata, then seed selection state from DB subjects
    useEffect(() => {
        (async () => {
            try {
                await Promise.all([
                    backfillCurriculumMetadata(contextSubjects),
                    refreshSubjects(),
                ]);
            } catch (error) {
                if (__DEV__) console.error('Failed to backfill metadata:', error);
            } finally {
                if (mountedRef.current) setLoading(false);
            }
        })();
    }, []);

    // Once loading finishes, seed initial + current selections from context
    useEffect(() => {
        if (loading) return;
        const existing = buildExistingSubjects(contextSubjects);
        const tiers = deriveTiersFromSubjects(existing);
        setInitialSubjects(existing);
        setSelectedSubjects(existing);
        // Don't auto-select tiers — user expands boards manually
        setSelectedTiers([]);
    }, [loading, contextSubjects]);

    // ── Tier helpers ───────────────────────────────────────────────────────

    const isTierSelected = useCallback((boardId: string, tierId: string) =>
        selectedTiers.some(t => t.boardId === boardId && t.tierId === tierId),
    [selectedTiers]);

    const toggleTier = useCallback((boardId: string, tierId: string) => {
        setSelectedTiers(prev => {
            const exists = prev.some(t => t.boardId === boardId && t.tierId === tierId);
            if (exists) {
                // Remove tier — subjects stay in selectedSubjects so re-selecting restores them
                return prev.filter(t => !(t.boardId === boardId && t.tierId === tierId));
            }
            return [...prev, { boardId, tierId }];
        });
    }, []);

    /** Count how many subjects are currently selected for a given tier. */
    const selectedCountForTier = useCallback((boardId: string, tierId: string) =>
        selectedSubjects.filter(s => s.boardId === boardId && s.tierId === tierId).length,
    [selectedSubjects]);

    // ── Subject helpers ────────────────────────────────────────────────────

    const selectedSubjectKeys = useMemo(
        () => new Set(selectedSubjects.map(subjectKey)),
        [selectedSubjects],
    );
    const initialSubjectKeys = useMemo(
        () => new Set(initialSubjects.map(subjectKey)),
        [initialSubjects],
    );

    const isSubjectSelected = useCallback((boardId: string, tierId: string, subjectId: string) =>
        selectedSubjectKeys.has(`${boardId}|${tierId}|${subjectId}`),
    [selectedSubjectKeys]);

    const toggleSubject = useCallback((boardId: string, tierId: string, subjectId: string) => {
        setSelectedSubjects(prev => {
            const key = `${boardId}|${tierId}|${subjectId}`;
            const exists = prev.some(s => subjectKey(s) === key);
            if (exists) return prev.filter(s => subjectKey(s) !== key);
            return [...prev, { boardId, tierId, subjectId }];
        });
    }, []);

    // ── Sections for step 2 ────────────────────────────────────────────────

    const allSections = useMemo(() => {
        const sections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[] = [];
        for (const t of selectedTiers) {
            const board = getBoard(t.boardId);
            const tier = getTier(t.boardId, t.tierId);
            if (board && tier) {
                sections.push({
                    boardName: board.shortName || board.name,
                    tierName: tier.name,
                    boardId: board.id,
                    tierId: tier.id,
                    subjects: tier.subjects,
                });
            }
        }
        return sections;
    }, [selectedTiers]);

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

    // ── Diff computation for review step ───────────────────────────────────

    const selectedTierKeys = useMemo(
        () => new Set(selectedTiers.map(tierKey)),
        [selectedTiers],
    );

    const { toAdd, toRemove, unchangedCount } = useMemo(() => {
        const added: SelectedSubject[] = [];
        const removed: SelectedSubject[] = [];
        let unchanged = 0;

        // Count ALL selected subjects regardless of tier selection state
        for (const s of selectedSubjects) {
            if (!initialSubjectKeys.has(subjectKey(s))) {
                added.push(s);
            } else {
                unchanged++;
            }
        }

        // Removed = initial subjects that the user explicitly unchecked
        for (const s of initialSubjects) {
            if (!selectedSubjectKeys.has(subjectKey(s))) {
                removed.push(s);
            }
        }

        return { toAdd: added, toRemove: removed, unchangedCount: unchanged };
    }, [selectedSubjects, initialSubjects, selectedSubjectKeys, initialSubjectKeys]);

    const hasChanges = toAdd.length > 0 || toRemove.length > 0;

    // ── Save ───────────────────────────────────────────────────────────────

    const doSave = async () => {
        setSaving(true);
        try {
            const addPayloads: OnboardingSubjectPayload[] = toAdd.map(s => {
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

            // Find DB ids for subjects being removed
            const removeIds = toRemove
                .map(r => {
                    const match = contextSubjects.find(
                        cs => cs.board_id === r.boardId && cs.tier_id === r.tierId && cs.curriculum_subject_id === r.subjectId
                    );
                    return match?.id;
                })
                .filter((id): id is string => id != null);

            // Compute next sort order from subjects that will remain
            const remainingCount = contextSubjects.length - removeIds.length;

            await applySubjectChanges(addPayloads, removeIds, remainingCount);
            await refreshSubjects();
            router.back();
        } catch (error) {
            alert('Error', 'Failed to save changes. Please try again.');
            if (__DEV__) console.error('Failed to save subject changes:', error);
        } finally {
            if (mountedRef.current) setSaving(false);
        }
    };

    // ── Navigation ─────────────────────────────────────────────────────────

    const handleBack = () => {
        switch (step) {
            case 'boards': router.back(); break;
            case 'subjects': router.back(); break;
            case 'review': setStep('subjects'); break;
        }
    };

    // ── Loading screen ─────────────────────────────────────────────────────

    if (loading) {
        return (
            <View style={[styles.container, { paddingTop: insets.top }]}>
                <ManageSubjectsSkeleton />
            </View>
        );
    }

    // ── Render ─────────────────────────────────────────────────────────────

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}>
                <TouchableOpacity style={{ width: ms(44), height: ms(44), alignItems: 'center', justifyContent: 'center' }} onPress={() => router.back()} activeOpacity={0.7}>
                    <CaretLeft size={24} color={colors.primaryText} weight="bold" />
                </TouchableOpacity>
                <Text style={{ ...Typography.h3, color: colors.primaryText, textAlign: 'center', flex: 1 }}>Manage Subjects</Text>
                <View style={{ width: ms(44) }} />
            </View>

            <StepProgressBar currentStep={stepToNumber(step)} steps={STEP_LABELS} />

            {step === 'boards' && (
                <BoardsStep
                    colors={colors}
                    styles={styles}
                    selectedTiers={selectedTiers}
                    isTierSelected={isTierSelected}
                    toggleTier={toggleTier}
                    selectedCountForTier={selectedCountForTier}
                    onBack={handleBack}
                    onNext={() => setStep('subjects')}
                    insets={insets}
                />
            )}

            {step === 'subjects' && (
                <SubjectsStep
                    colors={colors}
                    styles={styles}
                    allSections={allSections}
                    filteredSections={filteredSections}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    activeTier={activeTier}
                    setActiveTier={setActiveTier}
                    isSubjectSelected={isSubjectSelected}
                    toggleSubject={toggleSubject}
                    initialSubjectKeys={initialSubjectKeys}
                    selectedSubjects={selectedSubjects}
                    onBack={handleBack}
                    onNext={() => setStep('review')}
                    insets={insets}
                />
            )}

            {step === 'review' && (
                <ReviewStep
                    colors={colors}
                    styles={styles}
                    toAdd={toAdd}
                    toRemove={toRemove}
                    unchangedCount={unchangedCount}
                    hasChanges={hasChanges}
                    saving={saving}
                    onBack={handleBack}
                    onSave={doSave}
                    insets={insets}
                />
            )}
        </View>
    );
}

// ── Step 1: Boards ─────────────────────────────────────────────────────────

function BoardsStep({
    colors, styles, selectedTiers, isTierSelected, toggleTier, selectedCountForTier, onBack, onNext, insets,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    selectedTiers: SelectedTier[];
    isTierSelected: (boardId: string, tierId: string) => boolean;
    toggleTier: (boardId: string, tierId: string) => void;
    selectedCountForTier: (boardId: string, tierId: string) => number;
    onBack: () => void;
    onNext: () => void;
    insets: { bottom: number };
}) {
    return (
        <>
            <ScrollView style={styles.body} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                <Text style={styles.subtitle}>Select the exam boards and levels you're taking.</Text>
                {CURRICULUMS.map(board => (
                    <View key={board.id} style={styles.boardCard}>
                        <Text style={styles.boardName}>{board.name}</Text>
                        <View style={styles.tierGrid}>
                            {board.tiers.map(tier => {
                                const active = isTierSelected(board.id, tier.id);
                                const selCount = selectedCountForTier(board.id, tier.id);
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
                                        {selCount > 0 && (
                                            <View style={styles.existingBadge}>
                                                <Text style={styles.existingBadgeText}>
                                                    {selCount} selected
                                                </Text>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ))}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: insets.bottom + 80 }]}>
                <TouchableOpacity
                    style={[styles.button, selectedTiers.length === 0 && styles.buttonDisabled]}
                    onPress={onNext}
                    disabled={selectedTiers.length === 0}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>Continue</Text>
                    <CaretRight size={20} color={colors.accentText} weight="bold" />
                </TouchableOpacity>
            </View>
        </>
    );
}

// ── Step 2: Subjects ───────────────────────────────────────────────────────

function SubjectsStep({
    colors, styles, allSections, filteredSections, searchQuery, setSearchQuery,
    activeTier, setActiveTier, isSubjectSelected, toggleSubject,
    initialSubjectKeys, selectedSubjects, onBack, onNext, insets,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    allSections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[];
    filteredSections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[];
    searchQuery: string;
    setSearchQuery: (q: string) => void;
    activeTier: string;
    setActiveTier: (t: string) => void;
    isSubjectSelected: (boardId: string, tierId: string, subjectId: string) => boolean;
    toggleSubject: (boardId: string, tierId: string, subjectId: string) => void;
    initialSubjectKeys: Set<string>;
    selectedSubjects: SelectedSubject[];
    onBack: () => void;
    onNext: () => void;
    insets: { bottom: number };
}) {
    const showTierTabs = allSections.length > 1;

    return (
        <>
            <Text style={[styles.subtitle, { marginHorizontal: Spacing.lg, marginTop: Spacing.sm }]}>Tick subjects to add, untick to remove.</Text>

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
                />
            </View>

            {showTierTabs && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.tierTabsScroll}
                    contentContainerStyle={styles.tierTabsContent}
                    bounces={false}
                    overScrollMode="never"
                >
                    <TouchableOpacity
                        style={[styles.tierTab, activeTier === 'all' && styles.tierTabActive]}
                        onPress={() => setActiveTier('all')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tierTabText, activeTier === 'all' && styles.tierTabTextActive]}>All</Text>
                    </TouchableOpacity>
                    {allSections.map(section => (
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

            <ScrollView
                style={styles.subjectsScroll}
                contentContainerStyle={styles.subjectsContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
            >
                {filteredSections.length === 0 ? (
                    <Text style={styles.emptyText}>No subjects matching your search</Text>
                ) : (
                    filteredSections.map(section => (
                        <View key={`${section.boardId}-${section.tierId}`}>
                            {activeTier === 'all' && (
                                <Text style={styles.sectionLabel}>{section.tierName}</Text>
                            )}
                            <View style={styles.listCard}>
                                {section.subjects.map((subject: any, i: number) => {
                                    const active = isSubjectSelected(section.boardId, section.tierId, subject.id);
                                    const wasExisting = initialSubjectKeys.has(`${section.boardId}|${section.tierId}|${subject.id}`);
                                    const isBeingRemoved = wasExisting && !active;
                                    const { displayName, code } = parseSubjectName(subject.name);
                                    const isLast = i === section.subjects.length - 1;

                                    return (
                                        <TouchableOpacity
                                            key={subject.id}
                                            style={[
                                                styles.row,
                                                active && styles.rowActive,
                                                isBeingRemoved && styles.rowRemoving,
                                                !isLast && styles.rowBorder,
                                            ]}
                                            onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                            activeOpacity={0.6}
                                        >
                                            <View style={[
                                                styles.checkbox,
                                                active && styles.checkboxSelected,
                                                isBeingRemoved && styles.checkboxRemoving,
                                            ]}>
                                                {active && <Check size={14} color={colors.accentText} weight="bold" />}
                                            </View>
                                            <Text
                                                style={[
                                                    styles.rowName,
                                                    active && styles.rowNameSelected,
                                                    isBeingRemoved && styles.rowNameRemoving,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {displayName}
                                            </Text>
                                            {wasExisting && active && (
                                                <View style={styles.existingTag}>
                                                    <Text style={styles.existingTagText}>existing</Text>
                                                </View>
                                            )}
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

            <View style={[styles.footer, { paddingBottom: insets.bottom + 80 }]}>
                <TouchableOpacity
                    style={styles.button}
                    onPress={onNext}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>
                        Review Changes
                    </Text>
                    <CaretRight size={20} color={colors.accentText} weight="bold" />
                </TouchableOpacity>
            </View>
        </>
    );
}

// ── Step 3: Review ─────────────────────────────────────────────────────────

function ReviewStep({
    colors, styles, toAdd, toRemove, unchangedCount, hasChanges, saving, onBack, onSave, insets,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    toAdd: SelectedSubject[];
    toRemove: SelectedSubject[];
    unchangedCount: number;
    hasChanges: boolean;
    saving: boolean;
    onBack: () => void;
    onSave: () => void;
    insets: { bottom: number };
}) {
    const getDisplayName = (s: SelectedSubject) => {
        const subject = getSubject(s.boardId, s.tierId, s.subjectId);
        if (!subject) return s.subjectId;
        const { displayName } = parseSubjectName(subject.name);
        return displayName;
    };

    const getTierLabel = (s: SelectedSubject) => {
        const board = getBoard(s.boardId);
        const tier = getTier(s.boardId, s.tierId);
        return `${board?.shortName || board?.name || s.boardId} ${tier?.name || s.tierId}`;
    };

    return (
        <>
            <ScrollView
                style={styles.body}
                contentContainerStyle={styles.reviewContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
            >
                {/* Added */}
                {toAdd.length > 0 && (
                    <View style={styles.reviewSection}>
                        <View style={styles.reviewSectionHeader}>
                            <Plus size={16} color={colors.successGreen} />
                            <Text style={[styles.reviewSectionTitle, { color: colors.successGreen }]}>
                                Adding ({toAdd.length})
                            </Text>
                        </View>
                        <View style={styles.reviewCard}>
                            {toAdd.map((s, i) => (
                                <View
                                    key={subjectKey(s)}
                                    style={[styles.reviewRow, i < toAdd.length - 1 && styles.rowBorder]}
                                >
                                    <Text style={styles.reviewRowName}>{getDisplayName(s)}</Text>
                                    <Text style={styles.reviewRowTier}>{getTierLabel(s)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Removed */}
                {toRemove.length > 0 && (
                    <View style={styles.reviewSection}>
                        <View style={styles.reviewSectionHeader}>
                            <Minus size={16} color={colors.destructiveRed} />
                            <Text style={[styles.reviewSectionTitle, { color: colors.destructiveRed }]}>
                                Removing ({toRemove.length})
                            </Text>
                        </View>
                        <View style={[styles.reviewCard, styles.reviewCardDanger]}>
                            {toRemove.map((s, i) => (
                                <View
                                    key={subjectKey(s)}
                                    style={[styles.reviewRow, i < toRemove.length - 1 && styles.rowBorder]}
                                >
                                    <Text style={[styles.reviewRowName, styles.reviewRowNameRemoved]}>{getDisplayName(s)}</Text>
                                    <Text style={styles.reviewRowTier}>{getTierLabel(s)}</Text>
                                </View>
                            ))}
                        </View>
                        <View style={styles.warningBox}>
                            <Warning size={16} color={colors.orange} />
                            <Text style={styles.warningText}>
                                Removing a subject deletes all its chapters, flashcards, past papers, and study sessions.
                            </Text>
                        </View>
                    </View>
                )}

                {/* Unchanged */}
                {unchangedCount > 0 && (
                    <View style={styles.reviewSection}>
                        <Text style={styles.unchangedText}>
                            {unchangedCount} subject{unchangedCount !== 1 ? 's' : ''} unchanged
                        </Text>
                    </View>
                )}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: insets.bottom + 80 }]}>
                <TouchableOpacity
                    style={[styles.button, !hasChanges && styles.buttonDisabled]}
                    onPress={onSave}
                    disabled={!hasChanges || saving}
                    activeOpacity={0.8}
                >
                    {saving ? (
                        <ActivityIndicator color={colors.accentText} size="small" />
                    ) : (
                        <Text style={styles.buttonText}>
                            {hasChanges ? 'Confirm Changes' : 'No Changes'}
                        </Text>
                    )}
                </TouchableOpacity>
            </View>
        </>
    );
}

// ── Styles ─────────────────────────────────────────────────────────────────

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
            ...Typography.h2,
            color: colors.primaryText,
            marginBottom: Spacing.xs,
        },
        subtitle: {
            ...Typography.body,
            color: colors.secondaryText,
            lineHeight: ms(22, 0.3),
        },
        loadingContainer: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
        },

        // ── Step 1: Boards ────────────────────────────────────────────────
        body: {
            flex: 1,
            paddingHorizontal: Spacing.lg,
        },
        boardCard: {
            backgroundColor: colors.card,
            borderRadius: ms(16),
            padding: sw(16),
            borderWidth: 1,
            borderColor: colors.border,
            marginBottom: sh(16),
        },
        boardName: {
            ...Typography.overline,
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
            color: colors.secondaryText,
        },
        tierCountTextActive: {
            color: colors.accentText,
        },
        existingBadge: {
            borderWidth: 1,
            borderColor: colors.accent + '40',
            paddingHorizontal: ms(10),
            paddingVertical: sh(3),
            borderRadius: BorderRadius.full,
        },
        existingBadgeText: {
            ...Typography.overline,
            color: colors.accent,
        },

        // ── Step 2: Subjects ──────────────────────────────────────────────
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
        subjectsScroll: {
            flex: 1,
        },
        subjectsContent: {
            paddingHorizontal: Spacing.lg,
            paddingBottom: Spacing.sm,
        },
        sectionLabel: {
            ...Typography.overline,
            color: colors.gray,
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
        rowRemoving: {
            backgroundColor: `${colors.destructiveRed}08`,
        },
        rowBorder: {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
        },
        checkbox: {
            width: ms(22, 0.3),
            height: ms(22, 0.3),
            borderRadius: ms(6),
            borderWidth: 2,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
        },
        checkboxSelected: {
            backgroundColor: colors.accent,
            borderColor: colors.accent,
        },
        checkboxRemoving: {
            borderColor: colors.destructiveRed,
            backgroundColor: 'transparent',
        },
        rowName: {
            flex: 1,
            ...Typography.bodySmall,
            color: colors.primaryText,
        },
        rowNameSelected: {
            fontFamily: FontFamily.semiBold,
        },
        rowNameRemoving: {
            color: colors.secondaryText,
            textDecorationLine: 'line-through',
        },
        rowCode: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        existingTag: {
            backgroundColor: `${colors.accent}20`,
            paddingHorizontal: 6,
            paddingVertical: 1,
            borderRadius: 4,
        },
        existingTagText: {
            ...Typography.overline,
            color: colors.accent,
        },
        emptyText: {
            ...Typography.bodySmall,
            textAlign: 'center',
            paddingVertical: 40,
            color: colors.secondaryText,
        },

        // ── Step 3: Review ────────────────────────────────────────────────
        reviewContent: {
            paddingBottom: Spacing.lg,
            gap: sh(20),
        },
        reviewSection: {
            gap: sh(8),
        },
        reviewSectionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: sw(6),
        },
        reviewSectionTitle: {
            ...Typography.bodySmall,
            fontFamily: FontFamily.semiBold,
            color: colors.primaryText,
        },
        reviewCard: {
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
        },
        reviewCardDanger: {
            borderColor: `${colors.destructiveRed}40`,
        },
        reviewRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: sh(12),
            paddingHorizontal: sw(14),
        },
        reviewRowName: {
            ...Typography.bodySmall,
            color: colors.primaryText,
            flex: 1,
        },
        reviewRowNameRemoved: {
            textDecorationLine: 'line-through',
            color: colors.destructiveRed,
        },
        reviewRowTier: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        warningBox: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: sw(8),
            backgroundColor: colors.orangeDim,
            borderRadius: BorderRadius.sm,
            padding: Spacing.md,
        },
        warningText: {
            flex: 1,
            ...Typography.caption,
            color: colors.orange,
        },
        unchangedText: {
            ...Typography.body,
            color: colors.secondaryText,
            textAlign: 'center',
            paddingVertical: Spacing.md,
        },

        // ── Weekly Goal ────────────────────────────────────────────────────
        weeklyGoalSection: {
            paddingHorizontal: Spacing.lg,
        },
        weeklyGoalHeader: {
            paddingTop: Spacing.xs,
            paddingBottom: Spacing.sm,
        },
        weeklyGoalLabel: {
            ...Typography.overline,
            color: colors.gray,
            marginBottom: Spacing.smd,
        },
        weeklyGoalCard: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: BorderRadius.md,
            flexDirection: 'row' as const,
            alignItems: 'center' as const,
            justifyContent: 'space-between' as const,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
            marginBottom: Spacing.lg,
        },
        weeklyGoalBtn: {
            width: ms(40, 0.3),
            height: ms(40, 0.3),
            borderRadius: ms(20, 0.3),
            backgroundColor: colors.card2,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
        },
        weeklyGoalBtnDisabled: {
            opacity: 0.4,
        },
        weeklyGoalValueContainer: {
            alignItems: 'center' as const,
        },
        weeklyGoalValue: {
            ...Typography.h2,
            color: colors.primaryText,
        },
        weeklyGoalUnit: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
            marginTop: 2,
        },

        // ── Shared ────────────────────────────────────────────────────────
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
            height: sh(56),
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
