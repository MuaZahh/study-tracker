import { Stack } from 'expo-router';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function SubjectsLayout() {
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
      <Stack.Screen name="subject/[id]" dangerouslySingular={() => String(Date.now())} />
      <Stack.Screen name="study-flashcards" />
      <Stack.Screen name="study-learn" />
      <Stack.Screen name="study-match" />
    </Stack>
  );
}
