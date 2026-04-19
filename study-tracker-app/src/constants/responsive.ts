import { Dimensions, useWindowDimensions } from 'react-native';

// Base design dimensions (iPhone 14 / 393x852)
const BASE_WIDTH = 393;
const BASE_HEIGHT = 852;

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Scale factor based on screen width relative to base design
const widthScale = SCREEN_WIDTH / BASE_WIDTH;
const heightScale = SCREEN_HEIGHT / BASE_HEIGHT;

/**
 * Scale a value proportionally to screen width.
 * Use for: horizontal padding, font sizes, icon sizes, widths.
 */
export function sw(size: number): number {
  return Math.round(size * widthScale);
}

/**
 * Scale a value proportionally to screen height.
 * Use for: vertical padding, heights, vertical spacing.
 */
export function sh(size: number): number {
  return Math.round(size * heightScale);
}

/**
 * Moderate scale — blend between width scale and no scale.
 * Use for: font sizes, icon sizes (things that shouldn't scale as aggressively).
 * factor=0.5 means halfway between original size and fully scaled size.
 */
export function ms(size: number, factor: number = 0.5): number {
  return Math.round(size + (widthScale - 1) * size * factor);
}

/**
 * Responsive spacing — moderate scale with low factor (0.3).
 * Use for: spacing tokens, padding, margins, gaps.
 * Gentler than sw() to prevent layout from feeling too cramped/loose.
 */
export function rs(size: number): number {
  return Math.round(size + (widthScale - 1) * size * 0.3);
}

// Export raw dimensions for direct use
export { SCREEN_WIDTH, SCREEN_HEIGHT };

// Prefer this hook in components that must react to foldable fold/unfold, rotation, or multi-window.
// Falls back to the same scaling math as sw/sh/ms/rs but against live `useWindowDimensions()` values.
export function useResponsiveDimensions() {
  const { width, height } = useWindowDimensions();
  const widthScaleLive = width / BASE_WIDTH;
  const heightScaleLive = height / BASE_HEIGHT;

  return {
    width,
    height,
    widthScale: widthScaleLive,
    heightScale: heightScaleLive,
    sw: (size: number): number => Math.round(size * widthScaleLive),
    sh: (size: number): number => Math.round(size * heightScaleLive),
    ms: (size: number, factor: number = 0.5): number =>
      Math.round(size + (widthScaleLive - 1) * size * factor),
    rs: (size: number): number =>
      Math.round(size + (widthScaleLive - 1) * size * 0.3),
  };
}
