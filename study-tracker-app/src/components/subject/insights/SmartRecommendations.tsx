import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Lightbulb, ChevronDown, ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';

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
                    <Lightbulb size={20} color={colors.focusBlue} strokeWidth={2.5} />
                    <Text style={styles.sectionTitle}>Smart Recommendations</Text>
                </View>
                {isExpanded ? (
                    <ChevronDown size={20} color={colors.secondaryText} />
                ) : (
                    <ChevronRight size={20} color={colors.secondaryText} />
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
                                rec.priority === 'warning' && { borderLeftColor: '#F59E0B' },
                                rec.priority === 'positive' && { borderLeftColor: colors.successGreen },
                                rec.priority === 'info' && { borderLeftColor: colors.focusBlue },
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
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            overflow: 'hidden',
            ...Shadows.card,
        },
        sectionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: Spacing.md,
            backgroundColor: colors.white,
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
            backgroundColor: colors.white,
        },
        recCard: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            backgroundColor: colors.offWhite,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            borderLeftWidth: 4,
            borderLeftColor: colors.focusBlue,
        },
        recIconContainer: {
            marginRight: Spacing.sm,
            marginTop: 2,
        },
        recTextContainer: {
            flex: 1,
        },
        recTitle: {
            ...Typography.bodyBold,
            color: colors.primaryText,
            marginBottom: 4,
        },
        recReason: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
            lineHeight: 20,
        },
    });
