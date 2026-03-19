import React, { useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  runOnJS,
  Extrapolation,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, SCREEN_WIDTH } from '@/src/constants/responsive';
import type { Flashcard } from '@/src/types/database';

// ── Constants ──
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;  // 25% — easier to trigger
const SWIPE_VELOCITY = 500;                    // lower = easier fling
const MAX_ROTATION = 12;                       // subtle like Quizlet
const CARD_OUT_X = SCREEN_WIDTH * 1.5;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function dynamicFontSize(length: number) {
  if (length <= 20) return { fontSize: ms(28, 0.3), lineHeight: ms(38, 0.3) };
  if (length <= 50) return { fontSize: ms(22, 0.3), lineHeight: ms(32, 0.3) };
  if (length <= 100) return { fontSize: ms(18, 0.3), lineHeight: ms(26, 0.3) };
  if (length <= 200) return { fontSize: ms(16, 0.3), lineHeight: ms(24, 0.3) };
  return { fontSize: ms(15, 0.3), lineHeight: ms(22, 0.3) };
}

interface SwipeableCardProps {
  card: Flashcard;
  nextCard: Flashcard | null;
  onSwipe: (correct: boolean) => void;
  cardOrientation: 'front' | 'back';
}

export function SwipeableCard({ card, nextCard, onSwipe, cardOrientation }: SwipeableCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const translateX = useSharedValue(0);
  const spin = useSharedValue(0);
  const hasFlipped = useSharedValue(false);
  const isAnimatingOut = useSharedValue(false);

  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, []);

  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    hasFlipped.value = true;
    spin.value = withTiming(spin.value === 0 ? 1 : 0, { duration: 350, easing: EASE_OUT });
  }, []);

  const handleSwipeComplete = useCallback((correct: boolean) => {
    onSwipe(correct);
  }, [onSwipe]);

  // ── Pan gesture — lower thresholds for easier swiping ──
  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])   // activate after just 10px (was 15)
    .failOffsetY([-20, 20])     // more tolerant of vertical wobble (was 15)
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value) return;

      const committed =
        Math.abs(e.translationX) > SWIPE_THRESHOLD ||
        Math.abs(e.velocityX) > SWIPE_VELOCITY;

      if (!committed || !hasFlipped.value) {
        translateX.value = withSpring(0, { damping: 18, stiffness: 180 });
        return;
      }

      const dir = e.translationX > 0 ? 1 : -1;
      isAnimatingOut.value = true;

      // Animate card off screen — use timing for consistent speed
      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: 250, easing: EASE_OUT },
        () => { runOnJS(handleSwipeComplete)(dir === 1); }
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => { flipCard(); });
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Animated styles ──

  const cardAnimatedStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      translateX.value,
      [-SCREEN_WIDTH * 0.4, 0, SCREEN_WIDTH * 0.4],
      [-MAX_ROTATION, 0, MAX_ROTATION],
      Extrapolation.CLAMP
    );
    return {
      transform: [
        { translateX: translateX.value },
        { rotate: `${rotation}deg` },
      ],
    };
  });

  const frontFlipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(spin.value, [0, 1], [0, 180])}deg` }],
    backfaceVisibility: 'hidden' as const,
  }));

  const backFlipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(spin.value, [0, 1], [180, 360])}deg` }],
    backfaceVisibility: 'hidden' as const,
  }));

  // Quizlet-style border: thin, appears progressively
  const greenBorderStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(
      translateX.value, [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD], [0, 0.3, 0.9], Extrapolation.CLAMP
    )),
  }));

  const orangeBorderStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(
      translateX.value, [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0], [0.9, 0.3, 0], Extrapolation.CLAMP
    )),
  }));

  // "Know" / "Still Learning" labels
  const knowLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD * 0.7], [0, 0, 1], Extrapolation.CLAMP),
  }));

  const learningLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-SWIPE_THRESHOLD * 0.7, -SWIPE_THRESHOLD * 0.4, 0], [1, 0, 0], Extrapolation.CLAMP),
  }));

  // Hint text
  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
  }));

  // Next card: subtle scale + reveal as top card moves
  const nextCardStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      transform: [{ scale: interpolate(progress, [0, 1], [0.95, 1], Extrapolation.CLAMP) }],
      opacity: interpolate(progress, [0, 0.5, 1], [0.3, 0.5, 0.7], Extrapolation.CLAMP),
    };
  });

  // ── Content ──
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const showNoAnswer = !backContent.trim();

  return (
    <View style={styles.container}>
      {/* Next card — clean, no text, just shape like Quizlet */}
      {nextCard && (
        <Animated.View style={[styles.underCard, nextCardStyle]} />
      )}

      {/* Main card */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          {/* Green border */}
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.green }, greenBorderStyle]} />
          {/* Orange border */}
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.orange }, orangeBorderStyle]} />

          {/* "Know" label — positioned like Quizlet (overlapping card top-right) */}
          <Animated.View style={[styles.labelContainer, styles.labelRight, knowLabelStyle]}>
            <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          <Animated.View style={[styles.labelContainer, styles.labelLeft, learningLabelStyle]}>
            <Text style={[styles.labelText, { color: colors.orange }]}>Still Learning</Text>
          </Animated.View>

          {/* Front face */}
          <Animated.View style={[styles.card, frontFlipStyle]}>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              <Text style={[styles.cardText, dynamicFontSize(frontContent.length)]}>
                {frontContent}
              </Text>
            </ScrollView>
          </Animated.View>

          {/* Back face */}
          <Animated.View style={[styles.card, styles.cardBack, backFlipStyle]}>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              {showNoAnswer ? (
                <Text style={styles.noAnswerText}>No answer added</Text>
              ) : (
                <Text style={[styles.cardText, dynamicFontSize(backContent.length)]}>
                  {backContent}
                </Text>
              )}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      {/* Hints */}
      <View style={styles.hintRow}>
        <Animated.Text style={[styles.hint, styles.hintAbs, frontHintStyle]}>
          Tap card to reveal answer
        </Animated.Text>
        <Animated.Text style={[styles.hint, styles.hintAbs, backHintStyle]}>
          Swipe right for Know, left for Still Learning
        </Animated.Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.xs,
    },
    cardOuter: {
      flex: 1,
      width: '100%',
    },
    // Thin border like Quizlet (~1.5px)
    borderOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.xl,
      borderWidth: 1.5,
      zIndex: 10,
      pointerEvents: 'none',
    },
    // Labels float above the card, overlapping the top edge
    labelContainer: {
      position: 'absolute',
      top: -Spacing.xs,
      zIndex: 12,
      pointerEvents: 'none',
    },
    labelRight: {
      right: Spacing.lg,
    },
    labelLeft: {
      left: Spacing.lg,
    },
    labelText: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.extraBold,
    },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    cardBack: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
    },
    // Next card: plain shape, NO text — matches Quizlet
    underCard: {
      position: 'absolute',
      top: Spacing.sm,
      left: Spacing.sm,
      right: Spacing.sm,
      bottom: Spacing.sm,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.md,
    },
    cardText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'center',
    },
    noAnswerText: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'center',
    },
    hintRow: {
      height: sh(24),
      marginTop: Spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    hintAbs: {
      position: 'absolute',
    },
  });
