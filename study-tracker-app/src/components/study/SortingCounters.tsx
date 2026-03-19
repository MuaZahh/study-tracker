import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

export function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <View style={[styles.pill, { backgroundColor: colors.orangeDim }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>
          {learningCount}
        </Text>
      </View>
      <View style={[styles.pill, { backgroundColor: colors.greenDim }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>
          {knowCount}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      marginTop: Spacing.sm,
    },
    pill: {
      minWidth: ms(36),
      paddingHorizontal: Spacing.smd,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillText: {
      ...Typography.caption,
      fontFamily: FontFamily.bold,
    },
  });
