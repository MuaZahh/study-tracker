import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface ProgressFillTextProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly delay?: number;
  readonly staggerFrames?: number;
}

/**
 * Letters start as outlines and fill with color from bottom to top,
 * like progress bars filling. Two layers per character: outline + fill.
 */
export const ProgressFillText: React.FC<ProgressFillTextProps> = ({
  text,
  fontSize = 96,
  color = "#3B82F6",
  delay = 0,
  staggerFrames = 3,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chars = [...text];

  const charStyle: React.CSSProperties = {
    fontFamily: "Outfit, system-ui, sans-serif",
    fontSize,
    fontWeight: 800,
    letterSpacing: "-0.03em",
    lineHeight: 1,
    display: "inline-block",
    whiteSpace: "pre",
  };

  return (
    <div style={{ display: "inline-block", whiteSpace: "pre", position: "relative" }}>
      {chars.map((char, i) => {
        const charDelay = delay + i * staggerFrames;
        const s = spring({
          frame: frame - charDelay,
          fps,
          config: AD_SPRINGS.snappy,
        });

        // clipTop goes from 100% (fully hidden) to 0% (fully revealed, filled from bottom)
        const clipTop = interpolate(s, [0, 1], [100, 0]);

        return (
          <span
            key={i}
            style={{ display: "inline-block", position: "relative", whiteSpace: "pre" }}
          >
            {/* Outline layer — always visible */}
            <span
              style={{
                ...charStyle,
                color: "transparent",
                WebkitTextStroke: `2px ${color}`,
              }}
            >
              {char}
            </span>

            {/* Fill layer — clipped to reveal bottom-up */}
            <span
              style={{
                ...charStyle,
                color,
                WebkitTextStroke: "0px transparent",
                position: "absolute",
                top: 0,
                left: 0,
                clipPath: `inset(${clipTop}% 0 0 0)`,
              }}
            >
              {char}
            </span>
          </span>
        );
      })}
    </div>
  );
};
