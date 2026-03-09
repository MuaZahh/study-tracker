import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function HomeLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.offWhite },
        // Android default slide shows white gap between screens;
        // use simple fade to avoid it while keeping slide on iOS
        animation: 'default',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="subject/[id]" />
      <Stack.Screen name="study-flashcards" />
    </Stack>
  );
}
