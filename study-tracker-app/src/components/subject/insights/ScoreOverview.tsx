import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface ScoreOverviewProps {
    scoreStats: { avg: number; best: number; worst: number; count: number } | null;
    scoreTrend: { diff: number; direction: 'up' | 'down' | 'flat' } | null;
}

export function ScoreOverview({ scoreStats, scoreTrend }: ScoreOverviewProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    if (!scoreStats) return null;

    return (
        <View>
            <Text style={styles.sectionTitlePlain}>Score Overview</Text>

            {/* Core Stats Grid */}
            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                        {scoreStats.avg}%
                    </Text>
                    <Text style={styles.statLabel}>Average</Text>
                </View>
                <View style={styles.statCard}>
                    <Text
                        style={[styles.statValue, { color: colors.successGreen }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                    >
                        {scoreStats.best}%
                    </Text>
                    <Text style={styles.statLabel}>Best</Text>
                </View>
                <View style={styles.statCard}>
                    <Text
                        style={[styles.statValue, { color: colors.destructiveRed }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                    >
                        {scoreStats.worst}%
                    </Text>
                    <Text style={styles.statLabel}>Worst</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                        {scoreStats.count}
                    </Text>
                    <Text style={styles.statLabel}>Papers</Text>
                </View>
            </View>

            {/* Simplified Score Trend */}
            {scoreTrend && (
                <View style={styles.trendCard}>
                    {scoreTrend.direction === 'up' ? (
                        <TrendingUp size={18} color={colors.successGreen} strokeWidth={2.5} />
                    ) : scoreTrend.direction === 'down' ? (
                        <TrendingDown size={18} color={colors.destructiveRed} strokeWidth={2.5} />
                    ) : (
                        <Minus size={18} color={colors.secondaryText} strokeWidth={2.5} />
                    )}
                    <Text
                        style={[
                            styles.trendText,
                            scoreTrend.direction === 'up' && { color: colors.successGreen },
                            scoreTrend.direction === 'down' && { color: colors.destructiveRed },
                        ]}
                    >
                        {scoreTrend.direction === 'up'
                            ? `Scores improving by ~${Math.abs(scoreTrend.diff)}% on average`
                            : scoreTrend.direction === 'down'
                                ? `Scores declining by ~${Math.abs(scoreTrend.diff)}% on average`
                                : 'Scores are stable'}
                    </Text>
                </View>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        sectionTitlePlain: {
            ...Typography.h3,
            color: colors.primaryText,
            marginBottom: Spacing.sm,
        },
        statsRow: {
            flexDirection: 'row',
            gap: Spacing.sm,
        },
        statCard: {
            flex: 1,
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            alignItems: 'center',
            ...Shadows.card,
        },
        statValue: {
            fontSize: ms(18),
            fontWeight: '700',
            color: colors.primaryText,
            marginBottom: 4,
        },
        statLabel: {
            ...Typography.caption,
            color: colors.secondaryText,
        },
        trendCard: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.sm,
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            marginTop: Spacing.sm,
            ...Shadows.card,
        },
        trendText: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
            flex: 1,
        },
    });
