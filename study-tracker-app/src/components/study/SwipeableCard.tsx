// src/components/study/SwipeableCard.tsx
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
import { ms, sw, sh, SCREEN_WIDTH } from '@/src/constants/responsive';
import type { Flashcard } from '@/src/types/database';

// ── Constants ──
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.3;      // 30% of screen to commit
const SWIPE_VELOCITY_THRESHOLD = 500;              // Fast fling commits regardless of position
const SWIPE_OUT_DURATION = 250;                    // ms to animate card off screen
const MAX_ROTATION = 18;                           // degrees at full swipe
const CARD_OUT_X = SCREEN_WIDTH * 1.2;            // off-screen X position

// Dynamic text size (ported from existing code)
function dynamicTextStyle(length: number) {
  if (length <= 30) return { fontSize: ms(24, 0.3), lineHeight: ms(32, 0.3) };
  if (length <= 80) return { fontSize: ms(20, 0.3), lineHeight: ms(28, 0.3) };
  if (length <= 140) return { fontSize: ms(17, 0.3), lineHeight: ms(25, 0.3) };
  return {};
}

interface SwipeableCardProps {
  card: Flashcard;
  nextCard: Flashcard | null;     // card underneath (stacked deck visual)
  onSwipe: (correct: boolean) => void;
  cardOrientation: 'front' | 'back'; // which side is shown first
}

export function SwipeableCard({ card, nextCard, onSwipe, cardOrientation }: SwipeableCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // ── Animation values ──
  const translateX = useSharedValue(0);
  const spin = useSharedValue(0); // 0 = front, 1 = back
  const hasFlipped = useSharedValue(false);
  const isAnimatingOut = useSharedValue(false);

  // ── Cleanup: cancel animations on unmount ──
  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, []);

  // ── Flip logic ──
  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    hasFlipped.value = true;
    spin.value = withSpring(spin.value === 0 ? 1 : 0, { damping: 70, stiffness: 400 });
  }, []);

  // ── Handle swipe completion ──
  const handleSwipeComplete = useCallback((correct: boolean) => {
    onSwipe(correct);
  }, [onSwipe]);

  // ── Pan gesture ──
  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])  // Only activate after 15px horizontal movement (prevents conflict with tap)
    .failOffsetY([-10, 10])    // Fail if vertical movement detected first
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value) return;

      const shouldSwipe =
        Math.abs(e.translationX) > SWIPE_THRESHOLD ||
        Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

      if (!shouldSwipe || !hasFlipped.value) {
        // Spring back
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
        return;
      }

      const direction = e.translationX > 0 ? 1 : -1; // 1 = right (know), -1 = left (learning)
      isAnimatingOut.value = true;

      translateX.value = withTiming(
        direction * CARD_OUT_X,
        { duration: SWIPE_OUT_DURATION, easing: Easing.bezier(0.23, 1, 0.32, 1) },
        () => {
          runOnJS(handleSwipeComplete)(direction === 1);
        }
      );
    });

  // ── Tap gesture (for flipping) ──
  const tapGesture = Gesture.Tap().onEnd(() => {
    flipCard();
  });

  // Exclusive: pan has priority (activates after 15px horizontal movement).
  // If pan stays undecided (tap-like touch), falls through to tap gesture.
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Animated styles ──

  // Main card: translateX + rotation
  const cardAnimatedStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      translateX.value,
      [-SCREEN_WIDTH * 0.5, 0, SCREEN_WIDTH * 0.5],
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

  // Front face 3D flip
  const frontFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Back face 3D flip
  const backFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Separate border overlays for smooth direction transitions
  const greenBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD],
      [0, 0.3, 0.8],
      Extrapolation.CLAMP
    );
    return {
      borderWidth: 3,
      borderColor: colors.green,
      opacity: Math.max(0, opacity),
    };
  });

  const orangeBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0],
      [0.8, 0.3, 0],
      Extrapolation.CLAMP
    );
    return {
      borderWidth: 3,
      borderColor: colors.orange,
      opacity: Math.max(0, opacity),
    };
  });

  // Direction label ("Know" / "Still Learning")
  const knowLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD * 0.6],
      [0, 0, 1],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const learningLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD * 0.6, -SWIPE_THRESHOLD * 0.3, 0],
      [1, 0, 0],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  // Hint text (tap to flip)
  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
  }));

  // Next card underneath (static, slightly scaled down)
  const nextCardStyle = useAnimatedStyle(() => {
    const scale = interpolate(
      Math.abs(translateX.value),
      [0, SWIPE_THRESHOLD],
      [0.95, 1],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale }] };
  });

  // ── Determine which content shows on front vs back ──
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const frontLabel = cardOrientation === 'front' ? 'FRONT' : 'BACK';
  const backLabel = cardOrientation === 'front' ? 'BACK' : 'FRONT';
  const showNoAnswer = !backContent.trim();

  return (
    <View style={styles.container}>
      {/* Next card (underneath, non-interactive) */}
      {nextCard && (
        <Animated.View style={[styles.card, styles.nextCard, nextCardStyle]}>
          <View style={styles.cardLabelRow}>
            <Text style={styles.cardSideLabel}>{frontLabel}</Text>
            <View style={styles.cardLabelDivider} />
          </View>
          <Text
            style={[styles.cardText, dynamicTextStyle(
              cardOrientation === 'front' ? nextCard.front.length : (nextCard.back || '').length
            )]}
            numberOfLines={3}
          >
            {cardOrientation === 'front' ? nextCard.front : (nextCard.back || nextCard.front)}
          </Text>
        </Animated.View>
      )}

      {/* Main card (swipeable + flippable) */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          {/* Colored border overlays (separate for smooth direction transitions) */}
          <Animated.View style={[styles.borderOverlay, greenBorderStyle]} />
          <Animated.View style={[styles.borderOverlay, orangeBorderStyle]} />

          {/* Direction labels */}
          <Animated.View style={[styles.directionLabel, styles.directionLabelRight, knowLabelStyle]}>
            <Text style={[styles.directionLabelText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          <Animated.View style={[styles.directionLabel, styles.directionLabelLeft, learningLabelStyle]}>
            <Text style={[styles.directionLabelText, { color: colors.orange }]}>Still Learning</Text>
          </Animated.View>

          {/* Front face */}
          <Animated.View style={[styles.card, styles.cardFront, frontFlipStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>{frontLabel}</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView
              contentContainerStyle={styles.cardScrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              <Text style={[styles.cardText, dynamicTextStyle(frontContent.length)]}>{frontContent}</Text>
            </ScrollView>
          </Animated.View>

          {/* Back face */}
          <Animated.View style={[styles.card, styles.cardBack, backFlipStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>{backLabel}</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView
              contentContainerStyle={styles.cardScrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              {showNoAnswer ? (
                <Text style={styles.noAnswerText}>No answer added</Text>
              ) : (
                <Text style={[styles.cardText, dynamicTextStyle(backContent.length)]}>{backContent}</Text>
              )}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      {/* Tap hints */}
      <View style={styles.tapHintContainer}>
        <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, frontHintStyle]}>
          Tap card to reveal answer
        </Animated.Text>
        <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, backHintStyle]}>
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
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    cardOuter: {
      flex: 1,
      maxWidth: '92%',
      width: '100%',
      alignSelf: 'center',
    },
    borderOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.xxl,
      zIndex: 10,
      pointerEvents: 'none',
    },
    directionLabel: {
      position: 'absolute',
      top: Spacing.xl,
      zIndex: 11,
      pointerEvents: 'none',
    },
    directionLabelRight: {
      right: Spacing.lg,
    },
    directionLabelLeft: {
      left: Spacing.lg,
    },
    directionLabelText: {
      ...Typography.h2,
      fontFamily: FontFamily.extraBold,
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
    cardFront: {},
    cardBack: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    nextCard: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      maxWidth: '92%',
      alignSelf: 'center',
      opacity: 0.6,
    },
    cardLabelRow: {
      marginBottom: Spacing.smd,
    },
    cardSideLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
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
    tapHintContainer: {
      height: sh(20),
      marginTop: Spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tapHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    tapHintAbsolute: {
      position: 'absolute',
    },
  });
