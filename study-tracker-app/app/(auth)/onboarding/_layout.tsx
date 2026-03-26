import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function OnboardingLayout() {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    return (
        <View style={{ flex: 1, backgroundColor: colors.offWhite, paddingTop: insets.top }}>
            <Stack
                screenOptions={{
                    headerShown: false,
                    gestureEnabled: false,
                    animation: 'fade',
                    contentStyle: { backgroundColor: colors.offWhite },
                }}
            >
                <Stack.Screen name="step1-feeling" />
                <Stack.Screen name="step2-struggles" />
                <Stack.Screen name="step3-motivation" />
                <Stack.Screen name="step4-success" />
                <Stack.Screen name="step5-revision" />
                <Stack.Screen name="step6-boards" />
                <Stack.Screen name="step7-subjects" />
                <Stack.Screen name="step8-timezone" />
                <Stack.Screen name="step9-goals" />
                <Stack.Screen name="step10-summary" />
                <Stack.Screen name="step11-paywall" />
                <Stack.Screen name="step12-complete" options={{ gestureEnabled: false }} />
            </Stack>
        </View>
    );
}
