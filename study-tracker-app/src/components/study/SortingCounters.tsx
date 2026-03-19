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
      <View style={[styles.pill, styles.pillLeft, { backgroundColor: colors.orangeDim, borderColor: colors.orange }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>{learningCount}</Text>
      </View>
      <View style={[styles.pill, styles.pillRight, { backgroundColor: colors.greenDim, borderColor: colors.green }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const PILL_H = ms(28);
const PILL_W = ms(40);
const CUT = ms(8); // how much extends past the screen edge

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginVertical: Spacing.smd, // equal gap above and below
      overflow: 'hidden',          // clips pills at edges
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
      marginLeft: -CUT,
    },
    pillRight: {
      marginRight: -CUT,
    },
    pillText: {
      fontSize: ms(12, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
