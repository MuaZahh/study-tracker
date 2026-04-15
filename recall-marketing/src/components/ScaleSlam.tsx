import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface ScaleSlamProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly delay?: number;
}

/**
 * Single word slams in from 1.3x scale to 1.0x with heavy spring overshoot.
 */
export const ScaleSlam: React.FC<ScaleSlamProps> = ({
  text,
  fontSize = 96,
  color = "#FFFFFF",
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({
    frame: frame - delay,
    fps,
    config: AD_SPRINGS.slam,
  });

  const scale = interpolate(s, [0, 1], [1.3, 1.0]);
  // Opacity fades in quickly during the first 20% of the spring
  const opacity = interpolate(s, [0, 0.2, 1], [0, 1, 1]);

  return (
    <div
      style={{
        display: "inline-block",
        transform: `scale(${scale})`,
        opacity,
        fontFamily: "Outfit, system-ui, sans-serif",
        fontSize,
        fontWeight: 800,
        color,
        letterSpacing: "-0.03em",
        lineHeight: 1,
        transformOrigin: "center center",
      }}
    >
      {text}
    </div>
  );
};
