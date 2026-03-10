import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {TrendUp, TrendDown, Minus} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';


interface ScoreOverviewProps {
    scoreStats: { avg: number; best: number; worst: number; count: number } | null;
    scoreTrend: { diff: number; direction: 'up' | 'down' | 'flat' } | null;
    totalStudySessions: number;
    revisionStats: { totalDue: number; completed: number; rate: number };
}

export function ScoreOverview({ scoreStats, scoreTrend, totalStudySessions, revisionStats }: ScoreOverviewProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    if (!scoreStats && totalStudySessions === 0) return null;

    return (
        <View>
            <Text style={styles.sectionTitlePlain}>Score Overview</Text>

            {/* Top row: Worst, Best, Average */}
            {scoreStats && (
                <View style={styles.statsRow}>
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
                        <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                            {scoreStats.avg}%
                        </Text>
                        <Text style={styles.statLabel}>Average</Text>
                    </View>
                </View>
            )}

            {/* Second row: Papers Attempted + Total Study Time */}
            <View style={[styles.statsRow, { marginTop: Spacing.sm }]}>
                <View style={styles.statCard}>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                        {scoreStats?.count ?? 0}
                    </Text>
                    <Text style={styles.statLabel}>Papers Attempted</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                        {revisionStats.completed}/{revisionStats.totalDue}
                    </Text>
                    <Text style={styles.statLabel}>Days Revised</Text>
                </View>
            </View>

            {/* Score Trend */}
            {scoreTrend && (
                <View style={styles.trendCard}>
                    {scoreTrend.direction === 'up' ? (
                        <TrendUp size={18} color={colors.successGreen} />
                    ) : scoreTrend.direction === 'down' ? (
                        <TrendDown size={18} color={colors.destructiveRed} />
                    ) : (
                        <Minus size={18} color={colors.secondaryText} />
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
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            alignItems: 'center',
            ...Shadows.card,
        },
        statValue: {
            ...Typography.h3,
            color: colors.primaryText,
            marginBottom: 4,
        },
        statLabel: {
            ...Typography.caption,
            color: colors.secondaryText,
            textAlign: 'center',
        },
        trendCard: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.sm,
            backgroundColor: colors.card,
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
