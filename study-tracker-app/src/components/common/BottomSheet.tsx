import React, { useEffect, useCallback } from 'react';
import { View, Modal, StyleSheet } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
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
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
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

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  paddingBottom?: number;
  /** When false, overlay tap and swipe-to-dismiss are disabled */
  dismissable?: boolean;
  /**
   * Sticky footer pinned to the bottom of the sheet (e.g. a primary CTA).
   * When present, `children` should contain the scrollable content — the footer
   * stays visible while the content scrolls.
   */
  footer?: React.ReactNode;
}

export function BottomSheet({ visible, onClose, children, paddingBottom, dismissable = true, footer }: BottomSheetProps) {
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();

  const translateY = useSharedValue(SCREEN_HEIGHT);
  const overlayOpacity = useSharedValue(0);
  const context = useSharedValue(0);
  const keyboardHeight = useSharedValue(0);

  const resolvedPaddingBottom =
    paddingBottom ?? Math.max(Spacing.sm, bottomInset + Spacing.xs);

  // Track Android keyboard height so the sheet lifts above the soft keyboard
  useKeyboardHandler(
    {
      onMove: (e) => {
        'worklet';
        keyboardHeight.value = e.height;
      },
      onEnd: (e) => {
        'worklet';
        keyboardHeight.value = e.height;
      },
    },
    [],
  );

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
    .activeOffsetY(5)
    .onStart(() => {
      context.value = translateY.value;
    })
    .onUpdate((event) => {
      const raw = context.value + event.translationY;
      // Clamp to 0 — no upward movement allowed, only downward for dismiss
      translateY.value = Math.max(0, raw);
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
    .maxDuration(500)
    .onEnd(() => {
      translateY.value = withTiming(SCREEN_HEIGHT, { duration: 250, easing: EASE_OUT_STRONG });
      overlayOpacity.value = withTiming(0, { duration: 150 });
      runOnJS(handleClose)();
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value - keyboardHeight.value }],
    maxHeight:
      keyboardHeight.value > 0
        ? SCREEN_HEIGHT * 0.6
        : SCREEN_HEIGHT * 0.92,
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
      <GestureHandlerRootView style={staticStyles.root}>
        {/* Overlay */}
        <GestureDetector gesture={tapGesture}>
          <Animated.View style={[staticStyles.overlay, { backgroundColor: colors.overlayDim }, overlayAnimatedStyle]} />
        </GestureDetector>

        {/* Sheet */}
        <Animated.View
          style={[
            staticStyles.sheet,
            { backgroundColor: colors.card, paddingBottom: footer ? 0 : resolvedPaddingBottom },
            sheetAnimatedStyle,
          ]}
        >
          {/* Handle bar — only this area triggers swipe-to-dismiss */}
          <GestureDetector gesture={panGesture}>
            <Animated.View style={staticStyles.handleZone}>
              <View style={[staticStyles.handle, { backgroundColor: colors.border }]} />
            </Animated.View>
          </GestureDetector>
          {footer ? (
            <>
              <View style={staticStyles.bodyFlex}>{children}</View>
              <View style={[staticStyles.footer, { paddingBottom: resolvedPaddingBottom, backgroundColor: colors.card }]}>
                {footer}
              </View>
            </>
          ) : (
            children
          )}
        </Animated.View>
      </GestureHandlerRootView>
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
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    overflow: 'hidden',
    paddingHorizontal: Spacing.lg,
    maxHeight: SCREEN_HEIGHT * 0.92,
  },
  handleZone: {
    paddingTop: Spacing.smd,
    paddingBottom: Spacing.sm,
    alignItems: 'center',
  },
  handle: {
    width: sw(40),
    height: sh(4),
    borderRadius: sh(2),
  },
  bodyFlex: {
    flexShrink: 1,
    minHeight: 0,
  },
  footer: {
    paddingTop: Spacing.smd,
  },
});
