import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { TabBar } from '@/src/components/common/TabBar';
import { FABProvider } from '@/src/components/common/FABContext';
import { SubjectsProvider } from '@/src/components/common/SubjectsContext';
import { SubscriptionProvider, useSubscription } from '@/src/components/common/SubscriptionContext';
import { BootProvider } from '@/src/lib/BootContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { PREMIUM_THEMES } from '@/src/constants/theme';

/**
 * Reverts a premium theme to 'dark' when the user's Recall+ subscription expires.
 * Must be rendered inside both ThemeProvider and SubscriptionProvider.
 *
 * Uses a wasPro ref to track the previous isPro value so the guard only fires
 * on a genuine true→false transition. This prevents transient flickers — e.g.
 * when refreshCredits() calls fetchProfile() mid-session and the Supabase DB row
 * hasn't been updated yet by the RevenueCat webhook — from incorrectly resetting
 * a premium theme back to dark.
 */
function ThemeGuard() {
  const { theme, setTheme } = useTheme();
  const { isPro, loading } = useSubscription();
  const wasProRef = useRef(isPro);

  useEffect(() => {
    if (loading) return;

    const wasProPrev = wasProRef.current;
    wasProRef.current = isPro;

    // Only revert if isPro transitioned from true→false (not on initial load or
    // transient flickers during background refreshes).
    if (wasProPrev && !isPro && PREMIUM_THEMES.has(theme)) {
      setTheme('dark');
    }
  }, [isPro, loading, theme, setTheme]);

  return null;
}

export default function TabLayout() {
  const { colors } = useTheme();
  return (
    <SubjectsProvider>
      <BootProvider>
        <SubscriptionProvider>
        <ThemeGuard />
        <FABProvider>
          <View style={{ flex: 1, backgroundColor: colors.offWhite }}>
            <Tabs
              tabBar={(props) => <TabBar {...props} />}
              screenOptions={{
                headerShown: false,
                tabBarStyle: { display: 'none' as const },
                animation: 'none',
                freezeOnBlur: true,
                sceneStyle: { backgroundColor: colors.offWhite },
              }}
            >
              <Tabs.Screen name="(home)" options={{ title: 'Home', lazy: false }} />
              <Tabs.Screen name="(subjects)" options={{ title: 'Subjects', lazy: false }} />
              <Tabs.Screen name="(timer)" options={{ title: 'Timer', lazy: false }} />
              <Tabs.Screen name="settings" options={{ title: 'Settings', lazy: false }} />
            </Tabs>
          </View>
        </FABProvider>
        </SubscriptionProvider>
      </BootProvider>
    </SubjectsProvider>
  );
}
