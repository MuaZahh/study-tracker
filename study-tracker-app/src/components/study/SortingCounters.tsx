import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

const COUNTER_SIZE = ms(36);

export function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      {/* Left — Still Learning (orange) — half off-screen like Quizlet */}
      <View style={[styles.counter, styles.counterLeft, { borderColor: colors.orange }]}>
        <Text style={[styles.text, { color: colors.orange }]}>{learningCount}</Text>
      </View>

      {/* Right — Know (green) — half off-screen */}
      <View style={[styles.counter, styles.counterRight, { borderColor: colors.green }]}>
        <Text style={[styles.text, { color: colors.green }]}>{knowCount}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      height: COUNTER_SIZE,
      // No horizontal padding — counters go to edges
    },
    counter: {
      width: COUNTER_SIZE,
      height: COUNTER_SIZE,
      borderRadius: COUNTER_SIZE / 2,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
    },
    // Push left counter half off-screen
    counterLeft: {
      marginLeft: -(COUNTER_SIZE * 0.3),
    },
    // Push right counter half off-screen
    counterRight: {
      marginRight: -(COUNTER_SIZE * 0.3),
    },
    text: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.bold,
    },
  });
