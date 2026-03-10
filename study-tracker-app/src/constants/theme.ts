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

// Map everything to the dark theme as the default V2 design system
export const Colors = DarkColors;

export type ThemeColors = typeof DarkColors;
export type ThemeMode = 'light' | 'dark' | 'zen-forest' | 'midnight-mocha' | 'deep-space' | 'lavender-mist';

export interface ThemeDefinition {
  key: ThemeMode;
  label: string;
  colors: ThemeColors;
  isDark: boolean;
  accent: string;
}

export const THEMES: ThemeDefinition[] = [
  {
    key: "dark",
    label: "Dark (V2)",
    colors: DarkColors,
    isDark: true,
    accent: "#FFFFFF",
  },
];

export const Typography = {
  display: {
    fontSize: 48,
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * 48,
  },
  h1: {
    fontSize: 32,
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.02 * 32,
  },
  h2: {
    fontSize: 24,
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.01 * 24,
  },
  h3: { fontSize: 18, fontFamily: FontFamily.bold, letterSpacing: 0 },
  bodyLead: { fontSize: 16, fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  body: { fontSize: 15, fontFamily: FontFamily.medium, letterSpacing: 0 },
  bodySmall: { fontSize: 14, fontFamily: FontFamily.regular, letterSpacing: 0 },
  caption: { fontSize: 13, fontFamily: FontFamily.semiBold, letterSpacing: 0 },
  captionSmall: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
    letterSpacing: 0.01 * 12,
  },
  overline: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    textTransform: "uppercase" as const,
    letterSpacing: 0.05 * 11,
  },
  // Legacy mappings to prevent immediate crashes, but subagents should refactor these away
  bodyBold: { fontSize: 15, fontFamily: FontFamily.semiBold },
  bodySmallBold: { fontSize: 13, fontFamily: FontFamily.semiBold },
  button: { fontSize: 16, fontFamily: FontFamily.semiBold },
  tabLabel: { fontSize: 12, fontFamily: FontFamily.medium },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  smd: 12,
  md: 16,
  mld: 20,
  lg: 24,
  xl: 32,
  "2xl": 40,
  xxl: 48,
  "3xl": 64,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
} as const;

export const Shadows = {
  card: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 32,
    elevation: 12,
  },
  glow: {
    shadowColor: "#FFFFFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
  cardLifted: {
    shadowColor: "#FFFFFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
} as const;
