import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, Cards, GearSix } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { SortingCounters } from '@/src/components/study/SortingCounters';
import { SwipeableCard } from '@/src/components/study/SwipeableCard';
import { StudySummary } from '@/src/components/study/StudySummary';
import { StudyOptionsSheet } from '@/src/components/study/StudyOptionsSheet';
import { Flashcard } from '@/src/types/database';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';
import { cacheInvalidate } from '@/src/lib/dataCache';

// ── Types ──────────────────────────────────────────────────────────────────

interface Grade {
  id: string;
  confidence: 0 | 1 | 2;
  times_studied: number;
  correct_count: number;
  wrong_count: number;
  last_studied_at: string;
}

// ── Fisher-Yates shuffle ───────────────────────────────────────────────────

function fisherYatesShuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildDeck(cards: Flashcard[]): Flashcard[] {
  const expanded: Flashcard[] = [];
  for (const c of cards) {
    expanded.push(c);
    if (c.confidence === 1) expanded.push(c); // duplicate weak cards only (not unseen)
  }
  return fisherYatesShuffle(expanded);
}

// ── Component ──────────────────────────────────────────────────────────────

export default function StudyFlashcardsScreen() {
  const { subjectId, chapterId } = useLocalSearchParams<{
    subjectId: string;
    chapterId?: string;
  }>();
  const router = useRouter();
  const segments = useSegments();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, insets.bottom), [colors, insets.bottom]);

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
  const [deck, setDeck] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [knowCount, setKnowCount] = useState(0);
  const [learningCount, setLearningCount] = useState(0);

  // New state for options sheet and card orientation
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [cardOrientation, setCardOrientation] = useState<'front' | 'back'>('front');
  const [shuffled, setShuffled] = useState(true);

  const deckRef = useRef<Flashcard[]>([]);
  const gradesRef = useRef<Grade[]>([]);
  const savedRef = useRef(false);
  const studiedCountRef = useRef(0);
  const progressAnim = useSharedValue(0); // animated progress bar width (0 to 1)

  // Animated progress bar
  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${progressAnim.value * 100}%`,
  }));

  // ── Data loading ──────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cards = chapterId
          ? await db.fetchFlashcards(chapterId)
          : await db.fetchFlashcardsBySubject(subjectId!);
        if (cancelled) return;
        const shuffledDeck = buildDeck(cards);
        deckRef.current = shuffledDeck;
        setDeck(shuffledDeck);
        if (shuffledDeck.length > 0) progressAnim.value = 1 / shuffledDeck.length; // initial progress
      } catch (err) {
        console.warn('[study-flashcards] fetch failed:', err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [subjectId, chapterId]);

  // ── Cleanup: save partial grades on unmount ────────────────────────────

  useEffect(() => {
    return () => {
      if (!savedRef.current && gradesRef.current.length > 0) {
        db.updateFlashcardsBulk(gradesRef.current).catch((err) =>
          console.error('[study-flashcards] cleanup save failed:', err)
        );
      }
    };
  }, []);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleRestart = useCallback(() => {
    const uniqueCards = deckRef.current.filter((c, i, arr) =>
      arr.findIndex(x => x.id === c.id) === i
    );
    const newDeck = buildDeck(uniqueCards);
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
    // Build a new deck from only the weak-graded cards
    const weakIds = new Set(gradesRef.current.filter(g => g.confidence === 1).map(g => g.id));
    const weakCards = deckRef.current.filter(c => weakIds.has(c.id));
    const uniqueWeak = weakCards.filter((c, i, arr) => arr.findIndex(x => x.id === c.id) === i);
    // Use fisherYatesShuffle (not buildDeck) — all cards are already weak, no need to duplicate them
    const newDeck = fisherYatesShuffle(uniqueWeak);
    deckRef.current = newDeck;
    setDeck(newDeck);
    setCurrentIndex(0);
    setFinished(false);
    setKnowCount(0);
    setLearningCount(0);
    // Keep existing grades — new grades will update/overwrite
    studiedCountRef.current = 0;
    progressAnim.value = newDeck.length > 0 ? 1 / newDeck.length : 0;
  }, [progressAnim]);

  // ── Grading ────────────────────────────────────────────────────────────

  const gradeCard = useCallback(
    (correct: boolean) => {
      const card = deckRef.current[currentIndex];
      if (!card) return;

      studiedCountRef.current++;

      // Update running counters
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

      // Replace existing or add new
      gradesRef.current = [...gradesRef.current.filter(g => g.id !== card.id), grade];

      const nextIndex = currentIndex + 1;

      if (nextIndex >= deckRef.current.length) {
        setFinished(true);
        return;
      }

      // Animate progress bar to next position
      progressAnim.value = withTiming((nextIndex + 1) / deckRef.current.length, { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) });

      setCurrentIndex(nextIndex);
    },
    [currentIndex, progressAnim],
  );

  // ── Save & finish ─────────────────────────────────────────────────────

  const handleDone = useCallback(async () => {
    setSaving(true);
    try {
      const result = await db.updateFlashcardsBulk(gradesRef.current);
      savedRef.current = true;
      // Invalidate flashcard caches so the list re-fetches fresh study data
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
    setSaving(false);
    goBack();
  }, [goBack, alert]);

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
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, paddingHorizontal: sw(22), paddingTop: sh(16) }}>
          {/* Header skeleton */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: sh(20) }}>
            <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} />
            <SkeletonBox width="40%" height={ms(18)} borderRadius={6} />
            <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} />
          </View>
          {/* Progress bar skeleton */}
          <SkeletonBox width="100%" height={sh(6)} borderRadius={3} style={{ marginBottom: sh(30) }} />
          {/* Card skeleton */}
          <SkeletonBox width="100%" height={sh(300)} borderRadius={ms(18)} style={{ marginBottom: sh(20) }} />
          {/* Buttons skeleton */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: sh(20) }}>
            <SkeletonBox width={ms(60)} height={ms(60)} borderRadius={ms(30)} />
            <SkeletonBox width={ms(60)} height={ms(60)} borderRadius={ms(30)} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Could not load flashcards</Text>
          <Text style={styles.emptySubtitle}>Check your connection and try again</Text>
          <TouchableOpacity style={styles.backBtn} onPress={goBack}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (deck.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyContainer}>
          <Cards size={ms(48)} color={colors.gray} weight="light" />
          <Text style={styles.emptyText}>No flashcards to study</Text>
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <CaretLeft size={ms(18)} color={colors.accentText} />
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Summary screen ────────────────────────────────────────────────────

  if (finished) {
    const { total, correct, weak, pct } = summaryStats;
    return (
      <SafeAreaView style={styles.container}>
        <StudySummary
          correct={correct}
          weak={weak}
          total={total}
          pct={pct}
          saving={saving}
          onSave={handleDone}
          onRestart={handleRestart}
          onGoBack={goBack}
          onReviewWeak={handleReviewWeak}
        />
      </SafeAreaView>
    );
  }

  // ── Main study view ───────────────────────────────────────────────────

  const card = deck[currentIndex];

  return (
    <SafeAreaView style={styles.container}>
      {/* Header with back + progress counter + gear */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.progressLabel}>
            {currentIndex + 1} / {deck.length}
          </Text>
        </View>
        <TouchableOpacity onPress={() => setOptionsVisible(true)} hitSlop={12} style={styles.headerBackBtn}>
          <GearSix size={24} color={colors.primaryText} />
        </TouchableOpacity>
      </View>

      {/* Progress bar — animated */}
      <View style={styles.progressBarTrack}>
        <Animated.View style={[styles.progressBarFill, progressBarStyle]} />
      </View>

      {/* Sorting counters */}
      <SortingCounters knowCount={knowCount} learningCount={learningCount} />

      {/* Swipeable card */}
      <SwipeableCard
        key={currentIndex}
        card={card}
        nextCard={deck[currentIndex + 1] ?? null}
        onSwipe={gradeCard}
        cardOrientation={cardOrientation}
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
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors, bottomInset: number) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },

    // ── Header ──
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
    },
    headerBackBtn: {
      padding: Spacing.xs,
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
    },
    backBtn: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      borderRadius: BorderRadius.lg,
      marginTop: Spacing.sm,
    },
    backBtnText: {
      ...Typography.bodyLead,
      color: colors.accentText,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      borderRadius: BorderRadius.lg,
      gap: Spacing.xs,
      marginTop: Spacing.sm,
    },
    backButtonText: {
      ...Typography.bodyLead,
      color: colors.accentText,
    },
  });
