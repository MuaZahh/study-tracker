import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { CaretRight } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import {
  Typography,
  FontFamily,
  BorderRadius,
  Spacing,
  ThemeColors,
} from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { PlanTask } from '@/src/types/database';

// ── Props ──────────────────────────────────────────────────────────────

export interface TodaysPlanCardProps {
  tasks: PlanTask[];
  aiEnhanced: boolean;
  onPress: () => void;
}

// ── Progress ring ──────────────────────────────────────────────────────

const RING_SIZE = 40;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ProgressRing({
  progress,
  colors,
}: {
  progress: number;
  colors: ThemeColors;
}) {
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  const strokeColor = progress >= 1 ? colors.green : colors.accent;

  return (
    <Svg width={ms(RING_SIZE, 0.3)} height={ms(RING_SIZE, 0.3)}>
      {/* Background track */}
      <Circle
        cx={ms(RING_SIZE / 2, 0.3)}
        cy={ms(RING_SIZE / 2, 0.3)}
        r={ms(RING_RADIUS, 0.3)}
        stroke={colors.track}
        strokeWidth={ms(RING_STROKE, 0.3)}
        fill="none"
      />
      {/* Progress arc */}
      {progress > 0 && (
        <Circle
          cx={ms(RING_SIZE / 2, 0.3)}
          cy={ms(RING_SIZE / 2, 0.3)}
          r={ms(RING_RADIUS, 0.3)}
          stroke={strokeColor}
          strokeWidth={ms(RING_STROKE, 0.3)}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${ms(RING_CIRCUMFERENCE, 0.3)}`}
          strokeDashoffset={ms(offset, 0.3)}
          rotation={-90}
          origin={`${ms(RING_SIZE / 2, 0.3)}, ${ms(RING_SIZE / 2, 0.3)}`}
        />
      )}
    </Svg>
  );
}

// ── Main component ─────────────────────────────────────────────────────

export const TodaysPlanCard = React.memo(function TodaysPlanCard({
  tasks,
  aiEnhanced,
  onPress,
}: TodaysPlanCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalCount = tasks.length;
  const allDone = totalCount > 0 && completedCount === totalCount;
  const progress = totalCount > 0 ? completedCount / totalCount : 0;

  // Empty state — no card
  if (totalCount === 0) {
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={onPress}
      >
        <Text style={styles.emptyText}>
          Set exam dates and log study sessions to get your personalized plan
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.card, allDone && styles.cardAllDone]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      {/* Left: progress ring */}
      <ProgressRing progress={progress} colors={colors} />

      {/* Center: title + subtitle */}
      <View style={styles.center}>
        <View style={styles.titleRow}>
          <Text style={styles.title} maxFontSizeMultiplier={1.3}>Today's Plan</Text>
          {aiEnhanced && (
            <View style={styles.aiBadge}>
              <Text style={styles.aiBadgeText}>AI</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
          {allDone ? 'All done!' : `${completedCount} of ${totalCount} tasks done`}
        </Text>
      </View>

      {/* Right: chevron */}
      <CaretRight size={ms(18, 0.3)} color={colors.grayDark} weight="bold" />
    </TouchableOpacity>
  );
});

// ── Styles ─────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Math.max(Spacing.md, sw(12)),
      marginBottom: sh(16),
      gap: sw(12),
    },
    cardAllDone: {
      backgroundColor: colors.green + '10',
    },

    center: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(6),
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    aiBadge: {
      backgroundColor: colors.purpleDim,
      borderRadius: BorderRadius.sm,
      paddingVertical: sh(1),
      paddingHorizontal: sw(6),
    },
    aiBadgeText: {
      ...Typography.overline,
      color: colors.purple,
      fontSize: ms(9, 0.3),
    },
    subtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: sh(2),
    },

    emptyText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      flex: 1,
      paddingVertical: sh(8),
    },
  });
