import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
} from '@expo-google-fonts/outfit';

import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { ActivityIndicator, AppState, AppStateStatus, StyleSheet, View, LogBox } from 'react-native';
import { AuthProvider, useAuth } from '@/src/components/common/AuthContext';
import { ThemeProvider, useTheme } from '@/src/components/common/ThemeContext';
import { AlertProvider } from '@/src/components/common/AlertContext';
import { NetworkProvider } from '@/src/components/common/NetworkProvider';
import { initDeepLinkListener, isResetPasswordUrl } from '@/src/lib/supabase';
import { KeyboardProvider } from 'react-native-keyboard-controller';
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
  const inAuthGroup = segments[0] === '(auth)';
  const [isBackground, setIsBackground] = useState(false);


  // Blur overlay when app goes to background (protects app switcher thumbnail)
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      setIsBackground(nextState === 'inactive' || nextState === 'background');
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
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

  // Hide splash once auth state is resolved — keeps native splash visible
  // instead of flashing an ActivityIndicator
  const splashHiddenRef = useRef(false);
  useEffect(() => {
    if (!loading && themeReady && !splashHiddenRef.current) {
      splashHiddenRef.current = true;
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading, themeReady]);

  useEffect(() => {
    if (loading || !themeReady) return;

    // 3-rule routing: session × onboarded → destination
    if (!session && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    } else if (session && pendingResetRef.current) {
      pendingResetRef.current = false;
      router.replace('/(auth)/reset-password');
    } else if (session && !onboarded && !inAuthGroup) {
      // Session exists but onboarding incomplete (e.g. Google OAuth created
      // the account, app reloaded mid-onboarding) → back to auth flow.
      router.replace('/(auth)/sign-in');
    } else if (session && onboarded && inAuthGroup) {
      // Onboarding complete → go to main app.
      router.replace('/(tabs)' as any);
    }
  }, [session, loading, onboarded, themeReady, segments]);

  // Show nothing while loading OR while a redirect is pending (prevents home screen flash)
  if (loading || !themeReady || (!session && !inAuthGroup)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.offWhite }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.offWhite } }}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="+not-found" />
      </Stack>
      {isBackground && (
        <View style={[styles.backgroundOverlay, { backgroundColor: colors.offWhite }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backgroundOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
  });

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <KeyboardProvider>
          <ThemeProvider>
            <NetworkProvider>
              <AlertProvider>
                <AuthProvider>
                  <RootNavigator />
                </AuthProvider>
              </AlertProvider>
            </NetworkProvider>
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
