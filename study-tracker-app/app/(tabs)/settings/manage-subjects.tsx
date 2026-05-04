import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import * as Sentry from '@sentry/react-native';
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
    CaretDown,
    Check,
    MagnifyingGlass,
    Plus,
    Minus,
    Warning,
} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { CURRICULUMS, getBoard, getTier, getSubject } from '@/src/data/onboarding/curriculums';
import { OnboardingSubjectPayload, applySubjectChanges, backfillCurriculumMetadata } from '@/src/services/supabaseService';
import { supabase } from '@/src/lib/supabase';
import { Typography, Spacing, BorderRadius, FontFamily, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { OnboardingChip } from '@/src/components/onboarding/OnboardingChip';
import { SelectionRow } from '@/src/components/common/SelectionRow';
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

const CHEVRON_SIZE = 18;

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

function subjectKey(s: SelectedSubject): string {
    return `${s.boardId}|${s.tierId}|${s.subjectId}`;
}

function tierKey(t: SelectedTier): string {
    return `${t.boardId}|${t.tierId}`;
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function ManageSubjectsScreen() {
    const insets = useSafeAreaInsets();
    const bottomInset = useBottomObstructionInset();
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

    // ── Accordion state for boards step ────────────────────────────────────
    const [expandedBoardId, setExpandedBoardId] = useState<string | null>(null);

    // ── Tier filter tabs for subjects step ─────────────────────────────────
    const [activeTierFilter, setActiveTierFilter] = useState<string | null>(null);

    useEffect(() => {
        return () => {
            mountedRef.current = false;
        };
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
                Sentry.captureException(error, { tags: { location: 'manage-subjects.backfill' } });
                if (__DEV__) console.error('Failed to backfill metadata:', error);
            } finally {
                if (mountedRef.current) setLoading(false);
            }
        })();
    }, []);

    // Once loading finishes, remember what the user already has (for diff)
    // but DON'T pre-select any tiers or subjects — user picks tiers manually.
    // When they expand a tier, onboarded subjects in that tier will be pre-checked.
    useEffect(() => {
        if (loading) return;
        const existing = buildExistingSubjects(contextSubjects);
        setInitialSubjects(existing);
        // Start with onboarded subjects selected so unticking removes them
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

    // ── Tier names for filter tabs ────────────────────────────────────────

    const tierNames = useMemo(() => {
        const names: { id: string; name: string }[] = [];
        for (const t of selectedTiers) {
            const tier = getTier(t.boardId, t.tierId);
            if (tier) {
                names.push({ id: t.tierId, name: tier.name });
            }
        }
        return names;
    }, [selectedTiers]);

    const showTierTabs = tierNames.length > 1;

    // Reset tier filter when selected tiers change
    useEffect(() => {
        setActiveTierFilter(null);
    }, [selectedTiers]);

    // ── Sections for subjects step ──────────────────────────────────────────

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
        // Filter by tier tab first
        const tierFiltered = activeTierFilter
            ? allSections.filter(section => section.tierId === activeTierFilter)
            : allSections;
        return tierFiltered
            .map(section => ({
                ...section,
                subjects: q
                    ? section.subjects.filter((s: any) => s.name.toLowerCase().includes(q))
                    : section.subjects,
            }))
            .filter(section => section.subjects.length > 0);
    }, [allSections, searchQuery, activeTierFilter]);

    // ── Diff computation for review step ───────────────────────────────────

    const { toAdd, toRemove, unchangedCount } = useMemo(() => {
        const added: SelectedSubject[] = [];
        const removed: SelectedSubject[] = [];
        let unchanged = 0;

        for (const s of selectedSubjects) {
            if (!initialSubjectKeys.has(subjectKey(s))) {
                added.push(s);
            } else {
                unchanged++;
            }
        }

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

            const removeIds = toRemove
                .map(r => {
                    const match = contextSubjects.find(
                        cs => cs.board_id === r.boardId && cs.tier_id === r.tierId && cs.curriculum_subject_id === r.subjectId
                    );
                    return match?.id;
                })
                .filter((id): id is string => id != null);

            const remainingCount = contextSubjects.length - removeIds.length;

            await applySubjectChanges(addPayloads, removeIds, remainingCount);
            await refreshSubjects();
            router.back();
        } catch (error) {
            Sentry.captureException(error, { tags: { location: 'manage-subjects.doSave' } });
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
            case 'subjects': setStep('boards'); break;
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
            <View style={styles.headerRow}>
                <TouchableOpacity style={styles.backButton} onPress={handleBack} activeOpacity={0.7}>
                    <CaretLeft size={24} color={colors.primaryText} weight="bold" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Manage Subjects</Text>
                <View style={styles.backButton} />
            </View>

            {step === 'boards' && (
                <BoardsStep
                    colors={colors}
                    styles={styles}
                    selectedTiers={selectedTiers}
                    isTierSelected={isTierSelected}
                    toggleTier={toggleTier}
                    selectedCountForTier={selectedCountForTier}
                    expandedBoardId={expandedBoardId}
                    setExpandedBoardId={setExpandedBoardId}
                    onNext={() => setStep('subjects')}
                    bottomInset={bottomInset}
                />
            )}

            {step === 'subjects' && (
                <SubjectsStep
                    colors={colors}
                    styles={styles}
                    filteredSections={filteredSections}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    isSubjectSelected={isSubjectSelected}
                    toggleSubject={toggleSubject}
                    initialSubjectKeys={initialSubjectKeys}
                    selectedSubjects={selectedSubjects}
                    onNext={() => setStep('review')}
                    bottomInset={bottomInset}
                    showTierTabs={showTierTabs}
                    tierNames={tierNames}
                    activeTierFilter={activeTierFilter}
                    setActiveTierFilter={setActiveTierFilter}
                    hasChanges={hasChanges}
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
                    onSave={doSave}
                    bottomInset={bottomInset}
                />
            )}
        </View>
    );
}

// ── Step 1: Boards (Accordion Layout) ───────────────────────────────────────

function BoardsStep({
    colors, styles, selectedTiers, isTierSelected, toggleTier, selectedCountForTier,
    expandedBoardId, setExpandedBoardId, onNext, bottomInset,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    selectedTiers: SelectedTier[];
    isTierSelected: (boardId: string, tierId: string) => boolean;
    toggleTier: (boardId: string, tierId: string) => void;
    selectedCountForTier: (boardId: string, tierId: string) => number;
    expandedBoardId: string | null;
    setExpandedBoardId: (id: string | null) => void;
    onNext: () => void;
    bottomInset: number;
}) {
    const toggleBoard = useCallback((boardId: string) => {
        setExpandedBoardId(expandedBoardId === boardId ? null : boardId);
    }, [expandedBoardId, setExpandedBoardId]);

    return (
        <>
            <ScrollView
                style={styles.body}
                contentContainerStyle={styles.accordionContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
            >
                <Text style={styles.subtitle}>Select the exam boards and levels you're taking.</Text>
                {CURRICULUMS.map((board) => {
                    const isExpanded = expandedBoardId === board.id;

                    return (
                        <View key={board.id} style={styles.boardSection}>
                            {/* Board header — accordion style */}
                            <TouchableOpacity
                                onPress={() => toggleBoard(board.id)}
                                style={styles.boardHeader}
                                activeOpacity={0.7}
                                accessibilityRole="button"
                                accessibilityLabel={`${board.shortName ?? board.name}, ${isExpanded ? 'collapse' : 'expand'}`}
                            >
                                <View style={styles.boardHeaderContent}>
                                    <Text
                                        style={styles.boardName}
                                        numberOfLines={1}
                                    >
                                        {board.shortName ?? board.name}
                                    </Text>
                                    {isExpanded ? (
                                        <CaretDown size={CHEVRON_SIZE} color={colors.secondaryText} weight="bold" />
                                    ) : (
                                        <CaretRight size={CHEVRON_SIZE} color={colors.secondaryText} weight="bold" />
                                    )}
                                </View>
                            </TouchableOpacity>

                            {/* Tier chips (expanded) */}
                            {isExpanded && (
                                <View style={styles.tiersContainer}>
                                    {board.tiers.map(tier => {
                                        const active = isTierSelected(board.id, tier.id);
                                        const selCount = selectedCountForTier(board.id, tier.id);
                                        return (
                                            <SelectionRow
                                                key={tier.id}
                                                label={`${tier.name}${selCount > 0 ? ` (${selCount})` : ''}`}
                                                compact
                                                selected={active}
                                                onPress={() => toggleTier(board.id, tier.id)}
                                                testID={`manage-subjects.tier.${board.id}.${tier.id}`}
                                            />
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    );
                })}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: bottomInset + Spacing.md }]}>
                <TouchableOpacity
                    style={[styles.button, selectedTiers.length === 0 && styles.buttonDisabled]}
                    onPress={onNext}
                    disabled={selectedTiers.length === 0}
                    activeOpacity={0.7}
                >
                    <Text style={styles.buttonText}>Continue</Text>
                    <CaretRight size={20} color={colors.accentText} weight="bold" />
                </TouchableOpacity>
            </View>
        </>
    );
}

// ── Step 2: Subjects (Wrap Chips with Search) ────────────────────────────────

function SubjectsStep({
    colors, styles, filteredSections, searchQuery, setSearchQuery,
    isSubjectSelected, toggleSubject,
    initialSubjectKeys, selectedSubjects, onNext, bottomInset,
    showTierTabs, tierNames, activeTierFilter, setActiveTierFilter, hasChanges,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    filteredSections: { boardName: string; tierName: string; boardId: string; tierId: string; subjects: any[] }[];
    searchQuery: string;
    setSearchQuery: (q: string) => void;
    isSubjectSelected: (boardId: string, tierId: string, subjectId: string) => boolean;
    toggleSubject: (boardId: string, tierId: string, subjectId: string) => void;
    initialSubjectKeys: Set<string>;
    selectedSubjects: SelectedSubject[];
    onNext: () => void;
    bottomInset: number;
    showTierTabs: boolean;
    tierNames: { id: string; name: string }[];
    activeTierFilter: string | null;
    setActiveTierFilter: (id: string | null) => void;
    hasChanges: boolean;
}) {
    const totalSelected = selectedSubjects.length;

    return (
        <>
            {/* Search bar */}
            <View style={styles.searchBar}>
                <MagnifyingGlass size={16} color={colors.secondaryText} />
                <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search subjects..."
                    placeholderTextColor={colors.secondaryText}
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="search"
                />
            </View>

            {/* Tier filter tabs */}
            {showTierTabs && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    overScrollMode="never"
                    style={styles.tabsScroll}
                    contentContainerStyle={styles.tabsContent}
                    bounces={false}
                >
                    <TouchableOpacity
                        style={[styles.tab, activeTierFilter === null && styles.tabActive]}
                        onPress={() => setActiveTierFilter(null)}
                        activeOpacity={0.7}
                        testID="manage-subjects.tab.all"
                    >
                        <Text style={[styles.tabText, activeTierFilter === null && styles.tabTextActive]}>All</Text>
                    </TouchableOpacity>
                    {tierNames.map((t) => (
                        <TouchableOpacity
                            key={t.id}
                            style={[styles.tab, activeTierFilter === t.id && styles.tabActive]}
                            onPress={() => setActiveTierFilter(t.id)}
                            activeOpacity={0.7}
                            testID={`manage-subjects.tab.${t.id}`}
                        >
                            <Text style={[styles.tabText, activeTierFilter === t.id && styles.tabTextActive]}>{t.name}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}

            {/* Counter row */}
            <View style={styles.counterRow}>
                <Text style={styles.counterText}>
                    {totalSelected > 0
                        ? `${totalSelected} subject${totalSelected === 1 ? '' : 's'} selected`
                        : 'Tap to select'}
                </Text>
            </View>

            <ScrollView
                style={styles.subjectsScroll}
                contentContainerStyle={styles.subjectsContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
            >
                {filteredSections.length === 0 ? (
                    <Text style={styles.emptyText}>No subjects matching your search</Text>
                ) : (
                    filteredSections.map(section => (
                        <View key={`${section.boardId}-${section.tierId}`}>
                            <Text style={styles.sectionLabel}>{section.tierName}</Text>
                            <View style={styles.rowsContainer}>
                                {section.subjects.map((subject: any) => {
                                    const active = isSubjectSelected(section.boardId, section.tierId, subject.id);
                                    const { displayName, code } = parseSubjectName(subject.name);
                                    return (
                                        <SelectionRow
                                            key={subject.id}
                                            label={displayName}
                                            secondaryLabel={code ?? undefined}
                                            selected={active}
                                            onPress={() => toggleSubject(section.boardId, section.tierId, subject.id)}
                                            testID={`manage-subjects.row.${subject.id}`}
                                        />
                                    );
                                })}
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: bottomInset + Spacing.md }]}>
                <TouchableOpacity
                    style={[styles.button, !hasChanges && { opacity: 0.4 }]}
                    onPress={onNext}
                    activeOpacity={0.7}
                    disabled={!hasChanges}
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
    colors, styles, toAdd, toRemove, unchangedCount, hasChanges, saving, onSave, bottomInset,
}: {
    colors: ThemeColors;
    styles: ReturnType<typeof createStyles>;
    toAdd: SelectedSubject[];
    toRemove: SelectedSubject[];
    unchangedCount: number;
    hasChanges: boolean;
    saving: boolean;
    onSave: () => void;
    bottomInset: number;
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

            <View style={[styles.footer, { paddingBottom: bottomInset + Spacing.md }]}>
                <TouchableOpacity
                    style={[styles.button, !hasChanges && styles.buttonDisabled]}
                    onPress={onSave}
                    disabled={!hasChanges || saving}
                    activeOpacity={0.7}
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
        headerRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: Spacing.md,
            paddingVertical: Spacing.sm,
        },
        backButton: {
            width: ms(44),
            height: ms(44),
            alignItems: 'center',
            justifyContent: 'center',
        },
        headerTitle: {
            ...Typography.h3,
            color: colors.primaryText,
            textAlign: 'center',
            flex: 1,
        },
        subtitle: {
            ...Typography.body,
            color: colors.secondaryText,
            lineHeight: ms(22, 0.3),
            marginBottom: Spacing.md,
        },

        // ── Step 1: Boards (Accordion) ──────────────────────────────────────
        body: {
            flex: 1,
            paddingHorizontal: Spacing.lg,
        },
        accordionContent: {
            flexGrow: 1,
            gap: Spacing.smd,
        },
        boardSection: {
            gap: Spacing.sm,
        },
        boardHeader: {
            backgroundColor: 'transparent',
            borderRadius: BorderRadius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: Spacing.mld,
            paddingVertical: Spacing.md,
        },
        boardHeaderContent: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        boardName: {
            ...Typography.bodyLead,
            color: colors.primaryText,
            flex: 1,
            marginRight: Spacing.sm,
        },
        tiersContainer: {
            paddingHorizontal: Spacing.md,
            gap: Spacing.sm,
        },

        // ── Step 2: Subjects (Wrap Chips) ───────────────────────────────────
        searchBar: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card2,
            borderRadius: BorderRadius.lg,
            paddingVertical: Spacing.smd,
            paddingHorizontal: Spacing.md,
            gap: Spacing.sm,
            marginHorizontal: Spacing.lg,
            marginBottom: Spacing.md,
        },
        searchInput: {
            flex: 1,
            ...Typography.body,
            color: colors.primaryText,
            padding: 0,
        },
        counterRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginHorizontal: Spacing.lg,
            marginBottom: Spacing.md,
        },
        counterText: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        // Tier filter tabs
        tabsScroll: {
            marginHorizontal: Spacing.lg,
            marginBottom: Spacing.md,
            flexGrow: 0,
        },
        tabsContent: {
            gap: Spacing.sm,
        },
        tab: {
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.md,
            borderRadius: BorderRadius.full,
            borderWidth: 1,
            borderColor: colors.border,
        },
        tabActive: {
            backgroundColor: colors.accent,
            borderColor: colors.accent,
        },
        tabText: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        tabTextActive: {
            color: colors.accentText,
            fontFamily: FontFamily.semiBold,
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
            color: colors.secondaryText,
            paddingTop: Spacing.smd,
            paddingBottom: Spacing.sm,
        },
        rowsContainer: {
            gap: Spacing.sm,
        },
        emptyText: {
            ...Typography.bodySmall,
            textAlign: 'center',
            paddingVertical: 40,
            color: colors.secondaryText,
        },

        // ── Step 3: Review ──────────────────────────────────────────────────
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
        rowBorder: {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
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

        // ── Shared ──────────────────────────────────────────────────────────
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.md,
            backgroundColor: colors.offWhite,
        },
        button: {
            backgroundColor: colors.accent,
            borderRadius: BorderRadius.full,
            paddingVertical: Spacing.md,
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
