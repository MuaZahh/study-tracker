import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import * as Linking from 'expo-linking';
import { useEffect, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ActivityIndicator, View, LogBox } from 'react-native';
import { AuthProvider, useAuth } from '@/src/components/common/AuthContext';
import { ThemeProvider, useTheme } from '@/src/components/common/ThemeContext';
import { AlertProvider } from '@/src/components/common/AlertContext';
import { SubscriptionProvider } from '@/src/components/common/SubscriptionContext';
import { initDeepLinkListener, isResetPasswordUrl } from '@/src/lib/supabase';
import { initAds, cleanupAds } from '@/src/services/adService';
import 'react-native-reanimated';

export { ErrorBoundary } from 'expo-router';

// Suppress harmless SplashScreen error on hot reload
LogBox.ignoreLogs(['No native splash screen registered']);

const originalHandler = ErrorUtils.getGlobalHandler();
ErrorUtils.setGlobalHandler((error, isFatal) => {
  if (error?.message?.includes('No native splash screen registered')) return;
  originalHandler(error, isFatal);
});

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { session, loading, onboarded } = useAuth();
  const { colors, themeReady } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  const pendingResetRef = useRef(false);

  // Initialize ads SDK
  useEffect(() => {
    initAds();
    return () => cleanupAds();
  }, []);

  // Initialize deep link listener
  useEffect(() => {
    const cleanup = initDeepLinkListener();

    // Check if app was opened via a reset-password deep link
    Linking.getInitialURL().then((url) => {
      if (url && isResetPasswordUrl(url)) {
        pendingResetRef.current = true;
      }
    });

    // Listen for reset-password links while app is open
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (isResetPasswordUrl(url)) {
        pendingResetRef.current = true;
      }
    });

    return () => {
      cleanup();
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (loading || !themeReady) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    } else if (session && pendingResetRef.current) {
      // User arrived via password reset link — send to reset screen
      pendingResetRef.current = false;
      router.replace('/(auth)/reset-password');
    } else if (session && onboarded && inAuthGroup) {
      // Signed in and onboarded but on auth screen → go home
      router.replace('/(tabs)');
    }
  }, [session, loading, onboarded, segments]);

  if (loading || !themeReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.offWhite }}>
        <ActivityIndicator size="large" color={colors.focusBlue} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.offWhite } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
      <ThemeProvider>
        <AlertProvider>
          <AuthProvider>
            <SubscriptionProvider>
              <RootNavigator />
            </SubscriptionProvider>
          </AuthProvider>
        </AlertProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
