import React from 'react';
import { View } from 'react-native';
import { Stack, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/components/common/ThemeContext';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

const STEP_MAP: Record<string, number> = {
    'step1-boards': 1,    // Boards + Subjects
    'step2-subjects': 2,  // Timezone (content moved)
    'step3-timezone': 3,  // Customize (content moved)
    'step4-complete': 3,  // Complete — keeps bar at 3 (final content step)
};

export default function OnboardingLayout() {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const segments = useSegments();
    // Last segment is the screen name within the onboarding group
    const screenName = segments[segments.length - 1] ?? 'step1-boards';
    const currentStep = STEP_MAP[screenName] ?? 1;

    return (
        <View style={{ flex: 1, backgroundColor: colors.offWhite, paddingTop: insets.top }}>
            <StepProgressBar currentStep={currentStep} />
            <Stack
                screenOptions={{
                    headerShown: false,
                    gestureEnabled: false,
                    animation: 'fade',
                    contentStyle: { backgroundColor: colors.offWhite },
                }}
            >
                <Stack.Screen name="step1-boards" />
                <Stack.Screen name="step2-subjects" />
                <Stack.Screen name="step3-timezone" />
                <Stack.Screen name="step4-complete" options={{ gestureEnabled: false }} />
            </Stack>
        </View>
    );
}
