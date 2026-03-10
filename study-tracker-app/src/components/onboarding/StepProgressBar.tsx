import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';

const DEFAULT_STEPS = ['Basic Info', 'Subjects', 'Timezone'];

interface StepProgressBarProps {
    currentStep: number; // 1-indexed
    steps?: string[];
}

export default function StepProgressBar({
    currentStep,
    steps = DEFAULT_STEPS,
}: StepProgressBarProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.container}>
            <View style={styles.labelsRow}>
                {steps.map((label, i) => {
                    const stepNum = i + 1;
                    const isActive = stepNum === currentStep;
                    const isCompleted = stepNum < currentStep;

                    return (
                        <View key={label} style={styles.labelWrapper}>
                            <Text
                                style={[
                                    styles.label,
                                    isCompleted && styles.labelCompleted,
                                    isActive && styles.labelActive,
                                ]}
                                numberOfLines={1}
                            >
                                {stepNum}. {label}
                            </Text>
                        </View>
                    );
                })}
            </View>
            <View style={styles.trackRow}>
                {steps.map((label, i) => {
                    const stepNum = i + 1;
                    const isFilled = stepNum <= currentStep;
                    const isLast = i === steps.length - 1;

                    return (
                        <View
                            key={label}
                            style={[
                                styles.trackSegment,
                                !isLast && styles.trackGap,
                            ]}
                        >
                            <View style={[
                                styles.track,
                                { backgroundColor: isFilled ? colors.accent : colors.border },
                            ]} />
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: {
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.md,
            paddingBottom: Spacing.md,
        },
        labelsRow: {
            flexDirection: 'row',
            marginBottom: Spacing.sm,
        },
        labelWrapper: {
            flex: 1,
            alignItems: 'center',
        },
        label: {
            ...Typography.caption,
            color: colors.secondaryText,
            textAlign: 'center',
        },
        labelActive: {
            color: colors.primaryText,
            fontWeight: '700',
        },
        labelCompleted: {
            color: colors.secondaryText,
            fontWeight: '600',
        },
        trackRow: {
            flexDirection: 'row',
        },
        trackSegment: {
            flex: 1,
        },
        trackGap: {
            marginRight: 4,
        },
        track: {
            height: 3,
            borderRadius: 1.5,
            overflow: 'hidden',
        },
    });
