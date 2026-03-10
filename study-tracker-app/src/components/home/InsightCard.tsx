import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Path, Circle as SvgCircle } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Shadows, Typography } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { CrossSubjectInsight, InsightPriority } from '@/src/lib/crossSubjectInsights';

interface InsightCardProps {
  insight: CrossSubjectInsight | null;
  onPress?: () => void;
}

// ── Priority-based icons (inline SVGs) ─────────────────────────

function AlertTriangleIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M12 9v4" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M12 17h.01" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function AlertCircleIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <SvgCircle cx={12} cy={12} r={10} stroke={color} strokeWidth={1.5} />
      <Path d="M12 8v4" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M12 16h.01" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function LightbulbIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M9 18h6" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M10 22h4" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A7 7 0 1 0 7.5 11.5c.76.76 1.23 1.52 1.41 2.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function TrophyIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M6 9H4.5a2.5 2.5 0 010-5H6" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18 9h1.5a2.5 2.5 0 000-5H18" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M4 22h16" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20 7 22h10c0-2-0.85-3.25-2.03-3.79A1.09 1.09 0 0114 17v-2.34" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18 2H6v7a6 6 0 0012 0V2z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ChevronRight({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path d="M9 18L15 12L9 6" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function PriorityIcon({ priority, color }: { priority: InsightPriority; color: string }) {
  switch (priority) {
    case 'critical': return <AlertTriangleIcon color={color} />;
    case 'warning': return <AlertCircleIcon color={color} />;
    case 'info': return <LightbulbIcon color={color} />;
    case 'positive': return <TrophyIcon color={color} />;
  }
}

function getPriorityColor(priority: InsightPriority, colors: ThemeColors): string {
  switch (priority) {
    case 'critical': return colors.destructiveRed;
    case 'warning': return colors.orange;
    case 'info': return colors.focusBlue;
    case 'positive': return colors.green;
  }
}

export function InsightCard({ insight, onPress }: InsightCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const iconColor = insight ? getPriorityColor(insight.priority, colors) : colors.focusBlue;

  if (!insight) {
    return (
      <View>
        <Text style={styles.sectionTitle}>Insights</Text>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No insights yet</Text>
          <Text style={styles.emptySubtext}>Keep studying to unlock insights</Text>
        </View>
      </View>
    );
  }

  const hasAction = insight.actionType !== 'none';

  return (
    <View>
      <Text style={styles.sectionTitle}>Insights</Text>
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={hasAction ? onPress : undefined}
        disabled={!hasAction}
      >
        <View style={[styles.iconBox, { backgroundColor: iconColor + '14' }]}>
          <PriorityIcon priority={insight.priority} color={iconColor} />
        </View>
        <View style={styles.textSection}>
          <Text style={styles.title} numberOfLines={1}>{insight.title}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{insight.subtitle}</Text>
        </View>
        {hasAction && <ChevronRight color={colors.grayDark} />}
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    sectionTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginTop: sh(24),
      marginBottom: sh(12),
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
      backgroundColor: colors.card,
      borderRadius: ms(16),
      paddingVertical: sh(14),
      paddingHorizontal: sw(14),
      ...Shadows.card,
    },
    iconBox: {
      width: ms(34, 0.3),
      height: ms(34, 0.3),
      borderRadius: ms(10),
      alignItems: 'center',
      justifyContent: 'center',
    },
    textSection: {
      flex: 1,
    },
    title: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    subtitle: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.secondaryText,
      marginTop: 2,
    },
    emptyContainer: {
      alignItems: 'center',
      paddingVertical: sh(20),
    },
    emptyText: {
      ...Typography.caption,
      color: colors.gray,
    },
    emptySubtext: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginTop: 4,
      opacity: 0.7,
    },
  });
