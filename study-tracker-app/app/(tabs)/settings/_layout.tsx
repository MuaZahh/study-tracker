import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function SettingsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.offWhite },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="account" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="change-password" />
      <Stack.Screen name="help-feedback" />
      <Stack.Screen name="manage-subjects" />
      <Stack.Screen name="todays-plan" />
      <Stack.Screen name="insights-dashboard" />
      <Stack.Screen name="customization" />
      <Stack.Screen name="legal" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="timezone" />
    </Stack>
  );
}
