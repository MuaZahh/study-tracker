import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BarChart3 } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

export function EmptyInsightsState() {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.emptyContainer}>
            <BarChart3 size={48} color={colors.secondaryText} strokeWidth={1} />
            <Text style={styles.emptyTitle}>No Insights Yet</Text>
            <Text style={styles.emptySubtitle}>
                Add past papers or study sessions to see analytics
            </Text>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        emptyContainer: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingBottom: sh(100),
        },
        emptyTitle: {
            ...Typography.h3,
            color: colors.secondaryText,
            marginTop: Spacing.md,
        },
        emptySubtitle: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
            marginTop: Spacing.xs,
        },
    });
