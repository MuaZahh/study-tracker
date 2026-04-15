import type { SpringConfig } from "remotion";

// ── Video dimensions (9:16 vertical for Reels/TikTok/Shorts) ────────
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

// ── Colors (Recall brand) ────────────────────────────────────────────
export const COLORS = {
  bg: "#0B0E14",
  card: "#151A23",
  primary: "#FFFFFF",
  secondary: "#94A3B8",
  accent: "#FFFFFF",
  purple: "#8B5CF6",
  purpleDim: "rgba(139, 92, 246, 0.15)",
  red: "#EF4444",
  orange: "#F59E0B",
  yellow: "#EAB308",
  green: "#10B981",
  pink: "#EC4899",
  blue: "#3B82F6",
} as const;

// ── Spring presets (from Apple motion design research) ────────────────
export const SPRINGS: Record<string, Partial<SpringConfig>> = {
  snappy: { damping: 20, stiffness: 200, mass: 1 },
  bouncy: { damping: 8, stiffness: 100, mass: 1 },
  smooth: { damping: 200, stiffness: 100, mass: 1 },
  heavy: { damping: 15, stiffness: 80, mass: 2 },
  slam: { damping: 12, stiffness: 300, mass: 1.5 },
};

// ── Scene timing (in frames at 30fps) ────────────────────────────────
export const SCENE = {
  chaosBuildup: 0, // 0s - chaos starts
  chaosPeak: 120, // 4s - chaos at max, freeze
  shockwave: 135, // 4.5s - shockwave clears
  heroLand: 155, // ~5.2s - logo lands
  heroSettle: 195, // 6.5s - text appears
  totalFrames: 210, // 7s total for this segment
} as const;

// ── Ad timing (frame numbers at 30fps for 25-second ad) ──────────────
export const AD = {
  fps: 30,
  width: 1080,
  height: 1920,
  totalFrames: 750,
  scene1End: 105,
  scene2Start: 105,
  scene2End: 135,
  scene3Start: 135,
  scene3End: 270,
  scene4Start: 270,
  scene4End: 345,
  scene5Start: 345,
  scene5End: 450,
  scene6Start: 450,
  scene6End: 555,
  scene7Start: 555,
  scene7End: 645,
  scene8Start: 645,
  scene8End: 750,
} as const;

// ── App design tokens (from the actual Recall app's theme) ────────────
export const APP_COLORS = {
  bg: "#0B0E14",
  card: "#151A23",
  card2: "#1D2430",
  primaryText: "#FFFFFF",
  secondaryText: "#94A3B8",
  border: "#2A3441",
  green: "#10B981",
  orange: "#F59E0B",
  red: "#EF4444",
  purple: "#8B5CF6",
  blue: "#3B82F6",
  greenDim: "rgba(16, 185, 129, 0.15)",
  purpleDim: "rgba(139, 92, 246, 0.1)",
} as const;

// ── Spring presets (Apple-style physics) ─────────────────────────────
export const AD_SPRINGS = {
  smooth: { damping: 200 },
  snappy: { damping: 20, stiffness: 200 },
  bouncy: { damping: 8, stiffness: 100 },
  heavy: { damping: 15, stiffness: 80, mass: 2 },
  slam: { damping: 15, stiffness: 300, mass: 1.5 },
} as const;
