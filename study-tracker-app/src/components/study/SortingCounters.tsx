import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

export function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row}>
      {/* Left — Still Learning (orange) — filled pill, clipped at edge */}
      <View style={[styles.pill, { backgroundColor: colors.orangeDim, borderColor: colors.orange }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>{learningCount}</Text>
      </View>

      {/* Right — Know (green) — filled pill, clipped at edge */}
      <View style={[styles.pill, { backgroundColor: colors.greenDim, borderColor: colors.green }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const PILL_H = ms(30);
const PILL_W = ms(42);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: Spacing.sm,
      marginBottom: Spacing.smd,
      paddingHorizontal: Spacing.xs,
    },
    pill: {
      height: PILL_H,
      width: PILL_W,
      borderRadius: PILL_H / 2,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillText: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
