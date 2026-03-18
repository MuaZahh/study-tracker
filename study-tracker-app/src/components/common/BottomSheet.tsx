import React, { useEffect, useCallback } from 'react';
import { View, Modal, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  runOnJS,
  interpolate,
  Extrapolation,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BorderRadius, Spacing } from '@/src/constants/theme';
import { sw, sh, SCREEN_HEIGHT } from '@/src/constants/responsive';

// ── Thresholds ──────────────────────────────────────────────────────────────
const FLING_VELOCITY = 800;            // Fast fling → always dismiss
const VELOCITY_THRESHOLD = 300;        // Moderate fling + position → dismiss
const POSITION_THRESHOLD_RATIO = 0.25; // 25% dragged + moderate velocity → dismiss
const HALFWAY_RATIO = 0.4;            // Past 40% → dismiss regardless of velocity

// ── Named easing curves (Emil Kowalski design engineering) ───────────────
const EASE_OUT_STRONG = Easing.bezier(0.23, 1, 0.32, 1);  // Strong ease-out for dismissals
const EASE_DRAWER = Easing.bezier(0.32, 0.72, 0, 1);      // iOS drawer entrance curve

// ── Asymmetric timing: dismiss is always faster than open ────────────────
const SPRING_SNAP_BACK = { duration: 400, dampingRatio: 0.9 };

const OVERLAY_COLOR = 'rgba(0,0,0,0.6)';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  paddingBottom?: number;
  /** When false, overlay tap and swipe-to-dismiss are disabled */
  dismissable?: boolean;
}

export function BottomSheet({ visible, onClose, children, paddingBottom, dismissable = true }: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const translateY = useSharedValue(SCREEN_HEIGHT);
  const overlayOpacity = useSharedValue(0);
  const context = useSharedValue(0);

  const resolvedPaddingBottom =
    paddingBottom ?? Math.max(Spacing.md, insets.bottom + Spacing.md);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  // Animate in when visibility changes to true
  useEffect(() => {
    if (visible) {
      translateY.value = SCREEN_HEIGHT;
      overlayOpacity.value = 0;
      requestAnimationFrame(() => {
        translateY.value = withTiming(0, { duration: 350, easing: EASE_DRAWER });
        overlayOpacity.value = withTiming(1, { duration: 200 });
      });
    }

    return () => {
      cancelAnimation(translateY);
      cancelAnimation(overlayOpacity);
    };
  }, [visible, translateY, overlayOpacity]);

  // Pan gesture for swipe-to-dismiss (disabled when not dismissable)
  const panGesture = Gesture.Pan()
    .enabled(dismissable)
    .onStart(() => {
      context.value = translateY.value;
    })
    .onUpdate((event) => {
      const raw = context.value + event.translationY;
      // Rubber-band resistance for upward overscroll (30% of finger distance)
      if (raw < 0) {
        translateY.value = raw * 0.3;
      } else {
        translateY.value = raw;
      }
      // Fade overlay proportionally
      overlayOpacity.value = interpolate(
        translateY.value,
        [0, SCREEN_HEIGHT * 0.4],
        [1, 0],
        Extrapolation.CLAMP,
      );
    })
    .onEnd((event) => {
      const velocityY = event.velocityY;
      const positionRatio = translateY.value / SCREEN_HEIGHT;

      // 3-tier dismiss decision:
      // 1. Fast downward fling → always dismiss
      // 2. Moderate velocity + past position threshold → dismiss
      // 3. Past 40% even with low velocity → dismiss
      const shouldDismiss =
        velocityY > FLING_VELOCITY ||
        (velocityY > VELOCITY_THRESHOLD && positionRatio > POSITION_THRESHOLD_RATIO) ||
        positionRatio > HALFWAY_RATIO;

      if (shouldDismiss) {
        // Asymmetric timing: dismiss faster than open (Emil Kowalski principle)
        // Momentum dismiss is snappier; gentle dismiss slightly slower
        const duration = velocityY > VELOCITY_THRESHOLD ? 200 : 250;
        translateY.value = withTiming(SCREEN_HEIGHT, {
          duration,
          easing: EASE_OUT_STRONG,
        });
        overlayOpacity.value = withTiming(0, { duration: 150 });
        runOnJS(handleClose)();
      } else {
        // Snap back — spring is correct for interrupted gestures
        translateY.value = withSpring(0, {
          ...SPRING_SNAP_BACK,
          velocity: velocityY,
        });
        overlayOpacity.value = withTiming(1, { duration: 200 });
      }
    });

  // Overlay tap — gentle dismiss (disabled when not dismissable)
  const tapGesture = Gesture.Tap()
    .enabled(dismissable)
    .onEnd(() => {
      translateY.value = withTiming(SCREEN_HEIGHT, { duration: 250, easing: EASE_OUT_STRONG });
      overlayOpacity.value = withTiming(0, { duration: 150 });
      runOnJS(handleClose)();
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismissable ? handleClose : undefined}
    >
      <View style={staticStyles.root}>
        {/* Overlay */}
        <GestureDetector gesture={tapGesture}>
          <Animated.View style={[staticStyles.overlay, overlayAnimatedStyle]} />
        </GestureDetector>

        {/* Sheet */}
        <GestureDetector gesture={panGesture}>
          <Animated.View
            style={[
              staticStyles.sheet,
              { backgroundColor: colors.card, paddingBottom: resolvedPaddingBottom },
              sheetAnimatedStyle,
            ]}
          >
            {/* Handle bar */}
            <View style={[staticStyles.handle, { backgroundColor: colors.border }]} />
            {children}
          </Animated.View>
        </GestureDetector>
      </View>
    </Modal>
  );
}

const staticStyles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: OVERLAY_COLOR,
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    overflow: 'hidden',
    padding: Spacing.lg,
    maxHeight: SCREEN_HEIGHT * 0.92,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: BorderRadius.full,
    alignSelf: 'center',
    marginBottom: Spacing.lg,
  },
});
