import React from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '@/src/components/common/TabBar';
import { FABProvider } from '@/src/components/common/FABContext';
import { SubjectsProvider } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';

export default function TabLayout() {
  const { colors } = useTheme();
  return (
    <SubjectsProvider>
      <FABProvider>
        <Tabs
          tabBar={(props) => <TabBar {...props} />}
          sceneStyle={{ backgroundColor: colors.offWhite }}
          screenOptions={{
            headerShown: false,
            tabBarStyle: { display: 'none' as const },
          }}
        >
          <Tabs.Screen name="(home)" options={{ title: 'Home' }} />
          <Tabs.Screen name="settings" options={{ title: 'Settings', lazy: false }} />
        </Tabs>
      </FABProvider>
    </SubjectsProvider>
  );
}
