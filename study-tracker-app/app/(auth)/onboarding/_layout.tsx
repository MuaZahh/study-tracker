import React from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function OnboardingLayout() {
    const { colors } = useTheme();
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                gestureEnabled: false, // Prevent swiping back
                animation: 'fade', // Fade transition so the progress bar doesn't slide
                contentStyle: { backgroundColor: colors.offWhite },
            }}
        >
            <Stack.Screen name="step1-boards" />
            <Stack.Screen name="step2-subjects" />
            <Stack.Screen name="step3-timezone" />
            <Stack.Screen name="step4-complete" options={{ gestureEnabled: false }} />
        </Stack>
    );
}
