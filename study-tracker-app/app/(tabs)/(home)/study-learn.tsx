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
import { CaretLeft, Brain, Cards, GearSix } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { SortingCounters } from '@/src/components/study/SortingCounters';
import { LearnQuestion as LearnQuestionComponent } from '@/src/components/study/LearnQuestion';
import { StudySummary } from '@/src/components/study/StudySummary';
import { StudyOptionsSheet } from '@/src/components/study/StudyOptionsSheet';
import { Flashcard } from '@/src/types/database';
import { Grade, LearnQuestion } from '@/src/types/study';
import { generateQuestions, buildRequeue, MAX_ATTEMPTS } from '@/src/lib/learnEngine';
import { fisherYatesShuffle } from '@/src/lib/shuffle';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { useUpsellTriggers } from '@/src/lib/useUpsellTriggers';
import * as db from '@/src/services/supabaseService';
import { cacheInvalidate } from '@/src/lib/dataCache';

// ── Component ──────────────────────────────────────────────────────────────

export default function StudyLearnScreen() {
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

  // ── Navigation ──────────────────────────────────────────────────────────

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      const tabGroup = (segments as string[]).includes('(subjects)') ? '(subjects)' : '(home)';
      router.replace({ pathname: `/(tabs)/${tabGroup}/subject/[id]`, params: { id: subjectId! } } as any);
    }
  }, [router, subjectId, segments]);

  // ── State ──────────────────────────────────────────────────────────────

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [questions, setQuestions] = useState<LearnQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<'initial' | 'requeue'>('initial');
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [knowCount, setKnowCount] = useState(0);
  const [learningCount, setLearningCount] = useState(0);
  const [started, setStarted] = useState(false);

  // Options sheet state
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [shuffled, setShuffled] = useState(true);

  // Refs for grading (same pattern as study-flashcards)
  const studyStartTimeRef = useRef<number>(0);
  const allCardsRef = useRef<Flashcard[]>([]);
  const gradesRef = useRef<Grade[]>([]);
  const savedRef = useRef(false);
  const wrongCardsRef = useRef<Flashcard[]>([]);
  const attemptCountsRef = useRef<Map<string, number>>(new Map());

  // Animated progress bar
  const progressAnim = useSharedValue(0);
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
        allCardsRef.current = cards;
        const qs = generateQuestions(cards);
        if (qs.length === 0) {
          setLoadError(true);
          return;
        }
        setQuestions(qs);
        progressAnim.value = 1 / qs.length;
      } catch {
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
          if (__DEV__) console.error('[study-learn] cleanup save failed:', err);
        });
      }
    };
  }, []);

  // ── Answering Logic ──────────────────────────────────────────────────

  const handleAnswer = useCallback((correct: boolean) => {
    const q = questions[currentIndex];
    if (!q) return;
    const card = q.card;

    // Update running counters
    if (correct) {
      setKnowCount((p) => p + 1);
    } else {
      setLearningCount((p) => p + 1);
    }

    // Track attempts for re-queue cap
    const attempts = attemptCountsRef.current.get(card.id) || 0;
    attemptCountsRef.current.set(card.id, attempts + 1);

    // Accumulate grade (last attempt wins)
    const existing = gradesRef.current.find((g) => g.id === card.id);
    const grade: Grade = {
      id: card.id,
      confidence: correct ? 2 : 1,
      times_studied: (existing?.times_studied ?? card.times_studied) + 1,
      correct_count: (existing?.correct_count ?? card.correct_count) + (correct ? 1 : 0),
      wrong_count: (existing?.wrong_count ?? card.wrong_count) + (correct ? 0 : 1),
      last_studied_at: new Date().toISOString(),
    };
    gradesRef.current = [...gradesRef.current.filter((g) => g.id !== card.id), grade];

    // Track wrong cards for re-queue
    if (!correct && (attempts + 1) < MAX_ATTEMPTS) {
      if (!wrongCardsRef.current.find((c) => c.id === card.id)) {
        wrongCardsRef.current = [...wrongCardsRef.current, card];
      }
    }

    // Advance
    const next = currentIndex + 1;
    if (next < questions.length) {
      // Animate progress bar
      progressAnim.value = withTiming(
        (next + 1) / questions.length,
        { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) },
      );
      setCurrentIndex(next);
      return;
    }

    // End of current pass — check if re-queue needed
    if (phase === 'initial' && wrongCardsRef.current.length > 0) {
      const requeueQs = buildRequeue(wrongCardsRef.current);
      wrongCardsRef.current = [];
      setQuestions(requeueQs);
      setCurrentIndex(0);
      setPhase('requeue');
      progressAnim.value = requeueQs.length > 0 ? 1 / requeueQs.length : 0;
      return;
    }

    // Done
    setFinished(true);
  }, [currentIndex, questions, phase, progressAnim]);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleRestart = useCallback(() => {
    const qs = generateQuestions(allCardsRef.current);
    setQuestions(qs);
    setCurrentIndex(0);
    setPhase('initial');
    setFinished(false);
    setKnowCount(0);
    setLearningCount(0);
    gradesRef.current = [];
    wrongCardsRef.current = [];
    attemptCountsRef.current = new Map();
    progressAnim.value = qs.length > 0 ? 1 / qs.length : 0;
    setOptionsVisible(false);
  }, [progressAnim]);

  const handleToggleShuffle = useCallback(() => {
    setShuffled(prev => {
      const next = !prev;
      if (next) {
        // Re-shuffle the questions
        const shuffledQs = fisherYatesShuffle(questions);
        setQuestions(shuffledQs);
        setCurrentIndex(0);
        progressAnim.value = shuffledQs.length > 0 ? 1 / shuffledQs.length : 0;
      }
      return next;
    });
  }, [questions, progressAnim]);

  const handleReviewWeak = useCallback(() => {
    const weakIds = new Set(gradesRef.current.filter((g) => g.confidence === 1).map((g) => g.id));
    const weakCards = allCardsRef.current.filter((c) => weakIds.has(c.id));
    if (weakCards.length < 4) {
      // Not enough for multiple choice — just restart
      handleRestart();
      return;
    }
    const qs = generateQuestions(weakCards);
    setQuestions(qs);
    setCurrentIndex(0);
    setPhase('initial');
    setFinished(false);
    setKnowCount(0);
    setLearningCount(0);
    // Keep existing grades — new grades will update/overwrite
    wrongCardsRef.current = [];
    attemptCountsRef.current = new Map();
    progressAnim.value = qs.length > 0 ? 1 / qs.length : 0;
  }, [progressAnim, handleRestart]);

  // ── Save & finish ─────────────────────────────────────────────────────

  const handleDone = useCallback(async () => {
    setSaving(true);
    try {
      const result = await db.updateFlashcardsBulk(gradesRef.current);
      savedRef.current = true;
      // Invalidate flashcard caches so the list re-fetches fresh study data
      const chapterIds = new Set(allCardsRef.current.map((c) => c.chapter_id));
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
        'Learn Quiz',
        studyDuration,
        'stopwatch',
        new Date(studyStartTimeRef.current).toISOString(),
      ).catch((err) => { if (__DEV__) console.warn('[study-learn] auto-timer save failed:', err); });
    }
    upsell.recordStudySessionComplete();
    setSaving(false);
    goBack();
  }, [goBack, alert, subjectId, upsell.recordStudySessionComplete]);

  // ── Summary stats ─────────────────────────────────────────────────────

  const summaryStats = useMemo(() => {
    const grades = gradesRef.current;
    const correct = grades.filter((g) => g.confidence === 2).length;
    const weak = grades.filter((g) => g.confidence === 1).length;
    const total = correct + weak;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { total, correct, weak, pct };
  }, [finished]);

  // ── Render: Loading skeleton ──────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, paddingHorizontal: sw(22), paddingTop: sh(16) }}>
          <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} style={{ marginBottom: sh(40) }} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: sh(80) }}>
            <SkeletonBox width={ms(56)} height={ms(56)} borderRadius={ms(28)} style={{ marginBottom: sh(16) }} />
            <SkeletonBox width="40%" height={ms(24)} borderRadius={8} style={{ marginBottom: sh(10) }} />
            <SkeletonBox width="65%" height={ms(14)} borderRadius={6} style={{ marginBottom: sh(24) }} />
            <SkeletonBox width="55%" height={ms(48)} borderRadius={ms(24)} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ── Render: Error state ───────────────────────────────────────────────

  if (loadError) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Could not load questions</Text>
          <Text style={styles.emptySubtitle}>You need at least 4 flashcards for Learn mode</Text>
          <TouchableOpacity style={styles.backBtn} onPress={goBack}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Render: Empty state ───────────────────────────────────────────────

  if (questions.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyContainer}>
          <Cards size={ms(48)} color={colors.gray} weight="duotone" />
          <Text style={styles.emptyText}>No flashcards available. Add some from the Chapters tab.</Text>
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <CaretLeft size={ms(18)} color={colors.accentText} weight="bold" />
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Render: Pregame screen ───────────────────────────────────────────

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
          <Brain size={ms(56)} color={colors.accent} weight="fill" />
          <Text style={styles.pregameHeading}>Learn</Text>
          <Text style={styles.pregameSubtitle}>
            Answer multiple-choice questions to test your knowledge
          </Text>

          <TouchableOpacity
            style={styles.pregameBtn}
            onPress={() => { studyStartTimeRef.current = Date.now(); setStarted(true); }}
            activeOpacity={0.7}
          >
            <Text style={styles.pregameBtnText}>Start quiz</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Render: Main study / summary ──────────────────────────────────────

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
              {currentIndex + 1} / {questions.length}
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={() => setOptionsVisible(true)} hitSlop={12} style={styles.headerBackBtn}>
          <GearSix size={24} color={colors.primaryText} />
        </TouchableOpacity>
      </View>

      {/* Progress bar + counters — hidden on summary */}
      {!finished && (
        <>
          <View style={styles.progressBarTrack}>
            <Animated.View style={[styles.progressBarFill, progressBarStyle]} />
          </View>
          <SortingCounters knowCount={knowCount} learningCount={learningCount} />
        </>
      )}

      {/* Question or Summary */}
      {finished ? (
        <StudySummary
          correct={summaryStats.correct}
          weak={summaryStats.weak}
          total={summaryStats.total}
          pct={summaryStats.pct}
          saving={saving}
          onSave={handleDone}
          onRestart={handleRestart}
          onReviewWeak={handleReviewWeak}
          showUpsellBanner={upsell.shouldShowStudySummaryBanner}
          onUpsellPress={() => router.push('/(tabs)/settings/credits')}
        />
      ) : (
        <View style={styles.questionContainer}>
          <LearnQuestionComponent
            key={`${phase}-${currentIndex}`}
            question={questions[currentIndex]}
            isRetry={phase === 'requeue'}
            onAnswer={handleAnswer}
          />
        </View>
      )}

      <StudyOptionsSheet
        visible={optionsVisible}
        onClose={() => setOptionsVisible(false)}
        shuffled={shuffled}
        onToggleShuffle={handleToggleShuffle}
        onRestart={handleRestart}
        restartLabel="Restart Quiz"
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

    // ── Question area ──
    questionContainer: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.lg,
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
    pregameInfo: {
      alignItems: 'center',
      gap: Spacing.xs,
      marginTop: Spacing.xl,
    },
    pregameInfoText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    pregameInfoDetail: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    pregameBtn: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.xl,
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.full,
      marginTop: Spacing.lg,
    },
    pregameBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },

    // ── Empty / error state ──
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
