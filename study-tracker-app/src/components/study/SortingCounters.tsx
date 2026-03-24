import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

// Pill-shaped (wider than tall), partially clipped at screen edges
const PILL_H = ms(34);
const PILL_W = ms(48);
const CUT = ms(12); // extends past screen edge

export const SortingCounters = React.memo(function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row}>
      <View style={[styles.pill, { borderColor: colors.orange }]}>
        <Text style={[styles.num, { color: colors.orange }]}>{learningCount}</Text>
      </View>
      <View style={[styles.pill, { borderColor: colors.green }]}>
        <Text style={[styles.num, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginVertical: Spacing.smd,
      marginHorizontal: -CUT, // extends pills past screen edge
    },
    pill: {
      width: PILL_W,
      height: PILL_H,
      borderRadius: PILL_H / 2,
      borderWidth: 1,
      backgroundColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    num: {
      fontSize: ms(12, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
