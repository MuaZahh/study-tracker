import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, ThemeColors } from '@/src/constants/theme';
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
      {/* Left — Still Learning (orange) — partially off-screen like Quizlet */}
      <View style={[styles.counter, { borderColor: colors.orange }]}>
        <Text style={[styles.counterText, { color: colors.orange }]}>
          {learningCount}
        </Text>
      </View>

      {/* Right — Know (green) */}
      <View style={[styles.counter, { borderColor: colors.green }]}>
        <Text style={[styles.counterText, { color: colors.green }]}>
          {knowCount}
        </Text>
      </View>
    </View>
  );
}

const COUNTER_SIZE = ms(34);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.sm,
      marginTop: Spacing.xs,
      marginBottom: Spacing.xs,
    },
    counter: {
      width: COUNTER_SIZE,
      height: COUNTER_SIZE,
      borderRadius: COUNTER_SIZE / 2,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
    },
    counterText: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
