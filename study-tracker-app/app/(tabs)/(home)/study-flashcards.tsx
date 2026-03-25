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
import { Grade } from '@/src/types/study';
import { fisherYatesShuffle } from '@/src/lib/shuffle';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { useUpsellTriggers } from '@/src/lib/useUpsellTriggers';
import * as db from '@/src/services/supabaseService';
import { cacheInvalidate } from '@/src/lib/dataCache';

function buildDeck(cards: Flashcard[]): Flashcard[] {
  return fisherYatesShuffle(cards);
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
  const upsell = useUpsellTriggers();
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
        setAllCards(cards);
        const shuffledDeck = buildDeck(cards);
        deckRef.current = shuffledDeck;
        setDeck(shuffledDeck);
        progressAnim.value = 1 / shuffledDeck.length; // card 1 of N
      } catch (err) {
        if (__DEV__) console.warn('[study-flashcards] fetch failed:', err);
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
    // Auto-save timer session (fire-and-forget)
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
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, paddingHorizontal: sw(22), paddingTop: sh(16) }}>
          {/* Back button skeleton */}
          <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} style={{ marginBottom: sh(40) }} />
          {/* Pregame skeleton — icon, title, subtitle, button */}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: sh(80) }}>
            <SkeletonBox width={ms(56)} height={ms(56)} borderRadius={ms(28)} style={{ marginBottom: sh(16) }} />
            <SkeletonBox width="50%" height={ms(24)} borderRadius={8} style={{ marginBottom: sh(10) }} />
            <SkeletonBox width="70%" height={ms(14)} borderRadius={6} style={{ marginBottom: sh(24) }} />
            <SkeletonBox width="60%" height={ms(48)} borderRadius={ms(24)} />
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
          <Cards size={ms(48)} color={colors.gray} weight="duotone" />
          <Text style={styles.emptyText}>No flashcards to study yet. Add some from the Chapters tab.</Text>
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <CaretLeft size={ms(18)} color={colors.accentText} weight="bold" />
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Pregame screen ───────────────────────────────────────────────────

  if (!started) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
            <CaretLeft size={24} color={colors.primaryText} weight="bold" />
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
      </SafeAreaView>
    );
  }

  // ── Main study view (summary is now a swipeable card at the end) ──

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          {!finished && (
            <Text style={styles.progressLabel}>
              {currentIndex + 1} / {deck.length}
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={() => setOptionsVisible(true)} hitSlop={12} style={styles.headerBackBtn}>
          <GearSix size={24} color={colors.primaryText} />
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
      paddingVertical: Spacing.smd,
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
