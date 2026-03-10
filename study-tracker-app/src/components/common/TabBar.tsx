import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Text, LayoutChangeEvent } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import {House, Books, Timer, Gear, Plus} from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { FontFamily, ThemeColors, Typography } from '@/src/constants/theme';
import { useFAB } from './FABContext';
import { getFocusedRouteNameFromRoute, CommonActions } from '@react-navigation/native';
import { triggerGoHome } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import { useThrottledPress } from '@/src/lib/useThrottledPress';
import { sw, ms } from '@/src/constants/responsive';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const ICON_SIZE = ms(20, 0.3);

const TABS = [
  { icon: House, label: 'Home', tabIndex: 1 },
  { icon: Books, label: 'Subjects', tabIndex: 2 },
  { icon: Timer, label: 'Timer', tabIndex: 0 },
] as const;

const TIMING_CONFIG = { duration: 300, easing: Easing.inOut(Easing.ease) };

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { onFABPress, isFabVisible, onVisibilityChange } = useFAB();
  const { colors } = useTheme();

  const [showFab, setShowFab] = useState(isFabVisible);
  useEffect(() => {
    setShowFab(isFabVisible());
    return onVisibilityChange(() => setShowFab(isFabVisible()));
  }, [isFabVisible, onVisibilityChange]);

  const bottomOffset = Math.max(insets.bottom - 24, 4);
  const topOffset = insets.top + 4;
  const styles = useMemo(() => createStyles(colors, bottomOffset, topOffset), [colors, bottomOffset, topOffset]);

  const timerRoute = state.routes[0];
  const homeRoute = state.routes[1];
  const subjectsRoute = state.routes[2];
  const settingsRoute = state.routes[3];
  const focusedHomeScreen = getFocusedRouteNameFromRoute(homeRoute) ?? 'index';
  const focusedSubjectsScreen = getFocusedRouteNameFromRoute(subjectsRoute) ?? 'index';
  const focusedTimerScreen = getFocusedRouteNameFromRoute(timerRoute) ?? 'index';
  const focusedSettingsScreen = getFocusedRouteNameFromRoute(settingsRoute) ?? 'index';

  // Detect if we're on a subject detail screen (in either home or subjects stack)
  const isOnSubjectDetail =
    (state.index === 1 && focusedHomeScreen !== 'index') ||
    (state.index === 2 && focusedSubjectsScreen !== 'index');

  // Hide tab bar entirely when studying flashcards
  const isStudyMode =
    (state.index === 1 && focusedHomeScreen === 'study-flashcards') ||
    (state.index === 2 && focusedSubjectsScreen === 'study-flashcards');

  // Determine which visual tab is active: visual 0=House, 1=Subjects, 2=Timer; settings has no visual tab
  // Route order: 0=timer, 1=home, 2=subjects, 3=settings
  const ROUTE_TO_VISUAL: Record<number, number> = { 0: 2, 1: 0, 2: 1 };
  const activeVisualTab = ROUTE_TO_VISUAL[state.index] ?? -1;

  // Sliding highlight animation
  const tabLayouts = useRef<{ x: number; y: number; width: number; height: number }[]>([]);
  const highlightX = useSharedValue(0);
  const highlightY = useSharedValue(0);
  const highlightW = useSharedValue(0);
  const highlightH = useSharedValue(0);
  const highlightOpacity = useSharedValue(activeVisualTab >= 0 ? 1 : 0);
  const hasInitialized = useRef(false);

  const handleTabLayout = useCallback((index: number, e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    tabLayouts.current[index] = { x, y, width, height };

    // Once we have all layouts, position highlight on the active tab
    if (tabLayouts.current.filter(Boolean).length === TABS.length && !hasInitialized.current) {
      hasInitialized.current = true;
      if (activeVisualTab >= 0) {
        const layout = tabLayouts.current[activeVisualTab];
        highlightX.value = layout.x;
        highlightY.value = layout.y;
        highlightW.value = layout.width;
        highlightH.value = layout.height;
        highlightOpacity.value = 1;
      }
    }
  }, [activeVisualTab, highlightX, highlightY, highlightW, highlightH, highlightOpacity]);

  // Animate highlight when active tab changes
  useEffect(() => {
    if (!hasInitialized.current) return;
    if (activeVisualTab >= 0 && tabLayouts.current[activeVisualTab]) {
      const layout = tabLayouts.current[activeVisualTab];
      highlightX.value = withTiming(layout.x, TIMING_CONFIG);
      highlightY.value = withTiming(layout.y, TIMING_CONFIG);
      highlightW.value = withTiming(layout.width, TIMING_CONFIG);
      highlightH.value = withTiming(layout.height, TIMING_CONFIG);
      highlightOpacity.value = withTiming(1, TIMING_CONFIG);
    } else {
      highlightOpacity.value = withTiming(0, TIMING_CONFIG);
    }
  }, [activeVisualTab, highlightX, highlightY, highlightW, highlightH, highlightOpacity]);

  const highlightStyle = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    left: highlightX.value,
    top: highlightY.value,
    width: highlightW.value,
    height: highlightH.value,
    borderRadius: 24,
    backgroundColor: colors.accent + '14',
    opacity: highlightOpacity.value,
  }));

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
    if (tabIndex === state.index) {
      // Already on this tab — reset its stack to root if needed
      if (tabIndex === 1 && focusedHomeScreen !== 'index') {
        triggerGoHome();
      } else if (tabIndex === 2 && focusedSubjectsScreen !== 'index') {
        resetStackToRoot(2);
      } else if (tabIndex === 0 && focusedTimerScreen !== 'index') {
        resetStackToRoot(0);
      } else if (tabIndex === 3 && focusedSettingsScreen !== 'index') {
        resetStackToRoot(3);
      }
      return;
    }

    const route = state.routes[tabIndex];
    const tabNames = ['(timer)', '(home)', '(subjects)', 'settings'];
    perf.start(`nav:${tabNames[state.index]}→${tabNames[tabIndex]}`);
    // Reset the target tab's stack to root before switching
    resetStackToRoot(tabIndex);
    navigation.navigate(route.name);
  };

  const handleTabPress = useThrottledPress((visualIndex: number) => {
    const tab = TABS[visualIndex];
    if (tab.tabIndex !== null) {
      switchTab(tab.tabIndex);
    }
  }, 350);

  // Hide tab bar entirely when studying flashcards — placed after all hooks
  if (isStudyMode) return null;

  return (
    <>
      {/* FAB button at top-right when on subject detail */}
      {isOnSubjectDetail && showFab && (
        <View style={styles.fabOnly} pointerEvents="box-none">
          <TouchableOpacity
            style={styles.fabSmall}
            onPress={onFABPress}
            activeOpacity={0.8}
          >
            <Plus size={20} color={colors.primaryText} />
          </TouchableOpacity>
        </View>
      )}

      {/* Tab bar — always visible */}
      <View style={styles.wrapper} pointerEvents="box-none">
        {/* Navigation Pill */}
        <View style={styles.pill}>
          <Animated.View style={highlightStyle} />
          {TABS.map((tab, i) => {
            const isActive = i === activeVisualTab;
            const Icon = tab.icon;
            return (
              <TouchableOpacity
                key={tab.label}
                style={styles.tab}
                onPress={() => handleTabPress(i)}
                onLayout={(e) => handleTabLayout(i, e)}
                activeOpacity={0.7}
              >
                <Icon
                  size={ICON_SIZE}
                  color={isActive ? colors.accent : colors.gray}
                />
                <Text style={[styles.label, isActive ? styles.labelActive : styles.labelInactive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Settings Button — separate white circle */}
        <TouchableOpacity
          style={styles.settingsBtn}
          onPress={() => switchTab(3)}
          activeOpacity={0.7}
        >
          <Gear size={ms(30, 0.3)} color={'#555555'} />
        </TouchableOpacity>
      </View>
    </>
  );
}

const createStyles = (colors: ThemeColors, bottomOffset: number, topOffset: number) =>
  StyleSheet.create({
    wrapper: {
      position: 'absolute',
      bottom: bottomOffset,
      left: sw(16),
      right: sw(16),
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(10),
      zIndex: 100,
      elevation: 10,
    },
    fabOnly: {
      position: 'absolute',
      top: topOffset,
      right: sw(16),
      zIndex: 100,
      elevation: 10,
    },
    pill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderRadius: ms(40),
      paddingHorizontal: sw(20),
      paddingVertical: ms(12, 0.3),
      gap: sw(20),
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 24,
      elevation: 8,
    },
    tab: {
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: ms(4),
      paddingVertical: ms(6, 0.3),
      paddingHorizontal: sw(12),
      borderRadius: ms(24),
    },
    label: {
      fontSize: ms(10, 0.3),
      fontFamily: FontFamily.medium,
    },
    labelActive: {
      fontFamily: FontFamily.semiBold,
      color: colors.accent,
    },
    labelInactive: {
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
    settingsBtn: {
      width: ms(72, 0.3),
      height: ms(72, 0.3),
      borderRadius: ms(36, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 24,
      elevation: 8,
    },
    fabSmall: {
      width: ms(40, 0.3),
      height: ms(40, 0.3),
      borderRadius: ms(20, 0.3),
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 6,
    },
  });
