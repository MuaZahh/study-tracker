import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Checkbox } from './Checkbox';
import { useTheme } from './ThemeContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  FontFamily,
  ThemeColors,
} from '@/src/constants/theme';

interface SelectionRowProps {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly emoji?: string;
  /** Right-aligned secondary text (e.g. subject code, GMT offset) */
  readonly secondaryLabel?: string;
  /** Smaller padding + radius for child/nested rows */
  readonly compact?: boolean;
  readonly testID?: string;
}

const SCALE_PRESSED = 0.97;
const SCALE_DEFAULT = 1;
const ANIMATION_DURATION = 150;
const ANIMATION_EASING = Easing.bezier(0.23, 1, 0.32, 1);

function SelectionRowComponent({
  label,
  selected,
  onPress,
  emoji,
  secondaryLabel,
  compact = false,
  testID,
}: SelectionRowProps) {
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
          styles.row,
          selected ? styles.rowSelected : styles.rowUnselected,
          compact && styles.rowCompact,
        ]}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityState={{ selected }}
        testID={testID}
      >
        <View style={styles.labelSection}>
          {emoji != null && <Text style={styles.emoji}>{emoji}</Text>}
          <Text
            style={[styles.label, compact && styles.labelCompact, selected && styles.labelSelected]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
        {secondaryLabel != null && (
          <Text
            style={[styles.secondary, selected && styles.secondarySelected]}
          >
            {secondaryLabel}
          </Text>
        )}
        <Checkbox
          checked={selected}
          variant="circle"
          color="accent"
          size={22}
        />
      </TouchableOpacity>
    </Animated.View>
  );
}

export const SelectionRow = memo(SelectionRowComponent);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.mld,
      borderRadius: BorderRadius.xl,
      borderWidth: 1,
    },
    rowCompact: {
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
      borderRadius: BorderRadius.lg,
    },
    rowUnselected: {
      backgroundColor: 'transparent',
      borderColor: colors.border,
    },
    rowSelected: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    labelSection: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      flex: 1,
      marginRight: Spacing.sm,
    },
    emoji: {
      ...Typography.body,
    },
    label: {
      ...Typography.bodyLead,
      color: colors.secondaryText,
    },
    labelCompact: {
      ...Typography.body,
    },
    labelSelected: {
      color: colors.accentText,
      fontFamily: FontFamily.semiBold,
    },
    secondary: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginRight: Spacing.sm,
    },
    secondarySelected: {
      color: colors.accentText,
    },
  });
