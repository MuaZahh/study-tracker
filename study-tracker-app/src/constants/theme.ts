export const LightColors = {
  focusBlue: '#2F7CF6',
  offWhite: '#F5F5F0',
  white: '#FFFFFF',
  primaryText: '#222222',
  secondaryText: '#999999',
  successGreen: '#28CD41',
  destructiveRed: '#FF3B30',
  reminderAmber: '#E5A100',
  overlay: 'rgba(0, 0, 0, 0.4)',
  border: '#E5E5E5',
  tabBarBackground: '#FAFAFA',
} as const;

export const DarkColors = {
  focusBlue: '#4A93FF',
  offWhite: '#1A1A1A',
  white: '#2A2A2A',
  primaryText: '#F0F0F0',
  secondaryText: '#888888',
  successGreen: '#32D74B',
  destructiveRed: '#FF453A',
  reminderAmber: '#FFB840',
  overlay: 'rgba(0, 0, 0, 0.6)',
  border: '#3A3A3A',
  tabBarBackground: '#1A1A1A',
} as const;

export const ZenForestColors = {
  focusBlue: '#4A7C59',
  offWhite: '#F4F7F4',
  white: '#FFFFFF',
  primaryText: '#2C362F',
  secondaryText: '#8C9E90',
  successGreen: '#28CD41',
  destructiveRed: '#FF3B30',
  reminderAmber: '#C49B30',
  overlay: 'rgba(0, 0, 0, 0.4)',
  border: '#E1E8E1',
  tabBarBackground: '#F4F7F4',
} as const;

export const MidnightMochaColors = {
  focusBlue: '#F4A261',
  offWhite: '#1C1917',
  white: '#292524',
  primaryText: '#F5F5F4',
  secondaryText: '#A8A29E',
  successGreen: '#34D399',
  destructiveRed: '#F87171',
  reminderAmber: '#FBBF24',
  overlay: 'rgba(0, 0, 0, 0.7)',
  border: '#44403C',
  tabBarBackground: '#1C1917',
} as const;

export const DeepSpaceColors = {
  focusBlue: '#60A5FA',
  offWhite: '#111113',
  white: '#18181B',
  primaryText: '#FAFAFA',
  secondaryText: '#A1A1AA',
  successGreen: '#34D399',
  destructiveRed: '#EF4444',
  reminderAmber: '#F59E0B',
  overlay: 'rgba(0, 0, 0, 0.8)',
  border: '#27272A',
  tabBarBackground: '#111113',
} as const;

export const LavenderMistColors = {
  focusBlue: '#9B72CF',
  offWhite: '#F5F3FF',
  white: '#FFFFFF',
  primaryText: '#1F2937',
  secondaryText: '#8B7FA8',
  successGreen: '#10B981',
  destructiveRed: '#EF4444',
  reminderAmber: '#D97706',
  overlay: 'rgba(0, 0, 0, 0.4)',
  border: '#DDD6F3',
  tabBarBackground: '#F5F3FF',
} as const;

// Keep Colors as alias for backward compat — components will migrate to useTheme()
export const Colors = LightColors;

export type ThemeColors = {
  [K in keyof typeof LightColors]: string;
};

export type ThemeMode = 'light' | 'dark' | 'zen-forest' | 'midnight-mocha' | 'deep-space' | 'lavender-mist';

export interface ThemeDefinition {
  key: ThemeMode;
  label: string;
  colors: ThemeColors;
  isDark: boolean;
  accent: string;
}

export const THEMES: ThemeDefinition[] = [
  { key: 'light', label: 'Light', colors: LightColors, isDark: false, accent: '#2F7CF6' },
  { key: 'dark', label: 'Dark', colors: DarkColors, isDark: true, accent: '#4A93FF' },
  { key: 'zen-forest', label: 'Zen Forest', colors: ZenForestColors, isDark: false, accent: '#4A7C59' },
  { key: 'midnight-mocha', label: 'Midnight Mocha', colors: MidnightMochaColors, isDark: true, accent: '#F4A261' },
  { key: 'deep-space', label: 'Deep Space', colors: DeepSpaceColors, isDark: true, accent: '#60A5FA' },
  { key: 'lavender-mist', label: 'Lavender Mist', colors: LavenderMistColors, isDark: false, accent: '#9B72CF' },
];

export const Typography = {
  h1: { fontSize: 28, fontWeight: '700' as const },
  h2: { fontSize: 22, fontWeight: '600' as const },
  h3: { fontSize: 18, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  bodyBold: { fontSize: 16, fontWeight: '600' as const },
  bodySmall: { fontSize: 14, fontWeight: '400' as const },
  caption: { fontSize: 12, fontWeight: '400' as const },
  button: { fontSize: 16, fontWeight: '600' as const, color: '#FFFFFF' as const },
  tabLabel: { fontSize: 10, fontWeight: '500' as const },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const Shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  cardLifted: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  },
} as const;
