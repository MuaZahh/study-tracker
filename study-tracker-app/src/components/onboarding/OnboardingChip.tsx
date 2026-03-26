import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  FontFamily,
  ThemeColors,
} from '@/src/constants/theme';

interface OnboardingChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  emoji?: string;
  testID?: string;
}

const SCALE_PRESSED = 0.96;
const SCALE_DEFAULT = 1;
const ANIMATION_DURATION = 150;
const ANIMATION_EASING = Easing.bezier(0.23, 1, 0.32, 1);

export function OnboardingChip({
  label,
  selected,
  onPress,
  emoji,
  testID,
}: OnboardingChipProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scale = useSharedValue(SCALE_DEFAULT);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withTiming(SCALE_PRESSED, {
      duration: ANIMATION_DURATION,
      easing: ANIMATION_EASING,
    });
  };

  const handlePressOut = () => {
    scale.value = withTiming(SCALE_DEFAULT, {
      duration: ANIMATION_DURATION,
      easing: ANIMATION_EASING,
    });
  };

  return (
    <Animated.View style={animatedStyle}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.chip,
          selected ? styles.chipSelected : styles.chipUnselected,
        ]}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        testID={testID}
      >
        {emoji ? (
          <View style={styles.contentRow}>
            <Text style={styles.emoji}>{emoji}</Text>
            <Text style={[styles.label, selected && styles.labelSelected]}>
              {label}
            </Text>
          </View>
        ) : (
          <Text style={[styles.label, selected && styles.labelSelected]}>
            {label}
          </Text>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    chip: {
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
      borderRadius: BorderRadius.full,
    },
    chipUnselected: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: 'transparent',
    },
    chipSelected: {
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.accent,
    },
    contentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    emoji: {
      ...Typography.body,
    },
    label: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    labelSelected: {
      color: colors.accentText,
      fontFamily: FontFamily.semiBold,
    },
  });
