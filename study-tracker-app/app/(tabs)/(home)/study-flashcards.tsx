import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, interpolate, cancelAnimation, Easing } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { CaretLeft, Cards, X, Check } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { Flashcard } from '@/src/types/database';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';
import { cacheInvalidate } from '@/src/lib/dataCache';

// ── Constants ─────────────────────────────────────────────────────────────────

// Donut chart constants for summary screen
const DONUT_SIZE = ms(160);
const DONUT_STROKE = ms(14);
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_CX = DONUT_SIZE / 2;
const DONUT_CY = DONUT_SIZE / 2;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_R;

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
  const [flipped, setFlipped] = useState(false);
  const [hasFlipped, setHasFlipped] = useState(false); // true after first flip — shows grade buttons
  const [finished, setFinished] = useState(false);
  const [knowCount, setKnowCount] = useState(0);
  const [learningCount, setLearningCount] = useState(0);

  const deckRef = useRef<Flashcard[]>([]);
  const gradesRef = useRef<Grade[]>([]);
  const savedRef = useRef(false);
  const studiedCountRef = useRef(0);
  const spin = useSharedValue(0); // 0 = front showing, 1 = back showing
  const progressAnim = useSharedValue(0); // animated progress bar width (0 to 1)

  const frontAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Animated progress bar
  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${progressAnim.value * 100}%`,
  }));

  // Hint text fades in sync with the flip — no JS thread delay
  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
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
        const shuffled = buildDeck(cards);
        deckRef.current = shuffled;
        setDeck(shuffled);
        if (shuffled.length > 0) progressAnim.value = 1 / shuffled.length; // initial progress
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

  // Cancel any in-flight spring animation on unmount
  useEffect(() => {
    return () => { cancelAnimation(spin); };
  }, [spin]);

  // ── Card flip ─────────────────────────────────────────────────────────

  const flipCard = useCallback(() => {
    if (!flipped) {
      setHasFlipped(true);
      setFlipped(true);
      spin.value = withSpring(1, { damping: 70, stiffness: 400 });
    } else {
      setFlipped(false);
      spin.value = withSpring(0, { damping: 70, stiffness: 400 });
    }
  }, [flipped, spin]);

  // ── Grading ────────────────────────────────────────────────────────────

  const gradeCard = useCallback(
    (correct: boolean) => {
      // Duplicate-deck cards (weak confidence) appear twice. When graded again:
      // - times_studied, correct_count, wrong_count: cumulative across all encounters
      // - confidence: last answer wins (most recent grade determines final confidence)
      if (!hasFlipped) return;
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

      // Reset card animation for next card — instant snap
      spin.value = 0;
      setFlipped(false);
      setHasFlipped(false);
      setCurrentIndex(nextIndex);
    },
    [hasFlipped, currentIndex, spin],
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
    const encouragement = pct >= 80
      ? 'Great job! Keep it up!'
      : pct >= 50
        ? 'Good progress — review the weak cards soon.'
        : 'Keep practising — you\'ll get there!';

    // Donut arcs
    const greenPortion = total > 0 ? correct / total : 0;
    const redPortion = total > 0 ? weak / total : 0;
    const greenDashoffset = DONUT_CIRCUMFERENCE * (1 - greenPortion);
    const redDashoffset = DONUT_CIRCUMFERENCE * (1 - redPortion);
    const redRotation = -90 + greenPortion * 360;

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.summaryContainer}>
          {/* Content centered vertically */}
          <View style={styles.summaryContent}>
            {/* Title */}
            <Text style={styles.summaryTitle}>Session Complete</Text>

            {/* Donut chart */}
            <View style={styles.donutContainer}>
              <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
                {/* Track */}
                <SvgCircle
                  cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R}
                  fill="none" stroke={colors.track} strokeWidth={DONUT_STROKE}
                />
                {/* Green arc (known) */}
                {greenPortion > 0 && (
                  <SvgCircle
                    cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R}
                    fill="none" stroke={colors.green} strokeWidth={DONUT_STROKE}
                    strokeLinecap="round"
                    strokeDasharray={DONUT_CIRCUMFERENCE}
                    strokeDashoffset={greenDashoffset}
                    rotation={-90} origin={`${DONUT_CX}, ${DONUT_CY}`}
                  />
                )}
                {/* Red arc (still learning) */}
                {redPortion > 0 && (
                  <SvgCircle
                    cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R}
                    fill="none" stroke={colors.red} strokeWidth={DONUT_STROKE}
                    strokeLinecap="round"
                    strokeDasharray={DONUT_CIRCUMFERENCE}
                    strokeDashoffset={redDashoffset}
                    rotation={redRotation} origin={`${DONUT_CX}, ${DONUT_CY}`}
                  />
                )}
              </Svg>
              {/* Percentage inside the ring */}
              <View style={styles.donutCenter}>
                <Text style={styles.donutPct}>{pct}%</Text>
                <Text style={styles.donutSubtext}>correct</Text>
              </View>
            </View>

            {/* Stat cards — Duolingo-inspired side-by-side */}
            <View style={styles.statCardsRow}>
              <View style={[styles.statCard, { backgroundColor: colors.greenDim }]}>
                <Text style={styles.statCardLabel}>KNOW</Text>
                <Text style={[styles.statCardValue, { color: colors.green }]}>{correct}</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: colors.redDim }]}>
                <Text style={styles.statCardLabel}>LEARNING</Text>
                <Text style={[styles.statCardValue, { color: colors.red }]}>{weak}</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: colors.card2 }]}>
                <Text style={styles.statCardLabel}>TOTAL</Text>
                <Text style={[styles.statCardValue, { color: colors.primaryText }]}>{total}</Text>
              </View>
            </View>

            {/* Encouragement */}
            <Text style={styles.encouragementText}>{encouragement}</Text>
          </View>

          {/* Actions pinned to bottom */}
          <TouchableOpacity
            style={styles.doneButton}
            onPress={handleDone}
            disabled={saving}
            activeOpacity={0.8}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={styles.doneButtonText}>Save & Done</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={goBack} style={styles.discardBtn}>
            <Text style={styles.discardText}>Discard and go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Main study view ───────────────────────────────────────────────────

  const card = deck[currentIndex];
  const backText = card.back?.trim() ? card.back : '';
  const showNoAnswer = !backText;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header with back + progress counter + pills */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.headerBackBtn}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.progressLabel}>
            {currentIndex + 1} / {deck.length}
          </Text>
        </View>
        {/* Spacer to balance the back button */}
        <View style={{ width: ms(22) }} />
      </View>

      {/* Progress bar — animated */}
      <View style={styles.progressBarTrack}>
        <Animated.View style={[styles.progressBarFill, progressBarStyle]} />
      </View>

      {/* Card area — fills remaining space between header and buttons */}
      <View style={styles.cardWrapper}>
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={flipCard}
          disabled={false}
          style={styles.cardContainer}
        >
          {/* Front face */}
          <Animated.View style={[styles.card, styles.cardFront, frontAnimatedStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>FRONT</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
              <Text style={styles.cardText}>{card.front}</Text>
            </ScrollView>
          </Animated.View>

          {/* Back face */}
          <Animated.View style={[styles.card, styles.cardBack, backAnimatedStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>BACK</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
              {showNoAnswer ? (
                <Text style={styles.noAnswerText}>No answer added</Text>
              ) : (
                <Text style={styles.cardText}>{backText}</Text>
              )}
            </ScrollView>
          </Animated.View>
        </TouchableOpacity>

        {/* Tap hints — fade in sync with the card flip */}
        <View style={styles.tapHintContainer}>
          <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, frontHintStyle]}>
            Tap card to reveal answer
          </Animated.Text>
          <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, backHintStyle]}>
            Tap card to show question
          </Animated.Text>
        </View>
      </View>

      {/* Grading buttons */}
      <View style={styles.gradeRow}>
        <TouchableOpacity
          style={[styles.gradeCircle, styles.gradeWrong, !hasFlipped && styles.gradeDisabled]}
          onPress={() => gradeCard(false)}
          disabled={!hasFlipped}
          activeOpacity={0.8}
        >
          <X size={ms(24)} color="#fff" weight="bold" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.gradeCircle, styles.gradeCorrect, !hasFlipped && styles.gradeDisabled]}
          onPress={() => gradeCard(true)}
          disabled={!hasFlipped}
          activeOpacity={0.8}
        >
          <Check size={ms(24)} color="#fff" weight="bold" />
        </TouchableOpacity>
      </View>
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

    // ── Card ──
    cardWrapper: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    cardContainer: {
      flex: 1,
      maxWidth: '92%',
      width: '100%',
      alignSelf: 'center',
    },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xxl,
      paddingTop: Spacing.xl,
      paddingBottom: Spacing.lg,
      paddingHorizontal: Spacing.lg,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 8,
    },
    cardFront: {
      // Default position (relative) — takes up space
    },
    cardBack: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    cardLabelRow: {
      marginBottom: Spacing.smd,
    },
    cardSideLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
    },
    cardLabelDivider: {
      height: 1,
      backgroundColor: colors.border,
    },
    cardScrollContent: {
      flexGrow: 1,
      alignItems: 'flex-start',
    },
    cardText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'left',
      lineHeight: ms(24, 0.3),
    },
    noAnswerText: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'left',
    },

    // ── Tap hint ──
    tapHintContainer: {
      height: sh(20),
      marginTop: Spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tapHint: {
      ...Typography.captionSmall,
      color: colors.gray,
      textAlign: 'center',
    },
    tapHintAbsolute: {
      position: 'absolute',
    },

    // ── Grading ──
    gradeRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      paddingBottom: bottomInset + Spacing.sm,
      gap: sw(40),
    },
    gradeCircle: {
      width: ms(56),
      height: ms(56),
      borderRadius: ms(28),
      alignItems: 'center',
      justifyContent: 'center',
    },
    gradeWrong: {
      backgroundColor: colors.red + '40',
    },
    gradeCorrect: {
      backgroundColor: colors.green + '40',
    },
    gradeDisabled: {
      opacity: 0.3,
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
      color: colors.primaryText,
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

    // ── Summary ──
    summaryContainer: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
      paddingBottom: bottomInset + Spacing.md,
    },
    summaryContent: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryTitle: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    donutContainer: {
      width: DONUT_SIZE,
      height: DONUT_SIZE,
      marginBottom: Spacing.xl,
    },
    donutCenter: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donutPct: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    donutSubtext: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: -2,
    },
    statCardsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      width: '100%',
      marginBottom: Spacing.lg,
    },
    statCard: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.lg,
      gap: sw(4),
    },
    statCardLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
    },
    statCardValue: {
      ...Typography.h2,
      fontFamily: FontFamily.bold,
    },
    encouragementText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    doneButton: {
      backgroundColor: colors.accent,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.lg,
      alignItems: 'center',
      width: '100%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    doneButtonText: {
      ...Typography.bodyLead,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
    discardBtn: {
      alignItems: 'center',
      paddingVertical: Spacing.smd,
    },
    discardText: {
      ...Typography.captionSmall,
      color: colors.gray,
      textDecorationLine: 'underline' as const,
    },
  });
