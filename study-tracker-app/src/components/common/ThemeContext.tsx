import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import {
  DarkColors,
  LightColors,
  DarkShadows,
  LightShadows,
  AmoledShadows,
  ThemeColors,
  ThemeMode,
  ThemeShadows,
  THEME_REGISTRY,
} from '@/src/constants/theme';
import { SecureStorage } from '@/src/lib/secureStorage';

const THEME_STORAGE_KEY = 'theme_mode';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  colors: ThemeColors;
  shadows: ThemeShadows;
  isDark: boolean;
  themeReady: boolean;
}

const defaultValue: ThemeContextType = {
  theme: 'dark',
  setTheme: () => {},
  colors: DarkColors,
  shadows: DarkShadows,
  isDark: true,
  themeReady: false,
};

const ThemeContext = createContext<ThemeContextType>(defaultValue);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('dark');
  const [themeReady, setThemeReady] = useState(false);
  const systemScheme = useColorScheme();

  // Load persisted theme on mount
  useEffect(() => {
    let mounted = true;
    SecureStorage.getItem(THEME_STORAGE_KEY).then((stored) => {
      if (!mounted) return;
      const validModes: ThemeMode[] = ['light', 'dark', 'system', 'amoled', 'midnight', 'forest', 'rose', 'sunset'];
      if (stored && validModes.includes(stored as ThemeMode)) {
        setMode(stored as ThemeMode);
      }
      setThemeReady(true);
    });
    return () => { mounted = false; };
  }, []);

  const setTheme = useCallback((newMode: ThemeMode) => {
    setMode(newMode);
    // Persist asynchronously — don't block the UI
    SecureStorage.setItem(THEME_STORAGE_KEY, newMode).catch(() => {});
  }, []);

  // Resolve the effective theme key (expand 'system' to a concrete theme)
  const effectiveTheme = useMemo((): Exclude<ThemeMode, 'system'> => {
    if (mode === 'system') {
      return systemScheme === 'light' ? 'light' : 'dark';
    }
    return mode as Exclude<ThemeMode, 'system'>;
  }, [mode, systemScheme]);

  const { colors, isDark } = useMemo(() => {
    const entry = THEME_REGISTRY[effectiveTheme];
    return { colors: entry.colors, isDark: entry.isDark };
  }, [effectiveTheme]);

  const shadows = useMemo((): ThemeShadows => {
    if (effectiveTheme === 'amoled') return AmoledShadows;
    return isDark ? DarkShadows : LightShadows;
  }, [effectiveTheme, isDark]);

  // Keep RN Appearance in sync so native elements (keyboard, status bar defaults) match
  // Use ref to prevent feedback loop: setColorScheme triggers useColorScheme re-render
  const lastSetScheme = useRef<'dark' | 'light' | null>(null);
  useEffect(() => {
    if (!themeReady) return;
    const scheme = isDark ? 'dark' : 'light';
    if (lastSetScheme.current !== scheme) {
      lastSetScheme.current = scheme;
      Appearance.setColorScheme(scheme);
    }
  }, [isDark, themeReady]);

  const value = useMemo<ThemeContextType>(() => ({
    theme: mode,
    setTheme,
    colors,
    shadows,
    isDark,
    themeReady,
  }), [mode, setTheme, colors, shadows, isDark, themeReady]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
