import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';

interface OnboardingProgressBarProps {
  progress: number; // 0-1
}

const BAR_HEIGHT = 3;
const BORDER_RADIUS = 1.5;
const ANIMATION_DURATION = 350;
const ANIMATION_EASING = Easing.bezier(0.23, 1, 0.32, 1);

export function OnboardingProgressBar({ progress }: OnboardingProgressBarProps) {
  const { colors } = useTheme();
  const animatedProgress = useSharedValue(progress);

  useEffect(() => {
    animatedProgress.value = withTiming(progress, {
      duration: ANIMATION_DURATION,
      easing: ANIMATION_EASING,
    });
  }, [progress, animatedProgress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${animatedProgress.value * 100}%`,
  }));

  return (
    <View style={[styles.track, { backgroundColor: colors.track }]}>
      <Animated.View
        style={[styles.fill, { backgroundColor: colors.accent }, fillStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: BAR_HEIGHT,
    borderRadius: BORDER_RADIUS,
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: BAR_HEIGHT,
    borderRadius: BORDER_RADIUS,
  },
});
