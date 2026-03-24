import { useRouter, Stack } from 'expo-router';
import { useState, useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius } from '@/src/constants/theme';

/**
 * Delays showing error content to avoid flashing "Page not found" during
 * transient navigations like Google OAuth deep-link redirects
 * (`studytrackerapp://google-auth#...`). The root layout routing guard
 * corrects the route within ~200ms, so a 600ms delay is sufficient.
 */
const SHOW_DELAY_MS = 600;

export default function NotFoundScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [showContent, setShowContent] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowContent(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <Stack.Screen options={{ title: 'Page Not Found', headerShown: false }} />
      <View style={[styles.container, { backgroundColor: colors.offWhite }]}>
        {showContent && (
          <>
            <Text style={[styles.title, { color: colors.primaryText }]}>Page not found</Text>
            <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
              The screen you are looking for does not exist or has been moved.
            </Text>
            <TouchableOpacity style={[styles.button, { backgroundColor: colors.accent }]} onPress={() => router.replace('/(tabs)' as any)}>
              <Text style={[styles.buttonText, { color: colors.accentText }]}>Go to Home</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  title: {
    ...Typography.h2,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  button: {
    paddingVertical: Spacing.smd,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.full,
  },
  buttonText: {
    ...Typography.button,
  },
});
