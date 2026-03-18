import React from 'react';
import { View, Dimensions, Easing } from 'react-native';
import { Tabs } from 'expo-router';
import { TabBar } from '@/src/components/common/TabBar';
import { FABProvider } from '@/src/components/common/FABContext';
import { SubjectsProvider } from '@/src/components/common/SubjectsContext';
import { SubscriptionProvider } from '@/src/components/common/SubscriptionContext';
import { BootProvider } from '@/src/lib/BootContext';
import { useTheme } from '@/src/components/common/ThemeContext';
const { width: SCREEN_WIDTH } = Dimensions.get('window');

/** Horizontal slide — direction determined by tab index relative to active tab.
 *  progress: -1 (left of active) → 0 (active) → +1 (right of active) */
function forHorizontalSlide({
  current,
}: { current: { progress: import('react-native').Animated.Value } }) {
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange: [-1, -0.5, 0, 0.5, 1],
        outputRange: [0, 0.8, 1, 0.8, 0],
      }),
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
          }),
        },
      ],
    },
  };
}

export default function TabLayout() {
  const { colors } = useTheme();
  return (
    <SubjectsProvider>
      <BootProvider>
        <SubscriptionProvider>
        <FABProvider>
          <View style={{ flex: 1, backgroundColor: colors.offWhite }}>
            <Tabs
              tabBar={(props) => <TabBar {...props} />}
              screenOptions={{
                headerShown: false,
                tabBarStyle: { display: 'none' as const },
                sceneStyleInterpolator: forHorizontalSlide,
                transitionSpec: {
                  animation: 'timing',
                  config: {
                    duration: 280,
                    easing: Easing.bezier(0.23, 1, 0.32, 1),
                  },
                },
                sceneStyle: { backgroundColor: colors.offWhite },
              }}
            >
              <Tabs.Screen name="(home)" options={{ title: 'Home' }} />
              <Tabs.Screen name="(subjects)" options={{ title: 'Subjects', lazy: false }} />
              <Tabs.Screen name="(timer)" options={{ title: 'Timer' }} />
              <Tabs.Screen name="settings" options={{ title: 'Settings', lazy: false }} />
            </Tabs>
          </View>
        </FABProvider>
        </SubscriptionProvider>
      </BootProvider>
    </SubjectsProvider>
  );
}
