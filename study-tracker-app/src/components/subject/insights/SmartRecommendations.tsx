import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import {Lightbulb, CaretDown, CaretRight} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

export interface Recommendation {
    id: string;
    icon: React.ReactNode;
    title: string;
    reason: string;
    priority: 'critical' | 'warning' | 'positive' | 'info';
}

interface SmartRecommendationsProps {
    recommendations: Recommendation[];
}

export function SmartRecommendations({ recommendations }: SmartRecommendationsProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [isExpanded, setIsExpanded] = useState(false);

    if (recommendations.length === 0) return null;

    return (
        <View style={styles.container}>
            <TouchableOpacity
                style={styles.sectionHeader}
                onPress={() => setIsExpanded(!isExpanded)}
                activeOpacity={0.7}
            >
                <View style={styles.headerTitleRow}>
                    <Lightbulb size={20} color={colors.accent} />
                    <Text style={styles.sectionTitle}>Smart Recommendations</Text>
                </View>
                {isExpanded ? (
                    <CaretDown size={20} color={colors.secondaryText} />
                ) : (
                    <CaretRight size={20} color={colors.secondaryText} />
                )}
            </TouchableOpacity>

            {isExpanded && (
                <View style={styles.recommendationsContainer}>
                    {recommendations.map((rec) => (
                        <View
                            key={rec.id}
                            style={[
                                styles.recCard,
                                rec.priority === 'critical' && { borderLeftColor: colors.destructiveRed },
                                rec.priority === 'warning' && { borderLeftColor: colors.reminderAmber },
                                rec.priority === 'positive' && { borderLeftColor: colors.successGreen },
                                rec.priority === 'info' && { borderLeftColor: colors.accent },
                            ]}
                        >
                            <View style={styles.recIconContainer}>{rec.icon}</View>
                            <View style={styles.recTextContainer}>
                                <Text style={styles.recTitle}>{rec.title}</Text>
                                <Text style={styles.recReason}>{rec.reason}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: {
            marginTop: 0,
            marginBottom: Spacing.xl,
            backgroundColor: colors.card,
            borderRadius: BorderRadius.md,
            overflow: 'hidden',
            ...Shadows.card,
        },
        sectionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: Spacing.md,
            backgroundColor: colors.card,
        },
        headerTitleRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.sm,
        },
        sectionTitle: {
            ...Typography.h3,
            color: colors.primaryText,
        },
        recommendationsContainer: {
            gap: Spacing.sm,
            paddingHorizontal: Spacing.md,
            paddingBottom: Spacing.md,
            backgroundColor: colors.card,
        },
        recCard: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            backgroundColor: colors.card2,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            borderLeftWidth: 4,
            borderLeftColor: colors.accent,
        },
        recIconContainer: {
            marginRight: Spacing.sm,
            marginTop: 2,
        },
        recTextContainer: {
            flex: 1,
        },
        recTitle: {
            ...Typography.body,
            fontFamily: FontFamily.semiBold,
            color: colors.primaryText,
            marginBottom: 4,
        },
        recReason: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
            lineHeight: ms(20, 0.3),
        },
    });
