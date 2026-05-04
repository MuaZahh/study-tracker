import * as Sentry from '@sentry/react-native';
import { Stack, useRouter, useSegments } from 'expo-router';

// ── Sentry crash reporting ────────────────────────────────────────────────────
// Disabled in __DEV__ — only sends reports in production builds.
// Set EXPO_PUBLIC_SENTRY_DSN in .env to enable (create project at sentry.io).
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  enabled: !__DEV__,
  // Sample 20% of performance transactions
  tracesSampleRate: 0.2,
  // Do not attach PII by default
  sendDefaultPii: false,
  beforeSend(event) {
    // Strip identifying fields — we only need user ID for debugging
    if (event.user) {
      const { id } = event.user;
      return { ...event, user: { id } };
    }
    return event;
  },
});
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
} from '@expo-google-fonts/outfit';

import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { ActivityIndicator, AppState, AppStateStatus, StatusBar, StyleSheet, Text, TouchableOpacity, View, LogBox } from 'react-native';
import { AuthProvider, useAuth } from '@/src/components/common/AuthContext';
import { SubscriptionProvider } from '@/src/components/common/SubscriptionContext';
import { ThemeProvider, useTheme } from '@/src/components/common/ThemeContext';
import { AlertProvider } from '@/src/components/common/AlertContext';
import { NetworkProvider } from '@/src/components/common/NetworkProvider';
import { initDeepLinkListener } from '@/src/lib/supabase';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { DarkColors, Typography, Spacing, BorderRadius } from '@/src/constants/theme';
import 'react-native-reanimated';

// ── Global Error Boundary ────────────────────────────────────────────────────

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorMessage: string;
}

class RootErrorBoundary extends Component<{ readonly children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (__DEV__) {
      console.error('[RootErrorBoundary] Render crash:', error.message, info.componentStack);
    }
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } });
  }

  private handleRestart = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <View style={errorBoundaryStyles.container}>
          <Text style={errorBoundaryStyles.title}>Something went wrong</Text>
          <Text style={errorBoundaryStyles.subtitle}>
            An unexpected error occurred. Tap below to restart.
          </Text>
          <TouchableOpacity style={errorBoundaryStyles.button} onPress={this.handleRestart}>
            <Text style={errorBoundaryStyles.buttonText}>Restart</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const errorBoundaryStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    backgroundColor: DarkColors.offWhite,
  },
  title: {
    ...Typography.h2,
    color: DarkColors.primaryText,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    color: DarkColors.secondaryText,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  button: {
    backgroundColor: DarkColors.accent,
    paddingVertical: Spacing.smd,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.full,
  },
  buttonText: {
    ...Typography.button,
    color: DarkColors.accentText,
  },
});

// Suppress harmless SplashScreen error on hot reload
LogBox.ignoreLogs(['No native splash screen registered']);

const originalHandler = ErrorUtils.getGlobalHandler();
ErrorUtils.setGlobalHandler((error, isFatal) => {
  if (error?.message?.includes('No native splash screen registered')) return;
  originalHandler(error, isFatal);
});

SplashScreen.preventAutoHideAsync().catch((err) => { if (__DEV__) console.warn('[SplashScreen]', err); });

function RootNavigator() {
  const { session, loading, pendingOAuthFlow, onboarded } = useAuth();
  const { colors, themeReady, isDark } = useTheme();
  const segments = useSegments();
  const router = useRouter();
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
    return () => {
      cleanup();
    };
  }, []);

  // Hide splash once auth state is resolved — keeps native splash visible
  // instead of flashing an ActivityIndicator
  const splashHiddenRef = useRef(false);
  useEffect(() => {
    if (!loading && themeReady && !splashHiddenRef.current) {
      splashHiddenRef.current = true;
      SplashScreen.hideAsync().catch((err) => { if (__DEV__) console.warn('[SplashScreen]', err); });
    }
  }, [loading, themeReady]);

  useEffect(() => {
    if (loading || !themeReady) return;

    // Block routing during Google OAuth flow — EXCEPT if deep link corrupted
    // the router state (landed on +not-found). In that case, redirect to auth.
    if (pendingOAuthFlow) {
      const onNotFound = (segments as string[]).includes('+not-found');
      if (onNotFound) {
        if (__DEV__) console.log('[Routing] pendingOAuthFlow=true but on +not-found — redirecting to auth');
        router.replace('/(auth)/auth' as any);
        return;
      }
      if (!inAuthGroup) {
        // Deep link navigated away from auth — go back
        if (__DEV__) console.log('[Routing] pendingOAuthFlow=true but not in auth group — redirecting to auth');
        router.replace('/(auth)/auth' as any);
        return;
      }
      if (__DEV__) console.log('[Routing] pendingOAuthFlow=true, blocking');
      return;
    }

    const inTabsGroup = segments[0] === '(tabs)';

    const inOnboarding = segments.join('/').includes('onboarding');

    // Only log when routing will actually DO something (redirect)
    const willRedirect = (!session && !inAuthGroup) ||
      (session && !onboarded && !inAuthGroup && !inOnboarding) ||
      (session && onboarded && inOnboarding) ||
      (session && onboarded && !inTabsGroup && !inOnboarding);
    if (__DEV__ && willRedirect) console.log('[Routing]', { hasSession: !!session, inAuthGroup, inTabsGroup, onboarded, inOnboarding });

    if (!session && !inAuthGroup) {
      // No session → send to auth screen
      router.replace('/(auth)/auth' as any);
    } else if (session && onboarded && inOnboarding) {
      // Onboarded users must never remain in onboarding (avoids destructive re-completion).
      router.replace('/(tabs)' as any);
    } else if (session && !onboarded && !inAuthGroup && !inOnboarding) {
      // Session exists but onboarding not finished (e.g. email sign-up persisted,
      // or Google account still needs questionnaire). Resume onboarding —
      // do not send users to `/auth`; they already have credentials.
      router.replace('/(auth)/onboarding/name' as any);
    } else if (session && onboarded && !inTabsGroup && !inOnboarding) {
      // Fully onboarded user → send to tabs
      router.replace('/(tabs)' as any);
    }
  }, [session, loading, pendingOAuthFlow, onboarded, themeReady, segments]);

  // Block rendering while auth is resolving or theme isn't ready.
  // Show plain background (no spinner) — the home skeleton handles loading UI.
  // pendingOAuthFlow blocks ROUTING (line 173) but NOT rendering —
  // the auth screen needs to be visible so the user can see state ④ (Google confirmation)
  // Also guard when session exists but not onboarded and not yet in (auth) —
  // avoids tabs flashing before redirect to onboarding resume completes
  const showGuard = loading || !themeReady || (!session && !inAuthGroup) || (session && !onboarded && !inAuthGroup);
  if (showGuard) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.offWhite }} />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.offWhite }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />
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

function RootLayout() {
  const [fontsLoaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
  });

  if (!fontsLoaded) return null;

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: DarkColors.offWhite }}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <KeyboardProvider>
            <ThemeProvider>
              <NetworkProvider>
                <AlertProvider>
                  <AuthProvider>
                    <SubscriptionProvider>
                      <RootNavigator />
                    </SubscriptionProvider>
                  </AuthProvider>
                </AlertProvider>
              </NetworkProvider>
            </ThemeProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}

export default Sentry.wrap(RootLayout);
