// src/components/study/StudyTab.tsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cards, Brain, Lightning, CaretRight, Trophy, Clock } from 'phosphor-react-native';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { Flashcard, Chapter } from '@/src/types/database';
import { getLearnEligibleCards } from '@/src/lib/learnEngine';
import { getPersonalBest } from '@/src/lib/matchEngine';

// ── Types ────────────────────────────────────────────────────────────────────

interface StudyTabProps {
  subjectId: string;
  flashcards: Flashcard[];
  chapters: Chapter[];
  chapterFlashcardCounts: Map<string, number>;
  onScroll?: (e: any) => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const MAX_VISIBLE_CHAPTERS = 3;

function countByConfidence(flashcards: Flashcard[], confidence: 0 | 1 | 2): number {
  return flashcards.filter((f) => f.confidence === confidence).length;
}

function chapterCardColor(
  chapterId: string,
  flashcards: Flashcard[],
  count: number,
  colors: ThemeColors,
): string {
  if (count === 0) return colors.secondaryText;
  const chapterCards = flashcards.filter((f) => f.chapter_id === chapterId);
  if (chapterCards.length === 0) return colors.secondaryText;
  const allMastered = chapterCards.every((f) => f.confidence === 2);
  if (allMastered) return colors.green;
  const anyStudied = chapterCards.some((f) => f.confidence > 0);
  if (anyStudied) return colors.orange;
  return colors.secondaryText;
}

// ── Component ────────────────────────────────────────────────────────────────

export function StudyTab({
  subjectId,
  flashcards,
  chapters,
  chapterFlashcardCounts,
  onScroll,
}: StudyTabProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const emptyPaddingBottom = Math.max(sh(100), insets.bottom + sh(80));

  // ── Derived counts ──────────────────────────────────────────────────────

  const notStudiedCount = useMemo(() => countByConfidence(flashcards, 0), [flashcards]);
  const stillLearningCount = useMemo(() => countByConfidence(flashcards, 1), [flashcards]);
  const masteredCount = useMemo(() => countByConfidence(flashcards, 2), [flashcards]);

  const totalCards = flashcards.length;
  const learnEligibleCount = useMemo(() => getLearnEligibleCards(flashcards).length, [flashcards]);
  const learnEnabled = learnEligibleCount > 0;

  // ── Match personal best ───────────────────────────────────────────────
  const [matchPB, setMatchPB] = useState<number | null>(null);
  useEffect(() => {
    getPersonalBest(subjectId).then(setMatchPB).catch(() => {});
  }, [subjectId]);

  // ── Navigation ──────────────────────────────────────────────────────────

  const [showAllChapters, setShowAllChapters] = useState(false);

  const segmentKey = (segments as string[]).join('/');
  const tabGroup = useMemo(
    () => (segmentKey.includes('(subjects)') ? '(subjects)' : '(home)'),
    [segmentKey],
  );

  const navigateToFlashcards = useCallback((chapterId?: string) => {
    const params: Record<string, string> = { subjectId };
    if (chapterId) params.chapterId = chapterId;
    router.navigate({
      pathname: `/(tabs)/${tabGroup}/study-flashcards`,
      params,
    } as any);
  }, [router, subjectId, tabGroup]);

  const navigateToLearn = useCallback(() => {
    router.navigate({
      pathname: `/(tabs)/${tabGroup}/study-learn`,
      params: { subjectId },
    } as any);
  }, [router, subjectId, tabGroup]);

  const matchEnabled = totalCards >= 3;

  const navigateToMatch = useCallback(() => {
    router.navigate({
      pathname: `/(tabs)/${tabGroup}/study-match`,
      params: { subjectId },
    } as any);
  }, [router, subjectId, tabGroup]);

  // ── Chapters with flashcards (must be before any early return — Rules of Hooks) ──

  const chaptersWithCards = useMemo(
    () => chapters.filter((ch) => (chapterFlashcardCounts.get(ch.id) ?? 0) > 0),
    [chapters, chapterFlashcardCounts],
  );

  const chapterColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of chaptersWithCards) {
      const count = chapterFlashcardCounts.get(ch.id) ?? 0;
      map.set(ch.id, chapterCardColor(ch.id, flashcards, count, colors));
    }
    return map;
  }, [chaptersWithCards, flashcards, chapterFlashcardCounts, colors]);

  // ── Empty state ─────────────────────────────────────────────────────────

  if (totalCards === 0) {
    return (
      <View style={[styles.emptyContainer, { paddingBottom: emptyPaddingBottom }]}>
        <View style={styles.emptyIconCircle}>
          <Cards size={ms(32)} color={colors.accent} weight="duotone" />
        </View>
        <Text style={styles.emptyTitle}>No flashcards yet</Text>
        <Text style={styles.emptySubtitle}>
          Add flashcards from the Chapters tab to start studying
        </Text>
      </View>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: ms(72, 0.3) + Math.max(insets.bottom, Spacing.smd) + Spacing.md },
      ]}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
    >
      {/* ── Section A: Progress Buckets ── */}
      <Text style={[styles.sectionLabel, { color: colors.secondaryText }]}>Progress</Text>
      <View style={styles.bucketsRow}>
        {/* Not Studied */}
        <View style={[styles.bucket, { backgroundColor: colors.card2 }]}>
          <Text style={[styles.bucketNumber, { color: colors.secondaryText }]}>
            {notStudiedCount}
          </Text>
          <Text style={[styles.bucketLabel, { color: colors.secondaryText }]}>Not Studied</Text>
        </View>

        {/* Still Learning */}
        <View style={[styles.bucket, { backgroundColor: colors.orangeDim }]}>
          <Text style={[styles.bucketNumber, { color: colors.orange }]}>
            {stillLearningCount}
          </Text>
          <Text style={[styles.bucketLabel, { color: colors.orange }]}>Still Learning</Text>
        </View>

        {/* Mastered */}
        <View style={[styles.bucket, { backgroundColor: colors.greenDim }]}>
          <Text style={[styles.bucketNumber, { color: colors.green }]}>
            {masteredCount}
          </Text>
          <Text style={[styles.bucketLabel, { color: colors.green }]}>Mastered</Text>
        </View>
      </View>

      {/* ── Section B: Study Modes ── */}
      <Text style={[styles.sectionLabel, { color: colors.secondaryText, marginTop: Spacing.md }]}>
        Study Modes
      </Text>
      <View style={styles.modesCard}>
        {/* Flashcards row */}
        <TouchableOpacity
          style={styles.modeRow}
          onPress={() => navigateToFlashcards()}
          activeOpacity={0.7}
        >
          <View style={[styles.modeIconWrap, { backgroundColor: colors.accentDim }]}>
            <Cards size={ms(20)} color={colors.accent} weight="fill" />
          </View>
          <View style={styles.modeTextWrap}>
            <Text style={[styles.modeTitle, { color: colors.primaryText }]}>Flashcards</Text>
            <Text style={[styles.modeSubtitle, { color: colors.secondaryText }]}>
              Swipe to sort — know or still learning
            </Text>
          </View>
          <CaretRight size={ms(16)} color={colors.secondaryText} weight="bold" />
        </TouchableOpacity>

        <View style={[styles.modeDivider, { backgroundColor: colors.border }]} />

        {/* Learn row */}
        <TouchableOpacity
          style={[styles.modeRow, !learnEnabled && styles.modeDisabled]}
          onPress={learnEnabled ? navigateToLearn : undefined}
          activeOpacity={learnEnabled ? 0.7 : 1}
        >
          <View style={[styles.modeIconWrap, { backgroundColor: colors.accentDim }]}>
            <Brain size={ms(20)} color={colors.accent} weight="fill" />
          </View>
          <View style={styles.modeTextWrap}>
            <Text style={[styles.modeTitle, { color: colors.primaryText }]}>Learn</Text>
            <Text style={[styles.modeSubtitle, { color: colors.secondaryText }]}>
              {learnEnabled
                ? `Multiple-choice quiz \u00B7 ${learnEligibleCount} ${learnEligibleCount === 1 ? 'card' : 'cards'}`
                : 'Generate flashcards with AI to unlock'}
            </Text>
          </View>
          <CaretRight size={ms(16)} color={colors.secondaryText} weight="bold" />
        </TouchableOpacity>

        <View style={[styles.modeDivider, { backgroundColor: colors.border }]} />

        {/* Match row */}
        <TouchableOpacity
          style={[styles.modeRow, !matchEnabled && styles.modeDisabled]}
          onPress={matchEnabled ? navigateToMatch : undefined}
          activeOpacity={matchEnabled ? 0.7 : 1}
        >
          <View style={[styles.modeIconWrap, { backgroundColor: colors.accentDim }]}>
            <Lightning size={ms(20)} color={colors.accent} weight="fill" />
          </View>
          <View style={styles.modeTextWrap}>
            <Text style={[styles.modeTitle, { color: colors.primaryText }]}>Match</Text>
            <Text style={[styles.modeSubtitle, { color: colors.secondaryText }]}>
              {matchEnabled
                ? `${Math.min(totalCards, 6)} pairs \u00B7 beat your best time`
                : 'Need 3+ cards'}
            </Text>
          </View>
          {matchEnabled && matchPB !== null && (
            <View style={styles.pbBadge}>
              <Trophy size={ms(12)} color={colors.orange} weight="fill" />
              <Text style={[styles.pbBadgeText, { color: colors.orange }]}>
                {(matchPB / 1000).toFixed(1)}s
              </Text>
            </View>
          )}
          <CaretRight size={ms(16)} color={colors.secondaryText} weight="bold" />
        </TouchableOpacity>
      </View>

      {/* ── Section C: By Chapter ── */}
      {chaptersWithCards.length > 0 && (
        <>
          <View style={[styles.sectionRow, { marginTop: Spacing.md }]}>
            <Text style={[styles.sectionLabel, { color: colors.secondaryText }]}>
              By Chapter
            </Text>
            {chaptersWithCards.length > MAX_VISIBLE_CHAPTERS && (
              <TouchableOpacity onPress={() => setShowAllChapters(true)} activeOpacity={0.7}>
                <Text style={[styles.viewAllText, { color: colors.purple }]}>VIEW ALL</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={[styles.chaptersCard, { backgroundColor: colors.card }]}>
            {chaptersWithCards.slice(0, MAX_VISIBLE_CHAPTERS).map((chapter, index) => {
              const count = chapterFlashcardCounts.get(chapter.id) ?? 0;
              const countColor = chapterColorMap.get(chapter.id) ?? colors.secondaryText;
              const sliceLen = Math.min(chaptersWithCards.length, MAX_VISIBLE_CHAPTERS);
              const isLast = index === sliceLen - 1 && chaptersWithCards.length <= MAX_VISIBLE_CHAPTERS;

              return (
                <React.Fragment key={chapter.id}>
                  <TouchableOpacity
                    style={styles.chapterRow}
                    onPress={() => navigateToFlashcards(chapter.id)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[styles.chapterName, { color: colors.primaryText }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {chapter.name}
                    </Text>
                    <View style={styles.chapterRight}>
                      <Text style={[styles.chapterCount, { color: countColor }]}>
                        {count} {count === 1 ? 'card' : 'cards'}
                      </Text>
                      <CaretRight size={ms(14)} color={colors.secondaryText} weight="bold" />
                    </View>
                  </TouchableOpacity>
                  {!isLast && (
                    <View style={[styles.chapterDivider, { backgroundColor: colors.border }]} />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </>
      )}

      {/* ── All chapters bottom sheet ── */}
      <BottomSheet visible={showAllChapters} onClose={() => setShowAllChapters(false)}>
        <Text style={[styles.sheetTitle, { color: colors.primaryText }]}>By Chapter</Text>
        <ScrollView
          style={styles.sheetScroll}
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          {chaptersWithCards.map((chapter, index) => {
            const count = chapterFlashcardCounts.get(chapter.id) ?? 0;
            const countColor = chapterColorMap.get(chapter.id) ?? colors.secondaryText;
            const isLast = index === chaptersWithCards.length - 1;
            return (
              <React.Fragment key={chapter.id}>
                <TouchableOpacity
                  style={styles.chapterRow}
                  onPress={() => {
                    setShowAllChapters(false);
                    navigateToFlashcards(chapter.id);
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[styles.chapterName, { color: colors.primaryText }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {chapter.name}
                  </Text>
                  <View style={styles.chapterRight}>
                    <Text style={[styles.chapterCount, { color: countColor }]}>
                      {count} {count === 1 ? 'card' : 'cards'}
                    </Text>
                    <CaretRight size={ms(14)} color={colors.secondaryText} />
                  </View>
                </TouchableOpacity>
                {!isLast && (
                  <View style={[styles.chapterDivider, { backgroundColor: colors.border }]} />
                )}
              </React.Fragment>
            );
          })}
        </ScrollView>
      </BottomSheet>
    </ScrollView>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scroll: {
      flex: 1,
    },
    content: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
    },

    // ── Empty ──
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(100),
    },
    emptyIconCircle: {
      width: ms(64),
      height: ms(64),
      borderRadius: 9999,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginTop: 0,
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },

    // ── Section label ──
    sectionLabel: {
      ...Typography.overline,
      marginBottom: Spacing.sm,
    },

    // ── Buckets ──
    bucketsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    bucket: {
      flex: 1,
      borderRadius: BorderRadius.lg,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.sm,
      alignItems: 'center',
      gap: Spacing.xs,
    },
    bucketNumber: {
      ...Typography.h2,
    },
    bucketLabel: {
      ...Typography.captionSmall,
      textAlign: 'center',
    },

    // ── Modes ──
    modesCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      overflow: 'hidden',
    },
    modeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
      gap: Spacing.smd,
    },
    modeDisabled: {
      opacity: 0.4,
    },
    modeIconWrap: {
      width: ms(40),
      height: ms(40),
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modeTextWrap: {
      flex: 1,
      gap: Spacing.xs / 2,
    },
    modeTitle: {
      ...Typography.bodyLead,
    },
    modeSubtitle: {
      ...Typography.captionSmall,
    },
    pbBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.orangeDim,
      paddingHorizontal: Spacing.sm,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius.full,
    },
    pbBadgeText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
    },
    modeDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: Spacing.md + ms(40) + Spacing.smd,
    },

    // ── Chapters ──
    chaptersCard: {
      borderRadius: BorderRadius.lg,
      overflow: 'hidden',
    },
    chapterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
      gap: Spacing.sm,
    },
    chapterName: {
      ...Typography.body,
      flex: 1,
    },
    chapterRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      flexShrink: 0, // prevent count from being squeezed by long chapter names
    },
    chapterCount: {
      ...Typography.caption,
    },
    chapterDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: Spacing.md,
    },
    showAllBtn: {
      alignItems: 'center',
      paddingVertical: Spacing.smd,
    },
    sectionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    viewAllText: {
      ...Typography.overline,
      fontSize: ms(11, 0.3),
    },
    sheetTitle: {
      ...Typography.h3,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    sheetScroll: {
      maxHeight: SCREEN_HEIGHT * 0.5,
    },
  });
