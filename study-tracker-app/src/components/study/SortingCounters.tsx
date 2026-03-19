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
      {/* Left — Still Learning (orange) — cut off at screen edge */}
      <View style={[styles.pill, styles.pillLeft, { backgroundColor: colors.orangeDim, borderColor: colors.orange }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>{learningCount}</Text>
      </View>

      {/* Right — Know (green) — cut off at screen edge */}
      <View style={[styles.pill, styles.pillRight, { backgroundColor: colors.greenDim, borderColor: colors.green }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const PILL_H = ms(30);
const PILL_W = ms(48);
const CUT_OFF = ms(10); // how much gets cut off at screen edge

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: Spacing.sm,
      marginBottom: Spacing.smd,
      overflow: 'hidden', // clips pills at edges
    },
    pill: {
      height: PILL_H,
      width: PILL_W,
      borderRadius: PILL_H / 2,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillLeft: {
      marginLeft: -CUT_OFF,
      // shift text right to compensate for cut-off
      paddingLeft: CUT_OFF,
    },
    pillRight: {
      marginRight: -CUT_OFF,
      // shift text left to compensate for cut-off
      paddingRight: CUT_OFF,
    },
    pillText: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
