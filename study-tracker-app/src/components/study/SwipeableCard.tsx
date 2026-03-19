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
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.3;
const SWIPE_VELOCITY_THRESHOLD = 800;
const SWIPE_OUT_DURATION = 300;
const MAX_ROTATION = 15; // degrees — matches Quizlet's subtle rotation
const CARD_OUT_X = SCREEN_WIDTH * 1.3;
const ROTATION_INPUT = [-SCREEN_WIDTH / 3, 0, SCREEN_WIDTH / 3]; // from rn-swiper-list pattern
const ROTATION_OUTPUT = [-MAX_ROTATION, 0, MAX_ROTATION];

// Smooth ease-out curve
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

// Dynamic text size — larger for short text, smaller for long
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

  // ── Animation values ──
  const translateX = useSharedValue(0);
  const spin = useSharedValue(0); // 0 = front, 1 = back
  const hasFlipped = useSharedValue(false);
  const isAnimatingOut = useSharedValue(false);

  // Cancel animations on unmount
  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, []);

  // ── Flip logic — use withTiming for smoother flip (per Reanimated docs) ──
  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    hasFlipped.value = true;
    const target = spin.value === 0 ? 1 : 0;
    spin.value = withTiming(target, { duration: 400, easing: EASE_OUT });
  }, []);

  const handleSwipeComplete = useCallback((correct: boolean) => {
    onSwipe(correct);
  }, [onSwipe]);

  // ── Pan gesture ──
  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-15, 15])
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value) return;

      const committed =
        Math.abs(e.translationX) > SWIPE_THRESHOLD ||
        Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

      if (!committed || !hasFlipped.value) {
        // Spring back with natural feel
        translateX.value = withSpring(0, {
          damping: 15,
          stiffness: 150,
          mass: 0.8,
        });
        return;
      }

      const dir = e.translationX > 0 ? 1 : -1;
      isAnimatingOut.value = true;

      // Use spring for exit — feels more natural than linear timing
      translateX.value = withSpring(
        dir * CARD_OUT_X,
        { damping: 20, stiffness: 120, mass: 0.5, overshootClamping: true },
        () => {
          runOnJS(handleSwipeComplete)(dir === 1);
        }
      );
    });

  // ── Tap gesture ──
  const tapGesture = Gesture.Tap().onEnd(() => {
    flipCard();
  });

  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Animated styles ──

  // Card: translateX + rotation (rotation anchored from touch point feel)
  const cardAnimatedStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      translateX.value,
      ROTATION_INPUT,
      ROTATION_OUTPUT,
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
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Back face 3D flip
  const backFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Green border — fades in when swiping right
  const greenBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD],
      [0, 0.4, 1],
      Extrapolation.CLAMP
    );
    return { opacity: Math.max(0, opacity) };
  });

  // Orange border — fades in when swiping left
  const orangeBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.4, 0],
      [1, 0.4, 0],
      Extrapolation.CLAMP
    );
    return { opacity: Math.max(0, opacity) };
  });

  // "Know" label
  const knowLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.5, SWIPE_THRESHOLD * 0.8],
      [0, 0, 1],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  // "Still Learning" label
  const learningLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD * 0.8, -SWIPE_THRESHOLD * 0.5, 0],
      [1, 0, 0],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  // Hint text synced with flip
  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
  }));

  // Next card underneath — scales up as top card moves
  const nextCardStyle = useAnimatedStyle(() => {
    const scale = interpolate(
      Math.abs(translateX.value),
      [0, SWIPE_THRESHOLD],
      [0.92, 0.98],
      Extrapolation.CLAMP
    );
    const opacity = interpolate(
      Math.abs(translateX.value),
      [0, SWIPE_THRESHOLD * 0.5],
      [0.4, 0.7],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale }], opacity };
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
      {/* Next card underneath — non-interactive */}
      {nextCard && (
        <Animated.View style={[styles.card, styles.nextCard, nextCardStyle]}>
          <View style={styles.cardContent}>
            <Text
              style={[styles.cardText, dynamicFontSize(nextCardContent.length)]}
              numberOfLines={3}
            >
              {nextCardContent}
            </Text>
          </View>
        </Animated.View>
      )}

      {/* Main card */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          {/* Green border overlay */}
          <Animated.View style={[styles.borderOverlay, styles.greenBorder, greenBorderStyle]} />
          {/* Orange border overlay */}
          <Animated.View style={[styles.borderOverlay, styles.orangeBorder, orangeBorderStyle]} />

          {/* "Know" label — top right, like Quizlet */}
          <Animated.View style={[styles.directionLabel, styles.labelRight, knowLabelStyle]}>
            <Text style={[styles.directionText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          {/* "Still Learning" label — top left */}
          <Animated.View style={[styles.directionLabel, styles.labelLeft, learningLabelStyle]}>
            <Text style={[styles.directionText, { color: colors.orange }]}>Still Learning</Text>
          </Animated.View>

          {/* Front face */}
          <Animated.View style={[styles.card, styles.cardFront, frontFlipStyle]}>
            <ScrollView
              contentContainerStyle={styles.cardScrollContent}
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
              contentContainerStyle={styles.cardScrollContent}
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

      {/* Tap hints */}
      <View style={styles.hintContainer}>
        <Animated.Text style={[styles.hint, styles.hintAbsolute, frontHintStyle]}>
          Tap card to reveal answer
        </Animated.Text>
        <Animated.Text style={[styles.hint, styles.hintAbsolute, backHintStyle]}>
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
    borderOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.xl,
      borderWidth: 2.5,
      zIndex: 10,
      pointerEvents: 'none',
    },
    greenBorder: {
      borderColor: colors.green,
    },
    orangeBorder: {
      borderColor: colors.orange,
    },
    directionLabel: {
      position: 'absolute',
      zIndex: 11,
      pointerEvents: 'none',
    },
    labelRight: {
      top: Spacing.lg,
      right: Spacing.lg,
    },
    labelLeft: {
      top: Spacing.lg,
      left: Spacing.lg,
    },
    directionText: {
      ...Typography.h2,
      fontFamily: FontFamily.extraBold,
    },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    cardFront: {},
    cardBack: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
    },
    nextCard: {
      position: 'absolute',
      top: Spacing.sm,
      left: Spacing.xs,
      right: Spacing.xs,
      bottom: Spacing.sm,
    },
    cardContent: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    cardScrollContent: {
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
    hintContainer: {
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
    hintAbsolute: {
      position: 'absolute',
    },
  });
