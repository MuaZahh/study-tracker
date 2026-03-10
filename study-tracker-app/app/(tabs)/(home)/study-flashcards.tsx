import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, interpolate, cancelAnimation } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Cards, X, Check } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Flashcard } from '@/src/types/database';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';

// ── Constants ─────────────────────────────────────────────────────────────────

const RED = '#EF4444';
const GREEN = '#22C55E';
const RED_DIM = 'rgba(239, 68, 68, 0.20)';
const GREEN_DIM = 'rgba(34, 197, 94, 0.20)';

// ── Types ──────────────────────────────────────────────────────────────────

interface Grade {
  id: string;
  confidence: 0 | 1 | 2;
  times_studied: number;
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
        progressAnim.value = 1 / shuffled.length; // initial progress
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
      const grade: Grade = {
        id: card.id,
        confidence: correct ? 2 : 1,
        times_studied: newTimesStudied,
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
      progressAnim.value = withTiming((nextIndex + 1) / deckRef.current.length, { duration: 300 });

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

  const summaryStats = useCallback(() => {
    const total = studiedCountRef.current;
    const uniqueGrades = gradesRef.current;
    const correct = uniqueGrades.filter((g) => g.confidence === 2).length;
    const weak = uniqueGrades.filter((g) => g.confidence === 1).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { total, correct, weak, pct };
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={colors.accent} />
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
            <ArrowLeft size={ms(18)} color={colors.accentText} />
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Summary screen ────────────────────────────────────────────────────

  if (finished) {
    const { total, correct, weak, pct } = summaryStats();
    const encouragement = pct >= 80
      ? 'Great job! Keep it up!'
      : pct >= 50
        ? 'Good progress. Review the weak cards again soon.'
        : 'Keep practising — you\'ll get there!';
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.summaryContainer}>
          <Cards size={ms(56)} color={colors.accent} weight="fill" />
          <Text style={styles.summaryTitle}>Session Complete</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{total}</Text>
              <Text style={styles.statLabel}>Total</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: GREEN }]}>{correct}</Text>
              <Text style={styles.statLabel}>Know</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: RED }]}>{weak}</Text>
              <Text style={styles.statLabel}>Still Learning</Text>
            </View>
          </View>

          <Text style={styles.pctText}>{pct}% correct</Text>
          <Text style={styles.encouragement}>{encouragement}</Text>

          <TouchableOpacity
            style={styles.doneButton}
            onPress={handleDone}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={styles.doneButtonText}>Done</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={goBack} style={{ marginTop: Spacing.sm }}>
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
          <ArrowLeft size={ms(22)} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.progressLabel}>
            {currentIndex + 1} / {deck.length}
          </Text>
          <View style={styles.pillRow}>
            <View style={styles.pillOrange}>
              <Text style={styles.pillOrangeText}>{learningCount}</Text>
              <Text style={styles.pillOrangeLabel}>Didn't get it</Text>
            </View>
            <View style={styles.pillGreen}>
              <Text style={styles.pillGreenText}>{knowCount}</Text>
              <Text style={styles.pillGreenLabel}>Know</Text>
            </View>
          </View>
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
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false}>
              <Text style={styles.cardText}>{card.front}</Text>
            </ScrollView>
          </Animated.View>

          {/* Back face */}
          <Animated.View style={[styles.card, styles.cardBack, backAnimatedStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>BACK</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false}>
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
          style={[styles.gradeButton, styles.gradeWrong, !hasFlipped && styles.gradeDisabled]}
          onPress={() => gradeCard(false)}
          disabled={!hasFlipped}
          activeOpacity={0.8}
        >
          <X size={ms(20)} color="#FFFFFF" weight="bold" />
          <Text style={styles.gradeButtonText}>Didn't get it</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.gradeButton, styles.gradeCorrect, !hasFlipped && styles.gradeDisabled]}
          onPress={() => gradeCard(true)}
          disabled={!hasFlipped}
          activeOpacity={0.8}
        >
          <Check size={ms(20)} color="#FFFFFF" weight="bold" />
          <Text style={styles.gradeButtonText}>Know</Text>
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
    pillRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      marginTop: Spacing.xs,
    },
    pillOrange: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: RED_DIM,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
      borderRadius: BorderRadius.full,
      gap: 4,
    },
    pillOrangeText: {
      ...Typography.captionSmall,
      color: RED,
      fontFamily: FontFamily.bold,
    },
    pillOrangeLabel: {
      ...Typography.captionSmall,
      color: RED,
    },
    pillGreen: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: GREEN_DIM,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
      borderRadius: BorderRadius.full,
      gap: 4,
    },
    pillGreenText: {
      ...Typography.captionSmall,
      color: GREEN,
      fontFamily: FontFamily.bold,
    },
    pillGreenLabel: {
      ...Typography.captionSmall,
      color: GREEN,
    },

    // ── Progress bar ──
    progressBarTrack: {
      height: 4,
      backgroundColor: colors.track,
      marginHorizontal: Spacing.md,
      marginTop: Spacing.smd,
      borderRadius: 2,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: colors.accent,
      borderRadius: 2,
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
      lineHeight: 24,
    },
    noAnswerText: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'left',
    },

    // ── Tap hint ──
    tapHintContainer: {
      height: 20,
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
      paddingHorizontal: Spacing.md,
      paddingBottom: bottomInset + 12,
      gap: Spacing.smd,
    },
    gradeButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.lg,
      gap: Spacing.xs,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    gradeWrong: {
      backgroundColor: RED,
    },
    gradeCorrect: {
      backgroundColor: GREEN,
    },
    gradeDisabled: {
      opacity: 0.4,
    },
    gradeButtonText: {
      ...Typography.bodyLead,
      color: '#FFFFFF',
    },

    // ── Empty state ──
    emptyContainer: {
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
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    emptyText: {
      ...Typography.body,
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
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.lg,
      padding: Spacing.xl,
    },
    summaryTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    statsRow: {
      flexDirection: 'row',
      gap: Spacing.xl,
      marginTop: Spacing.md,
    },
    statBox: {
      alignItems: 'center',
      gap: Spacing.xs,
    },
    statValue: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    statLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    pctText: {
      ...Typography.bodyLead,
      color: colors.accent,
    },
    encouragement: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    doneButton: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.xl,
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.lg,
      marginTop: Spacing.md,
      minWidth: ms(120),
      alignItems: 'center',
    },
    doneButtonText: {
      ...Typography.bodyLead,
      color: colors.accentText,
    },
    discardText: {
      ...Typography.captionSmall,
      color: colors.gray,
      textDecorationLine: 'underline' as const,
    },
  });
