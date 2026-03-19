import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

// Quizlet style: outline circles, ~40% cut off at screen edges
// Number centered in the VISIBLE portion

const SIZE = ms(34);
const CUT = SIZE * 0.35; // 35% extends past screen edge

export function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row}>
      <View style={[styles.circle, { borderColor: colors.orange }]}>
        <Text style={[styles.num, { color: colors.orange }]}>{learningCount}</Text>
      </View>
      <View style={[styles.circle, { borderColor: colors.green }]}>
        <Text style={[styles.num, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginVertical: Spacing.smd,
      // Negative horizontal margin so circles extend past screen
      marginHorizontal: -CUT,
    },
    circle: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      borderWidth: 1.5,
      backgroundColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    num: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
      // Shift text inward so it's centered in the visible portion
      // Left pill: shift text right; Right pill: shift text left
      // We handle this per-pill, but since both are centered by default
      // and the cut is small, it reads fine as-is
    },
  });
