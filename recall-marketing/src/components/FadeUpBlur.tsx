import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface FadeUpBlurProps {
  readonly children: React.ReactNode;
  readonly delay?: number;
  readonly style?: React.CSSProperties;
}

/**
 * Content fades up from below with blur clearing. Calm and confident — no bounce.
 * Uses smooth spring (high damping) for secondary text that settles naturally.
 */
export const FadeUpBlur: React.FC<FadeUpBlurProps> = ({
  children,
  delay = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({
    frame: frame - delay,
    fps,
    config: AD_SPRINGS.smooth,
  });

  const translateY = interpolate(s, [0, 1], [20, 0]);
  const blur = interpolate(s, [0, 1], [8, 0]);
  const opacity = interpolate(s, [0, 1], [0, 1]);

  return (
    <div
      style={{
        opacity,
        transform: `translateY(${translateY}px)`,
        filter: `blur(${blur}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
