import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Typography, BorderRadius, Spacing } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

interface TodaysFocusCardProps {
  readonly revisionsCompleted: number;
  readonly revisionsTotal: number;
  readonly studyTimeSeconds: number;
  readonly weeklyGoalHours: number;
  readonly streak: number;
}

function formatHoursCompact(seconds: number): string {
  const h = seconds / 3600;
  if (h === 0) return '0h';
  if (h >= 10) return `${Math.round(h)}h`;
  return `${h.toFixed(1)}h`;
}

function TodaysFocusCardComponent({
  revisionsCompleted,
  revisionsTotal,
  studyTimeSeconds,
  weeklyGoalHours,
  streak,
}: TodaysFocusCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const progress = revisionsTotal > 0 ? revisionsCompleted / revisionsTotal : 0;
  const pct = Math.round(progress * 100);

  // Animate progress bar width
  const animVal = useRef(new Animated.Value(0)).current;
  const [barWidth, setBarWidth] = useState(0);
  const prevTarget = useRef(0);

  useEffect(() => {
    const id = animVal.addListener(({ value }) => setBarWidth(value));
    return () => animVal.removeListener(id);
  }, [animVal]);

  useEffect(() => {
    const target = progress * 100;
    if (target !== prevTarget.current) {
      Animated.timing(animVal, {
        toValue: target,
        duration: 350,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: false,
      }).start();
      prevTarget.current = target;
    }
  }, [progress, animVal]);

  const studyLabel = formatHoursCompact(studyTimeSeconds);

  return (
    <View style={styles.card}>
      {/* Header row */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.overlineLabel}>TODAY&apos;S FOCUS</Text>
          <Text style={styles.title}>
            {revisionsTotal > 0 ? `${revisionsCompleted}/${revisionsTotal} Revisions` : 'No Revisions'}
          </Text>
        </View>
        <Text style={[styles.bigPct, { color: pct >= 80 ? colors.green : pct >= 50 ? colors.orange : colors.secondaryText }]}>
          {pct}%
        </Text>
      </View>

      {/* Progress bar */}
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${barWidth}%`, backgroundColor: pct >= 80 ? colors.green : pct >= 50 ? colors.orange : colors.secondaryText }]} />
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{revisionsCompleted}/{revisionsTotal}</Text>
          <Text style={styles.statLabel}>Revisions</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{studyLabel}</Text>
          <Text style={styles.statLabel}>Study Time</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{streak}</Text>
          <Text style={styles.statLabel}>Day Streak</Text>
        </View>
      </View>
    </View>
  );
}

export const TodaysFocusCard = React.memo(TodaysFocusCardComponent);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: sw(20),
      gap: sh(16),
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    overlineLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      fontSize: ms(11, 0.3),
      marginBottom: sh(2),
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    bigPct: {
      fontSize: ms(32, 0.3),
      fontFamily: FontFamily.bold,
      letterSpacing: -0.64,
    },
    barTrack: {
      height: sh(6),
      borderRadius: 3,
      backgroundColor: colors.track,
      overflow: 'hidden',
    },
    barFill: {
      height: sh(6),
      borderRadius: 3,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    statItem: {
      flex: 1,
      alignItems: 'center',
      gap: sh(2),
    },
    statValue: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    statLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    statDivider: {
      width: 1,
      height: sh(32),
      backgroundColor: colors.border,
    },
  });
