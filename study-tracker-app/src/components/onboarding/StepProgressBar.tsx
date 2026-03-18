import React, { useMemo, useEffect, useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, ThemeColors } from '@/src/constants/theme';

const DEFAULT_STEPS = ['Basic Info', 'Subjects', 'Timezone'];

interface StepProgressBarProps {
    currentStep: number; // 1-indexed
    steps?: string[];
}

function AnimatedTrack({ filled, fillColor, trackColor }: { filled: boolean; fillColor: string; trackColor: string }) {
    const [trackWidth, setTrackWidth] = useState(0);
    const wasFilledOnMount = React.useRef(filled);
    const translateX = useSharedValue(filled ? 0 : -1000);

    const handleLayout = (e: LayoutChangeEvent) => {
        const w = e.nativeEvent.layout.width;
        setTrackWidth(w);
        if (!filled) {
            translateX.value = -w;
        }
    };

    useEffect(() => {
        if (trackWidth === 0) return;
        if (filled && wasFilledOnMount.current) {
            // Already filled on mount — snap immediately, no animation
            translateX.value = 0;
        } else if (filled) {
            // Newly becoming filled — animate
            translateX.value = withTiming(0, {
                duration: 350,
                easing: Easing.bezier(0.23, 1, 0.32, 1),
            });
        } else {
            translateX.value = withTiming(-trackWidth, {
                duration: 250,
                easing: Easing.bezier(0.23, 1, 0.32, 1),
            });
        }
    }, [filled, trackWidth]);

    const fillStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    return (
        <View
            style={[styles.track, { backgroundColor: trackColor }]}
            onLayout={handleLayout}
        >
            <Animated.View style={[styles.trackFill, { backgroundColor: fillColor }, fillStyle]} />
        </View>
    );
}

export default function StepProgressBar({
    currentStep,
    steps = DEFAULT_STEPS,
}: StepProgressBarProps) {
    const { colors } = useTheme();
    const dynamicStyles = useMemo(() => createDynamicStyles(colors), [colors]);

    return (
        <View style={dynamicStyles.container}>
            <View style={dynamicStyles.labelsRow}>
                {steps.map((label, i) => {
                    const stepNum = i + 1;
                    const isActive = stepNum === currentStep;
                    const isCompleted = stepNum < currentStep;

                    return (
                        <View key={label} style={dynamicStyles.labelWrapper}>
                            <Text
                                style={[
                                    dynamicStyles.label,
                                    isCompleted && dynamicStyles.labelCompleted,
                                    isActive && dynamicStyles.labelActive,
                                ]}
                                numberOfLines={1}
                            >
                                {stepNum}. {label}
                            </Text>
                        </View>
                    );
                })}
            </View>
            <View style={dynamicStyles.trackRow}>
                {steps.map((label, i) => {
                    const stepNum = i + 1;
                    const isFilled = stepNum <= currentStep;
                    const isLast = i === steps.length - 1;

                    return (
                        <View
                            key={label}
                            style={[
                                dynamicStyles.trackSegment,
                                !isLast && dynamicStyles.trackGap,
                            ]}
                        >
                            <AnimatedTrack
                                filled={isFilled}
                                fillColor={colors.accent}
                                trackColor={colors.border}
                            />
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    track: {
        height: 3,
        borderRadius: 1.5,
        overflow: 'hidden',
    },
    trackFill: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        right: 0,
        borderRadius: 1.5,
    },
});

const createDynamicStyles = (colors: ThemeColors) =>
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
            fontFamily: FontFamily.bold,
        },
        labelCompleted: {
            color: colors.secondaryText,
            fontFamily: FontFamily.semiBold,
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
    });
