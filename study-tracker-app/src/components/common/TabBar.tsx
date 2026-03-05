import React, { useMemo, useState, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { Home, BookOpen, Timer, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { FontFamily, ThemeColors } from '@/src/constants/theme';
import { useFAB } from './FABContext';
import { getFocusedRouteNameFromRoute, CommonActions } from '@react-navigation/native';
import { triggerGoHome } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const SETTINGS_BTN_SIZE = 62;
const ICON_SIZE = 20;

const TABS = [
  { icon: Home, label: 'Home', tabIndex: 0 },
  { icon: BookOpen, label: 'Subjects', tabIndex: 1 },
  { icon: Timer, label: 'Timer', tabIndex: null }, // Not wired yet
] as const;

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { onFABPress, isFabVisible, onVisibilityChange } = useFAB();
  const { colors } = useTheme();

  const [showFab, setShowFab] = useState(isFabVisible);
  useEffect(() => {
    setShowFab(isFabVisible());
    return onVisibilityChange(() => setShowFab(isFabVisible()));
  }, [isFabVisible, onVisibilityChange]);

  const bottomOffset = Math.max(insets.bottom, 12);
  const styles = useMemo(() => createStyles(colors, bottomOffset), [colors, bottomOffset]);

  const homeRoute = state.routes[0];
  const subjectsRoute = state.routes[1];
  const settingsRoute = state.routes[2];
  const focusedHomeScreen = getFocusedRouteNameFromRoute(homeRoute) ?? 'index';
  const focusedSubjectsScreen = getFocusedRouteNameFromRoute(subjectsRoute) ?? 'index';
  const focusedSettingsScreen = getFocusedRouteNameFromRoute(settingsRoute) ?? 'index';

  // Determine which visual tab is active: 0=Home, 1=Subjects, settings has no visual tab
  const activeVisualTab = state.index === 0 ? 0 : state.index === 1 ? 1 : -1;

  const resetStackToRoot = (tabIndex: number) => {
    const route = state.routes[tabIndex];
    const stackKey = route.state?.key;
    if (stackKey) {
      navigation.dispatch({
        ...CommonActions.reset({ index: 0, routes: [{ name: 'index' }] }),
        target: stackKey,
      });
    }
  };

  const switchTab = (tabIndex: number) => {
    const route = state.routes[tabIndex];
    const tabNames = ['(home)', '(subjects)', 'settings'];
    perf.start(`nav:${tabNames[state.index]}→${tabNames[tabIndex]}`);

    if (tabIndex === 0) {
      if (state.index === 0 && focusedHomeScreen !== 'index') {
        triggerGoHome();
      } else if (focusedHomeScreen !== 'index') {
        resetStackToRoot(0);
      }
      navigation.navigate(route.name);
    } else if (tabIndex === 1) {
      if (focusedSubjectsScreen !== 'index') {
        resetStackToRoot(1);
      }
      navigation.navigate(route.name);
    } else if (tabIndex === 2) {
      if (focusedSettingsScreen !== 'index') {
        resetStackToRoot(2);
      }
      navigation.navigate(route.name);
    } else {
      navigation.navigate(route.name);
    }
  };

  const handleTabPress = (visualIndex: number) => {
    const tab = TABS[visualIndex];
    if (tab.tabIndex !== null) {
      switchTab(tab.tabIndex);
    }
    // Timer tab (tabIndex === null) is a no-op for now
  };

  const handleSettingsPress = () => {
    switchTab(2);
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      {/* Navigation Pill */}
      <View style={styles.pill}>
        {TABS.map((tab, i) => {
          const isActive = i === activeVisualTab;
          const Icon = tab.icon;
          return (
            <TouchableOpacity
              key={tab.label}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => handleTabPress(i)}
              activeOpacity={0.7}
            >
              <Icon
                size={ICON_SIZE}
                color={isActive ? '#FFFFFF' : colors.gray}
                strokeWidth={2}
              />
              <Text style={[styles.label, isActive ? styles.labelActive : styles.labelInactive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Settings Button */}
      <TouchableOpacity
        style={styles.settingsBtn}
        onPress={handleSettingsPress}
        activeOpacity={0.8}
      >
        <Settings size={26} color="#000000" strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (colors: ThemeColors, bottomOffset: number) =>
  StyleSheet.create({
    wrapper: {
      position: 'absolute',
      bottom: bottomOffset,
      left: 16,
      right: 16,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      zIndex: 100,
      elevation: 10,
    },
    pill: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-evenly',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: 40,
      paddingHorizontal: 8,
      paddingVertical: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 24,
      elevation: 8,
      marginRight: 12,
    },
    tab: {
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: 2,
      paddingVertical: 5,
      paddingHorizontal: 14,
      borderRadius: 20,
    },
    tabActive: {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    label: {
      fontSize: 10,
    },
    labelActive: {
      fontFamily: FontFamily.semiBold,
      color: '#FFFFFF',
    },
    labelInactive: {
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
    settingsBtn: {
      width: SETTINGS_BTN_SIZE,
      height: SETTINGS_BTN_SIZE,
      borderRadius: SETTINGS_BTN_SIZE / 2,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#FFFFFF',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 24,
      elevation: 8,
    },
  });
