import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Sparkle, Fire, Clock, BookOpen, LockSimple } from 'phosphor-react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, ThemeColors, Shadows, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

interface InsightsDashboardCardProps {
  streak: number;
  weeklyHours: number;
  subjectCount: number;
  hasInsights: boolean;
  onPress: () => void;
}

export function InsightsDashboardCard({
  streak,
  weeklyHours,
  subjectCount,
  hasInsights,
  onPress,
}: InsightsDashboardCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const formattedHours = weeklyHours < 10
    ? weeklyHours.toFixed(1)
    : Math.round(weeklyHours).toString();

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.7}
      onPress={hasInsights ? onPress : undefined}
      disabled={!hasInsights}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <Sparkle size={ms(18)} color={colors.purple} weight="fill" />
        <Text style={styles.title}>Study Insights</Text>
      </View>

      {/* Mini stats row */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Fire size={ms(14)} color={colors.orange} weight="fill" />
          <Text style={styles.statValue}>{streak}</Text>
          <Text style={styles.statLabel}>streak</Text>
        </View>
        <View style={styles.statItem}>
          <Clock size={ms(14)} color={colors.purple} />
          <Text style={styles.statValue}>{formattedHours}h</Text>
          <Text style={styles.statLabel}>this week</Text>
        </View>
        <View style={styles.statItem}>
          <BookOpen size={ms(14)} color={colors.green} />
          <Text style={styles.statValue}>{subjectCount}</Text>
          <Text style={styles.statLabel}>subjects</Text>
        </View>
      </View>

      {/* CTA link */}
      {hasInsights && (
        <Text style={styles.ctaText}>View Dashboard →</Text>
      )}

      {/* Locked overlay */}
      {!hasInsights && (
        <View style={styles.lockedOverlay}>
          {Platform.OS === 'android' ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlayDim }]} />
          ) : (
            <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} />
          )}
          <View style={styles.lockContent}>
            <LockSimple size={ms(20)} color={colors.purple} weight="fill" />
            <Text style={styles.lockText}>Unlock for $1.99</Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(16),
      marginTop: sh(16),
      borderWidth: 1,
      borderColor: colors.purple + '20',
      overflow: 'hidden',
      ...Shadows.card,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(8),
      marginBottom: sh(12),
    },
    title: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    statsRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginBottom: sh(12),
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
    },
    statValue: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    statLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    ctaText: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
      color: colors.purple,
      textAlign: 'center',
    },
    lockedOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    lockContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(8),
    },
    lockText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.purple,
    },
  });
