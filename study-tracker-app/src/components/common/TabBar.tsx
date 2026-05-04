import React, { useMemo, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Text, LayoutChangeEvent } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { House, Books, Timer, Gear } from 'phosphor-react-native';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
import { useTheme } from './ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { FontFamily, Spacing, ThemeColors, ThemeShadows } from '@/src/constants/theme';
import { tabBarTranslateY } from './FABContext';
import { getFocusedRouteNameFromRoute, CommonActions } from '@react-navigation/native';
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
  const bottomInset = useBottomObstructionInset();
  const { colors, shadows } = useTheme();

  // Tab bar slides down + fades when hidden
  const tabBarAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withTiming(tabBarTranslateY.value, { duration: 350, easing: Easing.bezier(0.32, 0.72, 0, 1) }) },
    ],
    opacity: withTiming(tabBarTranslateY.value > 0 ? 0 : 1, { duration: 300, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
  }));

  const bottomOffset = Math.max(bottomInset, Spacing.smd);
  const styles = useMemo(() => createStyles(colors, bottomOffset, shadows), [colors, bottomOffset, shadows]);

  // Slide tab bar off-screen when keyboard opens (composes with FABContext.setTabBarHidden).
  // Writes directly to the shared `tabBarTranslateY` — same mechanism FABContext uses.
  useKeyboardHandler(
    {
      onMove: (e) => {
        'worklet';
        tabBarTranslateY.value = e.height > 0 ? 200 : 0;
      },
      onEnd: (e) => {
        'worklet';
        tabBarTranslateY.value = e.height > 0 ? 200 : 0;
      },
    },
    [],
  );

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

  // Hide when in settings sub-screens that explicitly hide the tab bar
  const SETTINGS_HIDDEN_SCREENS = new Set(['manage-subjects']);
  const isHiddenSettingsScreen = state.index === 3 && SETTINGS_HIDDEN_SCREENS.has(focusedScreens[3]);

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

  // ── Tab switching with instant reset ────────────────────────────────────────
  // Reset a tab's nested stack to its root instantly (no animation).
  // CommonActions.reset targeted at the nested stack key replaces state in-place.
  const resetTabToRoot = useCallback((route: typeof state.routes[number]) => {
    const nestedState = route.state;
    if (nestedState && (nestedState.index ?? 0) > 0 && nestedState.key) {
      const firstRoute = nestedState.routes[0];
      navigation.dispatch({
        ...CommonActions.reset({
          index: 0,
          routes: [{ name: firstRoute.name }],
        }),
        target: nestedState.key,
      });
    }
  }, [navigation]);

  const switchTab = useCallback((tabIndex: number) => {
    const targetRoute = state.routes[tabIndex];

    if (tabIndex === state.index) {
      // Same tab — reset to root if nested
      resetTabToRoot(targetRoute);
      return;
    }

    // Different tab — reset ALL other tabs to root, then navigate
    for (let i = 0; i < state.routes.length; i++) {
      if (i !== tabIndex) {
        resetTabToRoot(state.routes[i]);
      }
    }
    // Also reset target tab if it has nested screens
    resetTabToRoot(targetRoute);
    navigation.navigate(targetRoute.name);
  }, [state, navigation, resetTabToRoot]);

  const lastPressTime = useRef(0);
  const handleTabPress = useCallback((visualIndex: number) => {
    const now = Date.now();
    if (now - lastPressTime.current < 350) return;
    lastPressTime.current = now;
    const tab = TABS[visualIndex];
    switchTab(tab.tabIndex);
  }, [switchTab]);

  if (isStudyMode || isHiddenSettingsScreen) return null;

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
              accessibilityLabel={tab.label}
              accessibilityRole="tab"
            >
              <Icon size={ICON_SIZE} color={isActive ? colors.accent : colors.gray} weight={isActive ? 'fill' : 'regular'} />
              <Text
                style={[styles.label, isActive ? styles.labelActive : styles.labelInactive]}
                maxFontSizeMultiplier={1.2}
              >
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
        accessibilityLabel="Settings"
        accessibilityRole="tab"
      >
        <Gear size={ms(30, 0.3)} color={colors.accentText} weight="regular" />
      </TouchableOpacity>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors, bottomOffset: number, shadows: ThemeShadows) =>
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
      shadowColor: colors.shadow,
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
      fontSize: ms(11, 0.3),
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
      backgroundColor: colors.accent,
      ...shadows.cardLifted,
    },
  });
