import React, { useCallback, useMemo, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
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

const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const SWIPE_VELOCITY = 600;
const MAX_ROTATION = 12;
const CARD_OUT_X = SCREEN_WIDTH * 1.5;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const UNDER_SCALE = 0.88; // starts noticeably smaller so growth is visible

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

  // Track previous card ID to detect card changes without remounting
  const prevCardId = useRef(card.id);

  // Top card visibility — hidden during transition to prevent old-text flash
  const topOpacity = useSharedValue(1);

  // When card prop changes (parent advanced to next card):
  // Hide top card, reset state, wait one frame for React to update text, then fade in
  React.useEffect(() => {
    if (card.id !== prevCardId.current) {
      prevCardId.current = card.id;

      // 1. Hide top card and reset position
      cancelAnimation(translateX);
      cancelAnimation(spin);
      cancelAnimation(topOpacity);
      topOpacity.value = 0;
      translateX.value = 0;
      spin.value = 0;
      hasFlipped.value = false;
      isAnimatingOut.value = false;

      // 2. Delay fade-in by 2 frames (~32ms) so React has re-rendered
      //    with the new card text before we make the card visible
      topOpacity.value = withDelay(32, withTiming(1, { duration: 200, easing: EASE_OUT }));
    }
  }, [card.id]);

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
      if (!(dist > SWIPE_THRESHOLD || vel > SWIPE_VELOCITY)) {
        translateX.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        return;
      }
      const dir = vel > SWIPE_VELOCITY && dist < SWIPE_THRESHOLD
        ? (e.velocityX > 0 ? 1 : -1) : (e.translationX > 0 ? 1 : -1);
      isAnimatingOut.value = true;
      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: vel > 1000 ? 150 : 250, easing: EASE_OUT },
        () => { runOnJS(handleSwipeComplete)(dir === 1); }
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => { flipCard(); });
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Top card — includes opacity to prevent flash during transition ──
  const topStyle = useAnimatedStyle(() => ({
    opacity: topOpacity.value,
    transform: [
      { translateX: translateX.value },
      { rotate: `${interpolate(translateX.value, [-SCREEN_WIDTH * 0.4, 0, SCREEN_WIDTH * 0.4], [-MAX_ROTATION, 0, MAX_ROTATION], Extrapolation.CLAMP)}deg` },
    ],
  }));

  const frontFlip = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(spin.value, [0, 1], [0, 180])}deg` }],
    backfaceVisibility: 'hidden' as const,
  }));
  const backFlip = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(spin.value, [0, 1], [180, 360])}deg` }],
    backfaceVisibility: 'hidden' as const,
  }));

  const greenBorder = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD], [0, 0.4, 1], Extrapolation.CLAMP)),
  }));
  const orangeBorder = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(translateX.value, [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0], [1, 0.4, 0], Extrapolation.CLAMP)),
  }));

  const knowLabel = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD * 0.7], [0, 0, 1], Extrapolation.CLAMP),
  }));
  const learnLabel = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-SWIPE_THRESHOLD * 0.7, -SWIPE_THRESHOLD * 0.4, 0], [1, 0, 0], Extrapolation.CLAMP),
  }));

  // ── Under card: clearly visible, grows from 0.88 → 1.0 ──
  const underCardStyle = useAnimatedStyle(() => {
    const p = Math.min(1.5, Math.abs(translateX.value) / SWIPE_THRESHOLD);
    return {
      transform: [{ scale: interpolate(p, [0, 1], [UNDER_SCALE, 1], Extrapolation.CLAMP) }],
      // Always somewhat visible so you can see it behind the top card
      opacity: interpolate(p, [0, 0.05, 0.3, 1], [0.25, 0.4, 0.75, 1], Extrapolation.CLAMP),
    };
  });
  const underTextStyle = useAnimatedStyle(() => {
    const p = Math.min(1.5, Math.abs(translateX.value) / SWIPE_THRESHOLD);
    return {
      opacity: interpolate(p, [0, 0.05, 0.3, 1], [0.15, 0.3, 0.7, 1], Extrapolation.CLAMP),
    };
  });

  // Hints
  const tapHint = useAnimatedStyle(() => (hasFlipped.value ? { opacity: 0 } : { opacity: 1 }));
  const dirHint = useAnimatedStyle(() => (hasFlipped.value ? { opacity: 1 } : { opacity: 0 }));

  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const nextContent = nextCard
    ? (cardOrientation === 'front' ? nextCard.front : (nextCard.back || nextCard.front))
    : '';

  return (
    <View style={styles.outer}>
      <View style={styles.cardArea}>
        {/* Under card — starts small with text, grows to full size */}
        {nextCard && (
          <Animated.View style={[styles.face, styles.underPos, underCardStyle]}>
            <Animated.View style={[styles.underTextWrap, underTextStyle]}>
              <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                <Text style={[styles.cardText, dynamicFontSize(nextContent.length)]}>
                  {nextContent}
                </Text>
              </ScrollView>
            </Animated.View>
          </Animated.View>
        )}

        {/* Main card */}
        <GestureDetector gesture={composedGesture}>
          <Animated.View style={[StyleSheet.absoluteFill, topStyle]}>
            <Animated.View style={[styles.borderWrap, { borderColor: colors.green }, greenBorder]} />
            <Animated.View style={[styles.borderWrap, { borderColor: colors.orange }, orangeBorder]} />

            <Animated.View style={[styles.sideLabel, styles.labelRight, knowLabel]}>
              <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
            </Animated.View>
            <Animated.View style={[styles.sideLabel, styles.labelLeft, learnLabel]}>
              <Text style={[styles.labelText, { color: colors.orange }]}>Still learning</Text>
            </Animated.View>

            <Animated.View style={[styles.face, frontFlip]}>
              <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                <Text style={[styles.cardText, dynamicFontSize(frontContent.length)]}>{frontContent}</Text>
              </ScrollView>
            </Animated.View>

            <Animated.View style={[styles.face, styles.faceBack, backFlip]}>
              <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                {!backContent.trim()
                  ? <Text style={styles.noAnswer}>No answer added</Text>
                  : <Text style={[styles.cardText, dynamicFontSize(backContent.length)]}>{backContent}</Text>}
              </ScrollView>
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>

      {/* Bottom hints */}
      <View style={styles.bottom}>
        <Animated.View style={[styles.hintCenter, tapHint]}>
          <Text style={styles.hintText}>Tap the card to flip it</Text>
        </Animated.View>
        <Animated.View style={[styles.hintCenter, styles.hintSpread, dirHint]}>
          <Text style={[styles.dirText, { color: colors.orange }]}>← Still learning</Text>
          <Text style={[styles.dirText, { color: colors.green }]}>Know →</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outer: { flex: 1, paddingHorizontal: Spacing.md },
    cardArea: { flex: 1 },

    face: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    faceBack: {},
    underPos: { zIndex: -1 },
    underTextWrap: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },

    borderWrap: {
      position: 'absolute',
      top: -3, left: -3, right: -3, bottom: -3,
      borderRadius: BorderRadius.xl + 3,
      borderWidth: 2,
      zIndex: 5,
      pointerEvents: 'none',
    },

    sideLabel: {
      position: 'absolute',
      top: '42%',
      zIndex: 6,
      pointerEvents: 'none',
    },
    labelRight: { right: Spacing.lg },
    labelLeft: { left: Spacing.lg },
    labelText: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.extraBold,
    },

    scroll: {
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
    noAnswer: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'center',
    },

    bottom: {
      height: sh(36),
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
    },
    hintCenter: {
      position: 'absolute',
      left: 0, right: 0,
      alignItems: 'center',
    },
    hintText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    hintSpread: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
    },
    dirText: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
    },
  });
