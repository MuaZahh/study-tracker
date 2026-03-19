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

// Under card animation:
// - Starts at scale 0.92 → grows to 1.0 as top card moves
// - Text starts transparent → fades in
// - By the time top card exits, under card is at full size with visible text
// - On remount (key change), new card appears at full size = seamless transition
const UNDER_SCALE_START = 0.92;
const UNDER_SCALE_END = 1.0;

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

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-20, 20])
    .onUpdate((e) => {
      if (isAnimatingOut.value || !hasFlipped.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value || !hasFlipped.value) return;

      const dist = Math.abs(e.translationX);
      const vel = Math.abs(e.velocityX);
      const committed = dist > SWIPE_THRESHOLD || vel > SWIPE_VELOCITY;

      if (!committed) {
        translateX.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        return;
      }

      const dir = vel > SWIPE_VELOCITY && dist < SWIPE_THRESHOLD
        ? (e.velocityX > 0 ? 1 : -1)
        : (e.translationX > 0 ? 1 : -1);

      isAnimatingOut.value = true;
      const exitDuration = vel > 1000 ? 150 : 250;

      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: exitDuration, easing: EASE_OUT },
        () => { runOnJS(handleSwipeComplete)(dir === 1); }
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => { flipCard(); });
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Top card animated styles ──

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

  // ── Under card: scale + opacity + text fade ──
  // Progress goes from 0 (at rest) to 1 (at swipe threshold) and beyond
  const underCardStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      transform: [{
        scale: interpolate(progress, [0, 1, 2], [UNDER_SCALE_START, UNDER_SCALE_END, UNDER_SCALE_END], Extrapolation.CLAMP),
      }],
      opacity: interpolate(progress, [0, 0.2, 0.6, 1], [0, 0.3, 0.7, 1], Extrapolation.CLAMP),
    };
  });

  // Under card text fades in slightly after the card itself appears
  const underTextStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.3, 0.7, 1], [0, 0, 0.5, 1], Extrapolation.CLAMP),
    };
  });

  // ── Hint logic: "Tap to flip" before first flip, directions after ──
  const tapHintStyle = useAnimatedStyle(() => {
    if (hasFlipped.value) return { opacity: 0 };
    return { opacity: 1 };
  });
  const directionHintStyle = useAnimatedStyle(() => {
    if (!hasFlipped.value) return { opacity: 0 };
    return { opacity: 1 };
  });

  // ── Content ──
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const showNoAnswer = !backContent.trim();

  const nextCardContent = nextCard
    ? (cardOrientation === 'front' ? nextCard.front : (nextCard.back || nextCard.front))
    : '';

  return (
    <View style={styles.container}>
      {/* Under card — starts small + invisible, grows + fades in with swipe */}
      {nextCard && (
        <Animated.View style={[styles.card, styles.underCard, underCardStyle]}>
          <Animated.View style={[styles.underTextWrap, underTextStyle]}>
            <Text
              style={[styles.cardText, dynamicFontSize(nextCardContent.length)]}
              numberOfLines={4}
            >
              {nextCardContent}
            </Text>
          </Animated.View>
        </Animated.View>
      )}

      {/* Main card — swipeable + flippable */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.green }, greenBorderStyle]} />
          <Animated.View style={[styles.borderOverlay, { borderColor: colors.orange }, orangeBorderStyle]} />

          <Animated.View style={[styles.labelPos, styles.labelBottomLeft, learningLabelStyle]}>
            <Text style={[styles.labelText, { color: colors.orange }]}>Still learning</Text>
          </Animated.View>
          <Animated.View style={[styles.labelPos, styles.labelBottomRight, knowLabelStyle]}>
            <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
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

      {/* Bottom hints */}
      <View style={styles.bottomArea}>
        <Animated.View style={[styles.hintAbs, tapHintStyle]}>
          <Text style={styles.hint}>Tap the card to flip it</Text>
        </Animated.View>
        <Animated.View style={[styles.hintAbs, styles.hintRow, directionHintStyle]}>
          <Text style={[styles.hintDirection, { color: colors.orange }]}>← Still learning</Text>
          <Text style={[styles.hintDirection, { color: colors.green }]}>Know →</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.xs,
    },
    cardOuter: {
      flex: 1,
      width: '100%',
      overflow: 'hidden',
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
      zIndex: 12,
      pointerEvents: 'none',
    },
    labelBottomLeft: {
      bottom: Spacing.xl + Spacing.md,
      left: Spacing.lg,
    },
    labelBottomRight: {
      bottom: Spacing.xl + Spacing.md,
      right: Spacing.lg,
    },
    labelText: {
      fontSize: ms(22, 0.3),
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
    // Under card: same position as main card, starts scaled down
    underCard: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
    },
    underTextWrap: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.md,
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
    bottomArea: {
      height: sh(40),
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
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
    hintRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      width: '100%',
      paddingHorizontal: Spacing.lg,
    },
    hintDirection: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
    },
  });
