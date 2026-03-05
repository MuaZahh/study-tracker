import React, { useMemo, useState, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { Home, Settings, Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { Typography, ThemeColors } from '@/src/constants/theme';
import { useFAB } from './FABContext';
import { getFocusedRouteNameFromRoute, CommonActions } from '@react-navigation/native';
import { triggerGoHome } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const FAB_SIZE = 60;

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
  const settingsRoute = state.routes[1];
  const focusedHomeScreen = getFocusedRouteNameFromRoute(homeRoute) ?? 'index';
  const focusedSettingsScreen = getFocusedRouteNameFromRoute(settingsRoute) ?? 'index';

  const isOnHomeRoot = state.index === 0 && focusedHomeScreen === 'index';
  const isOnSettingsRoot = state.index === 1 && focusedSettingsScreen === 'index';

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
    const fromTab = state.index === 0 ? 'home' : 'settings';
    const toTab = tabIndex === 0 ? 'home' : 'settings';
    perf.start(`nav:${fromTab}→${toTab}`);

    if (tabIndex === 0) {
      if (state.index === 0 && focusedHomeScreen !== 'index') {
        triggerGoHome();
      } else if (focusedHomeScreen !== 'index') {
        resetStackToRoot(0);
      }
      navigation.navigate(route.name);
    } else if (tabIndex === 1) {
      if (focusedSettingsScreen !== 'index') {
        resetStackToRoot(1);
      }
      navigation.navigate(route.name);
    } else {
      navigation.navigate(route.name);
    }
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      {/* Navigation Pill */}
      <View style={styles.pill}>
        <TouchableOpacity style={styles.tab} onPress={() => switchTab(0)}>
          <Home
            size={24}
            color={isOnHomeRoot ? colors.focusBlue : colors.secondaryText}
            fill={isOnHomeRoot ? `${colors.focusBlue}20` : 'none'}
          />
          <Text
            style={[
              styles.label,
              { color: isOnHomeRoot ? colors.focusBlue : colors.secondaryText },
            ]}
          >
            Home
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tab} onPress={() => switchTab(1)}>
          <Settings
            size={24}
            color={isOnSettingsRoot ? colors.focusBlue : colors.secondaryText}
            fill={isOnSettingsRoot ? `${colors.focusBlue}20` : 'none'}
          />
          <Text
            style={[
              styles.label,
              { color: isOnSettingsRoot ? colors.focusBlue : colors.secondaryText },
            ]}
          >
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {/* Floating Action Button */}
      {showFab && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.focusBlue }]}
          onPress={onFABPress}
          activeOpacity={0.8}
        >
          <Plus size={28} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors, bottomOffset: number) =>
  StyleSheet.create({
    wrapper: {
      position: 'absolute',
      bottom: bottomOffset,
      left: 20,
      right: 20,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      zIndex: 100,
      elevation: 10,
    },
    pill: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-around',
      alignItems: 'center',
      backgroundColor: colors.tabBarBackground,
      borderRadius: 40,
      paddingHorizontal: 24,
      paddingVertical: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 5,
      marginRight: 12,
    },
    tab: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 4,
      paddingHorizontal: 16,
    },
    label: {
      ...Typography.tabLabel,
      marginTop: 4,
    },
    fab: {
      width: FAB_SIZE,
      height: FAB_SIZE,
      borderRadius: FAB_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.focusBlue,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 5,
    },
  });
