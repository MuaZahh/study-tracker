import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProvider } from '@/src/components/onboarding/OnboardingContext';

export default function AuthLayout() {
  const { colors } = useTheme();
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.offWhite }, animation: 'slide_from_right' }}>
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        <Stack.Screen name="auth-choice" />
        <Stack.Screen name="sign-up" options={{ animation: 'fade' }} />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="reset-password" />
      </Stack>
    </OnboardingProvider>
  );
}
