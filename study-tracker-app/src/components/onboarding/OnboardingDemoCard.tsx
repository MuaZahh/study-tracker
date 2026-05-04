import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '@/src/components/common/ThemeContext';
import {
  BorderRadius,
  FontFamily,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';
import { ms, SCREEN_WIDTH } from '@/src/constants/responsive';

// Single-card swipe primitive built specifically for the onboarding demo.
// Deliberately simpler than the production SwipeableCard: no deck, no stack,
// no summary path — parent remounts via `key` for each new card, so this
// component owns the full lifecycle of exactly one card and nothing else.

const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const SWIPE_VELOCITY = 600;
const CARD_OUT_X = SCREEN_WIDTH * 1.5;
const MAX_ROTATION_RAD = Math.PI / 20; // ~9°
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const FLIP_MS = 200;

function dynamicFontSize(length: number) {
  if (length <= 20) return { fontSize: ms(28, 0.3), lineHeight: ms(38, 0.3) };
  if (length <= 50) return { fontSize: ms(22, 0.3), lineHeight: ms(32, 0.3) };
  if (length <= 100) return { fontSize: ms(18, 0.3), lineHeight: ms(26, 0.3) };
  if (length <= 200) return { fontSize: ms(16, 0.3), lineHeight: ms(24, 0.3) };
  return { fontSize: ms(15, 0.3), lineHeight: ms(22, 0.3) };
}

export interface OnboardingDemoCardProps {
  readonly front: string;
  readonly back: string;
  readonly onResolved: (gotIt: boolean) => void;
}

export function OnboardingDemoCard({
  front,
  back,
  onResolved,
}: OnboardingDemoCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const spin = useSharedValue(0); // 0 → front, 1 → back
  const translateX = useSharedValue(0);
  const isAnimatingOut = useSharedValue(false);

  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, [translateX, spin]);

  const rotate = useDerivedValue(() =>
    interpolate(
      translateX.value,
      [-SCREEN_WIDTH / 3, 0, SCREEN_WIDTH / 3],
      [-MAX_ROTATION_RAD, 0, MAX_ROTATION_RAD],
      Extrapolation.CLAMP,
    ),
  );

  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    spin.value = withTiming(spin.value < 0.5 ? 1 : 0, {
      duration: FLIP_MS,
      easing: EASE_OUT,
    });
  }, [spin, isAnimatingOut]);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-20, 20])
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
    })
    .onFinalize((e) => {
      if (isAnimatingOut.value) return;

      const dist = Math.abs(e.translationX);
      const vel = Math.abs(e.velocityX);
      const committed = dist > SWIPE_THRESHOLD || vel > SWIPE_VELOCITY;

      if (!committed) {
        translateX.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        return;
      }

      const dir =
        vel > SWIPE_VELOCITY && dist < SWIPE_THRESHOLD
          ? Math.sign(e.velocityX)
          : Math.sign(e.translationX);

      isAnimatingOut.value = true;
      const exitMs = vel > 1000 ? 150 : 250;

      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: exitMs, easing: EASE_OUT },
        (finished) => {
          'worklet';
          if (!finished) return;
          runOnJS(onResolved)(dir > 0);
        },
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => {
    flipCard();
  });

  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { rotate: `${rotate.value}rad` },
    ],
  }));

  const backFaceStyle = useAnimatedStyle(() => ({ opacity: spin.value }));

  const greenBorderStyle = useAnimatedStyle(() => ({
    opacity: Math.max(
      0,
      interpolate(
        translateX.value,
        [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD],
        [0, 0.4, 1],
        Extrapolation.CLAMP,
      ),
    ),
  }));
  const orangeBorderStyle = useAnimatedStyle(() => ({
    opacity: Math.max(
      0,
      interpolate(
        translateX.value,
        [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0],
        [1, 0.4, 0],
        Extrapolation.CLAMP,
      ),
    ),
  }));

  const knowLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD * 0.7],
      [0, 0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  const learningLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD * 0.7, -SWIPE_THRESHOLD * 0.4, 0],
      [1, 0, 0],
      Extrapolation.CLAMP,
    ),
  }));

  return (
    <View style={styles.outer}>
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.card, cardStyle]}>
          {/* Directional borders — green right, orange left */}
          <Animated.View
            style={[styles.borderWrap, { borderColor: colors.green }, greenBorderStyle]}
            pointerEvents="none"
          />
          <Animated.View
            style={[styles.borderWrap, { borderColor: colors.orange }, orangeBorderStyle]}
            pointerEvents="none"
          />

          {/* Directional labels — "Know" / "Still learning" */}
          <Animated.View style={[styles.sideLabel, styles.labelRight, knowLabelStyle]} pointerEvents="none">
            <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          <Animated.View style={[styles.sideLabel, styles.labelLeft, learningLabelStyle]} pointerEvents="none">
            <Text style={[styles.labelText, { color: colors.orange }]}>Still learning</Text>
          </Animated.View>

          {/* Front face — always rendered, opacity driven by spin */}
          <View style={styles.face}>
            <Text
              style={[styles.cardText, dynamicFontSize(front.length)]}
              maxFontSizeMultiplier={1.4}
            >
              {front}
            </Text>
          </View>

          {/* Back face — overlays front, opacity interpolated from spin */}
          <Animated.View style={[styles.face, styles.backFace, backFaceStyle]}>
            <Text
              style={[styles.cardText, dynamicFontSize(back.length)]}
              maxFontSizeMultiplier={1.4}
            >
              {back}
            </Text>
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      <Text style={styles.hint}>Tap to flip</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outer: {
      flex: 1,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
    },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    face: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.lg,
      borderRadius: BorderRadius.xl,
      backgroundColor: colors.card,
    },
    backFace: {
      // Overlay on top of the front face; opacity animates in via spin.
    },
    cardText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'center',
    },
    borderWrap: {
      position: 'absolute',
      top: -3,
      left: -3,
      right: -3,
      bottom: -3,
      borderRadius: BorderRadius.xl + 3,
      borderWidth: 2,
      zIndex: 5,
    },
    sideLabel: {
      position: 'absolute',
      top: '42%',
      zIndex: 6,
    },
    labelRight: { right: Spacing.lg },
    labelLeft: { left: Spacing.lg },
    labelText: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.extraBold,
    },
    hint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
    },
  });
