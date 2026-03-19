import React, { useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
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
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const SWIPE_VELOCITY = 600;
const MAX_ROTATION = 12;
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

  // ── Pan gesture ──
  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-20, 20])
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      // Only allow card movement if user has flipped the card
      if (!hasFlipped.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value) return;
      if (!hasFlipped.value) return;

      const dist = Math.abs(e.translationX);
      const vel = Math.abs(e.velocityX);

      // Commit swipe: either dragged far enough OR flicked fast enough
      const committed = dist > SWIPE_THRESHOLD || vel > SWIPE_VELOCITY;

      if (!committed) {
        // Spring back — critically: use overshootClamping to prevent rebound past 0
        translateX.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        return;
      }

      // Use velocity direction if distance is small (fling), otherwise use displacement direction
      const dir = vel > SWIPE_VELOCITY && dist < SWIPE_THRESHOLD
        ? (e.velocityX > 0 ? 1 : -1)
        : (e.translationX > 0 ? 1 : -1);

      isAnimatingOut.value = true;

      // Factor in velocity for exit speed — faster fling = faster exit
      const exitDuration = vel > 1000 ? 150 : 250;

      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: exitDuration, easing: EASE_OUT },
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

  // Border fades in with swipe distance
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

  const knowLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD * 0.7], [0, 0, 1], Extrapolation.CLAMP),
  }));

  const learningLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-SWIPE_THRESHOLD * 0.7, -SWIPE_THRESHOLD * 0.4, 0], [1, 0, 0], Extrapolation.CLAMP),
  }));

  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
  }));

  // Under card: hidden at rest, fades in + scales up as top card moves
  const nextCardStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, Math.abs(translateX.value) / SWIPE_THRESHOLD);
    return {
      transform: [{ scale: interpolate(progress, [0, 1], [0.93, 1], Extrapolation.CLAMP) }],
      opacity: interpolate(progress, [0, 0.15, 0.5, 1], [0, 0.15, 0.4, 0.6], Extrapolation.CLAMP),
    };
  });

  // ── Content ──
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const showNoAnswer = !backContent.trim();

  return (
    <View style={styles.container}>
      {/* Next card — plain shape, no text */}
      {nextCard && (
        <Animated.View style={[styles.underCard, nextCardStyle]} />
      )}

      {/* Main card — wrapped in overflow:hidden clip container */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          {/* Border overlays — INSIDE the card bounds via overflow:hidden on cardOuter */}
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.green }, greenBorderStyle]} />
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.orange }, orangeBorderStyle]} />

          {/* Labels — inside the card area */}
          <Animated.View style={[styles.labelPos, styles.labelRight, knowLabelStyle]}>
            <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          <Animated.View style={[styles.labelPos, styles.labelLeft, learningLabelStyle]}>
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

      {/* Hints — below card with breathing room, like Quizlet's bottom area */}
      <View style={styles.bottomArea}>
        <Animated.Text style={[styles.hint, styles.hintAbs, frontHintStyle]}>
          Tap the card to flip it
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
      overflow: 'hidden',       // CLIP border overlays to card bounds
      borderRadius: BorderRadius.xl,
    },
    borderOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.xl,
      borderWidth: 2,
      zIndex: 10,
      pointerEvents: 'none',
    },
    labelPos: {
      position: 'absolute',
      top: Spacing.xl,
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
    // Under card: starts invisible, revealed by swipe animation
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
    // Bottom area — like Quizlet's gap between card and undo/play buttons
    bottomArea: {
      height: sh(48),
      marginTop: Spacing.smd,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    hintAbs: {
      position: 'absolute',
    },
  });
