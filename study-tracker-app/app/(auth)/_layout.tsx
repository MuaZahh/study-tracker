import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProvider } from '@/src/components/onboarding/OnboardingContext';

export default function AuthLayout() {
  const { colors } = useTheme();
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.offWhite } }}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="auth-choice" />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="reset-password" />
      </Stack>
    </OnboardingProvider>
  );
}
