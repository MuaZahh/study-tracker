import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { APP_COLORS } from "../utils/constants";

interface CheckboxRippleProps {
  readonly triggerFrame: number;
  readonly cx: number;
  readonly cy: number;
  readonly maxRadius?: number;
}

/**
 * Radial shockwave ring that expands from a tap point (e.g. checkbox).
 * Uses spring physics so the expansion decelerates naturally.
 * Returns null before triggerFrame and once fully faded.
 */
export const CheckboxRipple: React.FC<CheckboxRippleProps> = ({
  triggerFrame,
  cx,
  cy,
  maxRadius = 300,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < triggerFrame) return null;

  const s = spring({
    frame: frame - triggerFrame,
    fps,
    config: { damping: 30, stiffness: 60, mass: 1 },
  });

  const radius = interpolate(s, [0, 1], [0, maxRadius]);

  // Peak opacity at 30% of spring progress, fade to 0 at full expansion
  const opacity = interpolate(s, [0, 0.3, 1], [0, 0.4, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Border shrinks as ring expands
  const borderWidth = interpolate(s, [0, 1], [4, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Once fully faded, render nothing
  if (opacity <= 0 && s >= 0.99) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: cx,
        top: cy,
        width: radius * 2,
        height: radius * 2,
        marginLeft: -radius,
        marginTop: -radius,
        borderRadius: "50%",
        border: `${borderWidth}px solid ${APP_COLORS.green}`,
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};
