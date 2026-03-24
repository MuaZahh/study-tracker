import { ms, rs } from './responsive';

export const FontFamily = {
  regular: "Outfit_400Regular",
  medium: "Outfit_500Medium",
  semiBold: "Outfit_600SemiBold",
  bold: "Outfit_700Bold",
  extraBold: "Outfit_800ExtraBold",
} as const;

export const DarkColors = {
  focusBlue: "#FFFFFF", // Migrated to White as the primary accent
  accent: "#FFFFFF",
  accentDim: "rgba(255, 255, 255, 0.1)",
  accentText: "#0B0E14", // Text ON the white accent must be dark
  offWhite: "#0B0E14", // Base background
  white: "#151A23", // Card background
  primaryText: "#FFFFFF",
  secondaryText: "#94A3B8",
  successGreen: "#10B981",
  destructiveRed: "#EF4444",
  reminderAmber: "#F59E0B",
  overlay: "rgba(11, 14, 20, 0.8)",
  border: "#2A3441",
  tabBarBackground: "#151A23",
  card: "#151A23",
  card2: "#1D2430",
  gray: "#94A3B8",
  grayLight: "#CBD5E1",
  grayDark: "#475569",
  track: "#1D2430", // Used for empty progress bars and input backgrounds
  green: "#10B981",
  red: "#EF4444",
  orange: "#F59E0B",
  purple: '#8B5CF6',
  purpleDim: '#8B5CF61A',
  yellow: "#EAB308",
  yellowGreen: "#22C55E",
  breakBlue: '#60A5FA',
  shadow: '#000000',
  overlayDim: 'rgba(0,0,0,0.6)',
  greenDim: "rgba(16, 185, 129, 0.15)",
  redDim: "rgba(239, 68, 68, 0.15)",
  orangeDim: "rgba(245, 158, 11, 0.15)",
  gradientStops: [
    "#0B0E14",
    "#151A23",
    "#0B0E14",
    "#1D2430",
    "#0B0E14",
    "#151A23",
    "#0B0E14",
  ],
};

export const LightColors: typeof DarkColors = {
  // === ACCENT ===
  accent: "#1A1D24",
  accentDim: "rgba(26, 29, 36, 0.08)",
  accentText: "#FFFFFF",
  focusBlue: "#1A1D24",

  // === BACKGROUNDS ===
  offWhite: "#F5F6F8",
  white: "#FFFFFF",
  tabBarBackground: "#FFFFFF",
  card: "#FFFFFF",
  card2: "#EFF1F5",
  track: "#E2E5EB",

  // === TEXT ===
  primaryText: "#1A1D24",
  secondaryText: "#64748B",
  gray: "#64748B",
  grayLight: "#94A3B8",
  grayDark: "#334155",

  // === BORDERS & DIVIDERS ===
  border: "#E2E5EB",

  // === SEMANTIC COLORS ===
  green: "#059669",
  red: "#DC2626",
  orange: "#D97706",
  yellow: "#CA8A04",
  purple: "#7C3AED",
  purpleDim: "rgba(124, 58, 237, 0.10)",
  yellowGreen: "#16A34A",
  breakBlue: "#3B82F6",
  successGreen: "#059669",
  destructiveRed: "#DC2626",
  reminderAmber: "#D97706",

  // === DIM / TINTED BACKGROUNDS ===
  greenDim: "rgba(5, 150, 105, 0.10)",
  redDim: "rgba(220, 38, 38, 0.10)",
  orangeDim: "rgba(217, 119, 6, 0.10)",

  // === OVERLAYS & SHADOWS ===
  overlay: "rgba(0, 0, 0, 0.5)",
  overlayDim: "rgba(0, 0, 0, 0.3)",
  shadow: "#94A3B8",

  // === GRADIENT STOPS ===
  gradientStops: [
    "#F5F6F8",
    "#FFFFFF",
    "#F5F6F8",
    "#EFF1F5",
    "#F5F6F8",
    "#FFFFFF",
    "#F5F6F8",
  ],
};

export type ThemeColors = typeof DarkColors;
export type ThemeMode = 'light' | 'dark' | 'system';

export const Typography = {
  display: {
    fontSize: ms(48, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * ms(48, 0.3),
  },
  h1: {
    fontSize: ms(32, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * ms(32, 0.3),
  },
  h2: {
    fontSize: ms(24, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.01 * ms(24, 0.3),
  },
  h3: { fontSize: ms(18, 0.3), fontFamily: FontFamily.bold, letterSpacing: 0 },
  bodyLead: { fontSize: ms(16, 0.3), fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  body: { fontSize: ms(15, 0.3), fontFamily: FontFamily.medium, letterSpacing: 0 },
  bodySmall: { fontSize: ms(14, 0.3), fontFamily: FontFamily.regular, letterSpacing: 0 },
  caption: { fontSize: ms(13, 0.3), fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  captionSmall: {
    fontSize: ms(12, 0.3),
    fontFamily: FontFamily.medium,
    letterSpacing: 0.01 * ms(12, 0.3),
  },
  overline: {
    fontSize: ms(11, 0.3),
    fontFamily: FontFamily.bold,
    textTransform: "uppercase" as const,
    letterSpacing: 0.05 * ms(11, 0.3),
  },
  // Legacy mappings to prevent immediate crashes, but subagents should refactor these away
  bodyBold: { fontSize: ms(15, 0.3), fontFamily: FontFamily.semiBold },
  bodySmallBold: { fontSize: ms(13, 0.3), fontFamily: FontFamily.semiBold },
  button: { fontSize: ms(16, 0.3), fontFamily: FontFamily.semiBold },
  tabLabel: { fontSize: ms(12, 0.3), fontFamily: FontFamily.medium },
};

export const Spacing = {
  xs: rs(4),
  sm: rs(8),
  smd: rs(12),
  md: rs(16),
  mld: rs(20),
  lg: rs(24),
  xl: rs(32),
  "2xl": rs(40),
  xxl: rs(48),
  "3xl": rs(64),
};

export const BorderRadius = {
  sm: ms(8, 0.2),
  md: ms(12, 0.2),
  lg: ms(16, 0.2),
  xl: ms(20, 0.2),
  xxl: ms(24, 0.2),
  full: 9999,
};

export const DarkShadows = {
  card: {
    shadowColor: DarkColors.shadow,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 32,
    elevation: 12,
  },
  glow: {
    shadowColor: DarkColors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
  cardLifted: {
    shadowColor: DarkColors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
} as const;

export const LightShadows = {
  card: {
    shadowColor: LightColors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  glow: {
    shadowColor: LightColors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  cardLifted: {
    shadowColor: LightColors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
} as const;

/** @deprecated Use `useTheme().shadows` instead for theme-aware shadows */
export const Shadows = DarkShadows;

interface ShadowStyle {
  readonly shadowColor: string;
  readonly shadowOffset: { readonly width: number; readonly height: number };
  readonly shadowOpacity: number;
  readonly shadowRadius: number;
  readonly elevation: number;
}

export interface ThemeShadows {
  readonly card: ShadowStyle;
  readonly glow: ShadowStyle;
  readonly cardLifted: ShadowStyle;
}
