import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, Cards, GearSix } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { SortingCounters } from '@/src/components/study/SortingCounters';
import { SwipeableCard } from '@/src/components/study/SwipeableCard';
import { StudyOptionsSheet } from '@/src/components/study/StudyOptionsSheet';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Flashcard } from '@/src/types/database';
import { Grade } from '@/src/types/study';
import { fisherYatesShuffle } from '@/src/lib/shuffle';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { useUpsellTriggers } from '@/src/lib/useUpsellTriggers';
import * as db from '@/src/services/supabaseService';
import { cacheInvalidate } from '@/src/lib/dataCache';

function buildDeck(cards: Flashcard[]): Flashcard[] {
  return fisherYatesShuffle(cards);
}

// ── Component ──────────────────────────────────────────────────────────────

export default function StudyFlashcardsScreen() {
  const { subjectId, chapterId, focusIds } = useLocalSearchParams<{
    subjectId: string;
    chapterId?: string;
    focusIds?: string;
  }>();

  const focusIdSet = useMemo(() => {
    if (typeof focusIds !== 'string' || !focusIds.trim()) return null;
    const ids = focusIds.split(',').map((s) => s.trim()).filter(Boolean);
    return ids.length > 0 ? new Set(ids) : null;
  }, [focusIds]);
  const router = useRouter();
  const segments = useSegments();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const upsell = useUpsellTriggers();
  const styles = useMemo(() => createStyles(colors, insets.top, bottomInset), [colors, insets.top, bottomInset]);

  // ── State ──────────────────────────────────────────────────────────────

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      const tabGroup = (segments as string[]).includes('(subjects)') ? '(subjects)' : '(home)';
      router.replace({ pathname: `/(tabs)/${tabGroup}/subject/[id]`, params: { id: subjectId! } } as any);
    }
  }, [router, subjectId, segments]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [deck, setDeck] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [knowCount, setKnowCount] = useState(0);
  const [learningCount, setLearningCount] = useState(0);
  const [started, setStarted] = useState(false);

  // New state for options sheet and card orientation
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [cardOrientation, setCardOrientation] = useState<'front' | 'back'>('front');
  const [shuffled, setShuffled] = useState(true);

  const studyStartTimeRef = useRef<number>(0);
  const deckRef = useRef<Flashcard[]>([]);
  const gradesRef = useRef<Grade[]>([]);
  const savedRef = useRef(false);
  const studiedCountRef = useRef(0);
  const currentIndexRef = useRef(0);
  const progressAnim = useSharedValue(0);

  // Keep ref in sync with state
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);

  // Animated progress bar
  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${progressAnim.value * 100}%`,
  }));

  // ── Data loading ──────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let cards = chapterId
          ? await db.fetchFlashcards(chapterId)
          : await db.fetchFlashcardsBySubject(subjectId!);
        if (cancelled) return;
        if (focusIdSet && focusIdSet.size > 0) {
          cards = cards.filter((c) => focusIdSet.has(c.id));
        }
        setAllCards(cards);
        const shuffledDeck = buildDeck(cards);
        deckRef.current = shuffledDeck;
        setDeck(shuffledDeck);
        progressAnim.value = 1 / shuffledDeck.length;
      } catch (err) {
        if (__DEV__) console.warn('[study-flashcards] fetch failed:', err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [subjectId, chapterId, focusIdSet]);

  // ── Cleanup: save partial grades on unmount ────────────────────────────

  useEffect(() => {
    return () => {
      if (!savedRef.current && gradesRef.current.length > 0) {
        db.updateFlashcardsBulk(gradesRef.current).catch((err) => {
          if (__DEV__) console.error('[study-flashcards] cleanup save failed:', err);
        });
      }
    };
  }, []);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleRestart = useCallback(() => {
    const newDeck = buildDeck(deckRef.current);
    deckRef.current = newDeck;
    setDeck(newDeck);
    setCurrentIndex(0);
    setFinished(false);
    setKnowCount(0);
    setLearningCount(0);
    gradesRef.current = [];
    studiedCountRef.current = 0;
    progressAnim.value = newDeck.length > 0 ? 1 / newDeck.length : 0;
    setOptionsVisible(false);
  }, [progressAnim]);

  const handleToggleShuffle = useCallback(() => {
    setShuffled(prev => !prev);
  }, []);

  const handleReviewWeak = useCallback(() => {
    const weakIds = new Set(gradesRef.current.filter(g => g.confidence === 1).map(g => g.id));
    const weakCards = allCards.filter(c => weakIds.has(c.id));
    const newDeck = fisherYatesShuffle(weakCards);
    deckRef.current = newDeck;
    setDeck(newDeck);
    setCurrentIndex(0);
    setFinished(false);
    setKnowCount(0);
    setLearningCount(0);
    studiedCountRef.current = 0;
    progressAnim.value = newDeck.length > 0 ? 1 / newDeck.length : 0;
  }, [progressAnim, allCards]);

  // ── Grading ────────────────────────────────────────────────────────────

  const gradeCard = useCallback(
    (correct: boolean) => {
      const idx = currentIndexRef.current;
      const card = deckRef.current[idx];
      if (!card) return;

      studiedCountRef.current++;

      if (correct) {
        setKnowCount((prev) => prev + 1);
      } else {
        setLearningCount((prev) => prev + 1);
      }

      const existingGrade = gradesRef.current.find(g => g.id === card.id);
      const newTimesStudied = existingGrade ? existingGrade.times_studied + 1 : card.times_studied + 1;
      const baseCorrect = existingGrade ? existingGrade.correct_count : card.correct_count;
      const baseWrong = existingGrade ? existingGrade.wrong_count : card.wrong_count;
      const grade: Grade = {
        id: card.id,
        confidence: correct ? 2 : 1,
        times_studied: newTimesStudied,
        correct_count: baseCorrect + (correct ? 1 : 0),
        wrong_count: baseWrong + (correct ? 0 : 1),
        last_studied_at: new Date().toISOString(),
      };

      gradesRef.current = [...gradesRef.current.filter(g => g.id !== card.id), grade];

      const nextIndex = idx + 1;

      if (nextIndex >= deckRef.current.length) {
        setCurrentIndex(nextIndex);
        setFinished(true);
        return;
      }

      progressAnim.value = withTiming((nextIndex + 1) / deckRef.current.length, { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) });

      setCurrentIndex(nextIndex);
    },
    [progressAnim],
  );

  // ── Save & finish ─────────────────────────────────────────────────────

  const handleDone = useCallback(async () => {
    setSaving(true);
    try {
      const result = await db.updateFlashcardsBulk(gradesRef.current);
      savedRef.current = true;
      const chapterIds = new Set(deckRef.current.map((c) => c.chapter_id));
      for (const cid of chapterIds) {
        cacheInvalidate(`flashcards:${cid}`);
      }
      if (result.failed > 0) {
        alert('Partial Save', `${result.succeeded} cards saved, ${result.failed} failed. Your progress is mostly saved.`);
      }
    } catch (err: any) {
      setSaving(false);
      alert('Save Failed', 'Your study progress could not be saved. Please try again.');
      return;
    }
    const studyDuration = Math.round((Date.now() - studyStartTimeRef.current) / 1000);
    if (studyDuration > 10) {
      db.createTimerSession(
        subjectId!,
        'Flashcards',
        studyDuration,
        'stopwatch',
        new Date(studyStartTimeRef.current).toISOString(),
      ).catch((err) => { if (__DEV__) console.warn('[study-flashcards] auto-timer save failed:', err); });
    }
    upsell.recordStudySessionComplete();
    setSaving(false);
    goBack();
  }, [goBack, alert, subjectId, upsell.recordStudySessionComplete]);

  // ── Summary stats ─────────────────────────────────────────────────────

  const summaryStats = useMemo(() => {
    const uniqueGrades = gradesRef.current;
    const correct = uniqueGrades.filter((g) => g.confidence === 2).length;
    const weak = uniqueGrades.filter((g) => g.confidence === 1).length;
    const uniqueTotal = correct + weak;
    const pct = uniqueTotal > 0 ? Math.round((correct / uniqueTotal) * 100) : 0;
    return { total: uniqueTotal, correct, weak, pct };
  }, [finished]);

  // ── Render helpers ────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={{ flex: 1, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md }}>
          <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={BorderRadius.sm} style={{ marginBottom: sh(40) }} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: sh(80) }}>
            <SkeletonBox width={ms(56)} height={ms(56)} borderRadius={BorderRadius.full} style={{ marginBottom: Spacing.md }} />
            <SkeletonBox width="50%" height={ms(24)} borderRadius={BorderRadius.sm} style={{ marginBottom: Spacing.sm }} />
            <SkeletonBox width="70%" height={ms(14)} borderRadius={BorderRadius.sm} style={{ marginBottom: Spacing.lg }} />
            <SkeletonBox width="60%" height={ms(48)} borderRadius={BorderRadius.xxl} />
          </View>
        </View>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Could not load flashcards</Text>
          <Text style={styles.emptySubtitle}>Check your connection and try again</Text>
          <TouchableOpacity style={styles.backBtn} onPress={goBack}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (deck.length === 0) {
    const focusFiltered = !!(focusIdSet && focusIdSet.size > 0);
    return (
      <View style={styles.container}>
        <View style={styles.emptyContainer}>
          <Cards size={ms(48)} color={colors.gray} weight="duotone" />
          <Text style={styles.emptyText}>
            {focusFiltered
              ? 'Those flashcards are not available here anymore. Open the subject and refresh Insights.'
              : 'No flashcards to study yet. Add some from the Chapters tab.'}
          </Text>
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <CaretLeft size={ms(18)} color={colors.accentText} weight="bold" />
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── Pregame screen ───────────────────────────────────────────────────

  if (!started) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
            <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.pregameCentered}>
          <Cards size={ms(56)} color={colors.accent} weight="fill" />
          <Text style={styles.pregameHeading}>Flashcards</Text>
          <Text style={styles.pregameSubtitle}>
            Swipe right if you know it, left if you're still learning
          </Text>

          <TouchableOpacity
            style={styles.pregameBtn}
            onPress={() => { studyStartTimeRef.current = Date.now(); setStarted(true); }}
            activeOpacity={0.7}
          >
            <Text style={styles.pregameBtnText}>Start flashcards</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── Main study view (summary is now a swipeable card at the end) ──

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
          <CaretLeft size={ms(24)} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          {!finished && (
            <Text style={styles.progressLabel}>
              {currentIndex + 1} / {deck.length}
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={() => setOptionsVisible(true)} hitSlop={12} style={styles.headerBackBtn}>
          <GearSix size={ms(24)} color={colors.primaryText} />
        </TouchableOpacity>
      </View>

      {/* Progress bar + counters — keep space reserved on summary to prevent card jump */}
      <View style={finished ? { opacity: 0 } : undefined}>
        <View style={styles.progressBarTrack}>
          <Animated.View style={[styles.progressBarFill, finished ? { width: '100%' } : progressBarStyle]} />
        </View>
        <SortingCounters knowCount={knowCount} learningCount={learningCount} />
      </View>

      {/* Swipeable card — summary appears as final card in the stack */}
      <SwipeableCard
        deck={deck}
        currentIndex={currentIndex}
        finished={finished}
        onSwipe={gradeCard}
        cardOrientation={cardOrientation}
        summaryStats={summaryStats}
        onSave={handleDone}
        onRestart={handleRestart}
        onReviewWeak={handleReviewWeak}
        saving={saving}
      />

      <StudyOptionsSheet
        visible={optionsVisible}
        onClose={() => setOptionsVisible(false)}
        shuffled={shuffled}
        onToggleShuffle={handleToggleShuffle}
        cardOrientation={cardOrientation}
        onChangeOrientation={setCardOrientation}
        onRestart={handleRestart}
      />
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors, topInset: number, bottomInset: number) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
      paddingTop: topInset,
      paddingBottom: bottomInset,
    },

    // ── Header ──
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
    },
    headerBackBtn: {
      minWidth: ms(44),
      minHeight: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
    },
    progressLabel: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    // ── Progress bar ──
    progressBarTrack: {
      height: sh(4),
      backgroundColor: colors.track,
      marginHorizontal: Spacing.md,
      marginTop: Spacing.smd,
      borderRadius: ms(2, 0.2),
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: colors.accent,
      borderRadius: ms(2, 0.2),
    },

    // ── Pregame ──
    pregameCentered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.xl,
    },
    pregameHeading: {
      ...Typography.h1,
      color: colors.primaryText,
      textAlign: 'center',
      marginTop: Spacing.md,
    },
    pregameSubtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.sm,
    },
    pregameCardCount: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
    },
    pregameBtn: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.xl,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.full,
      marginTop: Spacing.md,
    },
    pregameBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },

    // ── Empty state ──
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.md,
      padding: Spacing.xl,
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    emptyText: {
      ...Typography.h3,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    backBtn: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.full,
      marginTop: Spacing.sm,
      minHeight: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    backBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.full,
      gap: Spacing.xs,
      marginTop: Spacing.sm,
      minHeight: ms(44),
      justifyContent: 'center',
    },
    backButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
