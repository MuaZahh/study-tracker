import React, { createContext, useContext, useEffect } from 'react';
import { Appearance } from 'react-native';
import { DarkColors, ThemeColors, ThemeMode } from '@/src/constants/theme';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  colors: ThemeColors;
  isDark: boolean;
  themeReady: boolean;
}

const themeValue: ThemeContextType = {
  theme: 'dark',
  setTheme: () => { },
  colors: DarkColors,
  isDark: true,
  themeReady: true,
};

const ThemeContext = createContext<ThemeContextType>(themeValue);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    Appearance.setColorScheme('dark');
  }, []);

  return (
    <ThemeContext.Provider value={themeValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
