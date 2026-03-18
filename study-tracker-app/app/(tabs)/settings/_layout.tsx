import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function SettingsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.offWhite },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="account" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="change-password" />
      <Stack.Screen name="help-feedback" />
      <Stack.Screen name="performance" />
      <Stack.Screen name="manage-subjects" />
      <Stack.Screen name="todays-plan" />
      <Stack.Screen name="insights-dashboard" />
    </Stack>
  );
}
