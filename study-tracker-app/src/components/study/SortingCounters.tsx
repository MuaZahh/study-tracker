import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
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
      {/* Left — Still Learning (orange) — pill cut off by screen edge */}
      <View style={[styles.pill, styles.pillLeft, { borderColor: colors.orange }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>{learningCount}</Text>
      </View>

      {/* Right — Know (green) — pill cut off by screen edge */}
      <View style={[styles.pill, styles.pillRight, { borderColor: colors.green }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const PILL_H = ms(28);
const PILL_W = ms(44);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      height: PILL_H,
      overflow: 'hidden', // clips the pills at screen edge
      marginBottom: Spacing.xs,
    },
    pill: {
      height: PILL_H,
      width: PILL_W,
      borderRadius: PILL_H / 2,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
    },
    // Shift left pill so ~40% is off-screen
    pillLeft: {
      marginLeft: -(PILL_W * 0.25),
    },
    // Shift right pill so ~40% is off-screen
    pillRight: {
      marginRight: -(PILL_W * 0.25),
    },
    pillText: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
