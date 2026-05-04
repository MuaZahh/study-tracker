import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { CaretRight } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, Spacing, ThemeColors, Typography } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SectionActionProps {
  readonly label?: string;
  readonly onPress: () => void;
  readonly showChevron?: boolean;
  readonly style?: ViewStyle;
}

export function SectionAction({
  label = 'View all',
  onPress,
  showChevron = false,
  style,
}: SectionActionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const normalizedLabel = label.trim().toUpperCase();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.72}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={[styles.action, style]}
      accessibilityRole="button"
      accessibilityLabel={normalizedLabel}
    >
      <Text style={styles.label}>{normalizedLabel}</Text>
      {showChevron && (
        <CaretRight size={ms(13, 0.3)} color={colors.secondaryText} weight="bold" />
      )}
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    action: {
      minHeight: ms(36, 0.3),
      paddingHorizontal: Spacing.sm,
      paddingVertical: Spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
    },
    label: {
      ...Typography.overline,
      fontFamily: FontFamily.bold,
      fontSize: ms(11, 0.3),
      color: colors.secondaryText,
    },
  });
