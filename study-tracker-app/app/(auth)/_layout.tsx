import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProvider } from '@/src/components/onboarding/OnboardingContext';

export default function AuthLayout() {
  const { colors } = useTheme();
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.offWhite }, animation: 'slide_from_right' }}>
        <Stack.Screen name="auth" options={{ animation: 'fade' }} />
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        <Stack.Screen name="sign-up" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="terms" />
        <Stack.Screen name="privacy" />
      </Stack>
    </OnboardingProvider>
  );
}
