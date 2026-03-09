import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function SubjectsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.offWhite },
        animation: 'default',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="subject/[id]" />
      <Stack.Screen name="study-flashcards" />
    </Stack>
  );
}
