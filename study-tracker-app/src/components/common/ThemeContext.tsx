import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Appearance, LayoutAnimation, Platform, UIManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/src/lib/supabase';
import { fetchUserTheme, updateUserTheme } from '@/src/services/supabaseService';
import { LightColors, THEMES, ThemeColors, ThemeMode } from '@/src/constants/theme';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const THEME_STORAGE_KEY = 'userTheme';

const THEME_TRANSITION = {
  duration: 300,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
};

function resolveTheme(key: ThemeMode) {
  return THEMES.find((t) => t.key === key) ?? THEMES[0];
}

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  colors: ThemeColors;
  isDark: boolean;
  themeReady: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  setTheme: () => { },
  colors: LightColors,
  isDark: false,
  themeReady: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [themeReady, setThemeReady] = useState(false);

  // On mount: restore theme from local cache immediately, then sync from DB
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // 1. Restore from local cache (instant, no network)
      try {
        const cached = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (cached && !cancelled) {
          setThemeState(cached as ThemeMode);
        }
      } catch { }

      // 2. Check if signed in, then sync from DB
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session && !cancelled) {
          const dbTheme = await fetchUserTheme();
          if (!cancelled) {
            setThemeState(dbTheme);
            AsyncStorage.setItem(THEME_STORAGE_KEY, dbTheme).catch(() => { });
          }
        }
      } catch { }

      if (!cancelled) setThemeReady(true);
    };

    init();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        fetchUserTheme().then((dbTheme) => {
          setThemeState(dbTheme);
          AsyncStorage.setItem(THEME_STORAGE_KEY, dbTheme).catch(() => { });
        }).catch(() => { });
      } else if (event === 'SIGNED_OUT') {
        setThemeState('light');
        AsyncStorage.removeItem(THEME_STORAGE_KEY).catch(() => { });
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    LayoutAnimation.configureNext(THEME_TRANSITION);
    setThemeState(mode);
    // Save to DB + local cache in background
    updateUserTheme(mode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => { });
  }, []);

  const resolved = resolveTheme(theme);
  const isDark = resolved.isDark;
  const colors = resolved.colors;

  // Sync native UI appearance so native alerts respect the theme
  useEffect(() => {
    Appearance.setColorScheme(isDark ? 'dark' : 'light');
  }, [isDark]);

  const value = useMemo(
    () => ({ theme, setTheme, colors, isDark, themeReady }),
    [theme, setTheme, colors, isDark, themeReady]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
