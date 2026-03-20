import React, { useMemo, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Text, LayoutChangeEvent } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { House, Books, Timer, Gear } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { FontFamily, ThemeColors } from '@/src/constants/theme';
import { tabBarTranslateY } from './FABContext';
import { getFocusedRouteNameFromRoute, StackActions } from '@react-navigation/native';
import { sw, ms } from '@/src/constants/responsive';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const ICON_SIZE = ms(20, 0.3);
const HIGHLIGHT_RADIUS = ms(24, 0.2);

// Visual tabs in display order. tabIndex = route index in Tabs navigator.
// Route order in _layout.tsx: 0=(home), 1=(subjects), 2=(timer), 3=settings
const TABS = [
  { icon: House, label: 'Home', tabIndex: 0, testID: 'tab.home' },
  { icon: Books, label: 'Subjects', tabIndex: 1, testID: 'tab.subjects' },
  { icon: Timer, label: 'Timer', tabIndex: 2, testID: 'tab.timer' },
] as const;

const TIMING_CONFIG = { duration: 250, easing: Easing.bezier(0.23, 1, 0.32, 1) };

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  // Tab bar slides down + fades when hidden
  const tabBarAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withTiming(tabBarTranslateY.value, { duration: 350, easing: Easing.bezier(0.32, 0.72, 0, 1) }) },
    ],
    opacity: withTiming(tabBarTranslateY.value > 0 ? 0 : 1, { duration: 300, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
  }));

  const bottomOffset = Math.max(insets.bottom - 8, 12);
  const styles = useMemo(() => createStyles(colors, bottomOffset), [colors, bottomOffset]);

  // Get focused screen names for each tab
  const focusedScreens = useMemo(() => {
    return state.routes.map((r) => getFocusedRouteNameFromRoute(r) ?? 'index');
  }, [state]);

  // Visual tab mapping: route index → visual index
  const ROUTE_TO_VISUAL: Record<number, number> = { 0: 0, 1: 1, 2: 2 };
  const activeVisualTab = ROUTE_TO_VISUAL[state.index] ?? -1;

  // Hide when in study modes (flashcards, learn, match)
  const STUDY_SCREENS = new Set(['study-flashcards', 'study-learn', 'study-match']);
  const isStudyMode =
    (state.index === 0 && STUDY_SCREENS.has(focusedScreens[0])) ||
    (state.index === 1 && STUDY_SCREENS.has(focusedScreens[1]));

  // Sliding highlight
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
    borderRadius: HIGHLIGHT_RADIUS,
    backgroundColor: colors.accent + '14',
    opacity: highlightOpacity.value,
  }));

  // ── Simple, safe tab switching ──────────────────────────────────────────────
  // popToTop is safe — it just pops screens, never corrupts state.
  // We ONLY pop the tab we're navigating TO (so it shows its index).
  // We do NOT touch other tabs — they keep their state until visited.
  const switchTab = useCallback((tabIndex: number) => {
    const targetRoute = state.routes[tabIndex];
    const targetStack = targetRoute.state;
    const isNested = targetStack && (targetStack.index ?? 0) > 0;

    if (tabIndex === state.index) {
      // Same tab — pop to root if nested
      if (isNested && targetStack?.key) {
        navigation.dispatch({
          ...StackActions.popToTop(),
          target: targetStack.key,
        });
      }
      return;
    }

    // Different tab — navigate to it, pop it to root
    if (isNested && targetStack?.key) {
      navigation.dispatch({
        ...StackActions.popToTop(),
        target: targetStack.key,
      });
    }
    navigation.navigate(targetRoute.name);
  }, [state, navigation]);

  const lastPressTime = useRef(0);
  const handleTabPress = useCallback((visualIndex: number) => {
    const now = Date.now();
    if (now - lastPressTime.current < 350) return;
    lastPressTime.current = now;
    const tab = TABS[visualIndex];
    switchTab(tab.tabIndex);
  }, [switchTab]);

  if (isStudyMode) return null;

  return (
    <Animated.View style={[styles.wrapper, tabBarAnimStyle]} pointerEvents="box-none">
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
              testID={tab.testID}
            >
              <Icon size={ICON_SIZE} color={isActive ? colors.accent : colors.gray} />
              <Text style={[styles.label, isActive ? styles.labelActive : styles.labelInactive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.settingsBtn}
        onPress={() => switchTab(3)}
        activeOpacity={0.7}
        testID="tab.settings"
      >
        <Gear size={ms(30, 0.3)} color={'#555555'} />
      </TouchableOpacity>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors, bottomOffset: number) =>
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
  });
