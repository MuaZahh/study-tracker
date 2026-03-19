import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function TimerLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.offWhite },
        animation: 'default',
      }}
    >
      <Stack.Screen name="index" options={{ animation: 'none' }} />
    </Stack>
  );
}
