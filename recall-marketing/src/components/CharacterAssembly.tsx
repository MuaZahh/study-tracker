import React from "react";
import {
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface CharacterAssemblyProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly fontWeight?: number;
  readonly delay?: number;
  readonly staggerFrames?: number;
  readonly scatterX?: number;
  readonly scatterY?: number;
}

/**
 * Per-letter spring animation. Each character starts at a random scattered
 * position and springs into its final position with staggered delays.
 */
export const CharacterAssembly: React.FC<CharacterAssemblyProps> = ({
  text,
  fontSize = 64,
  color = "#FFFFFF",
  fontWeight = 800,
  delay = 0,
  staggerFrames = 1,
  scatterX = 30,
  scatterY = 40,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chars = [...text];

  return (
    <div
      style={{
        display: "inline-block",
        whiteSpace: "pre",
        fontFamily: "Outfit, system-ui, sans-serif",
        fontSize,
        fontWeight,
        color,
        letterSpacing: "-0.03em",
      }}
    >
      {chars.map((char, i) => {
        const charDelay = delay + i * staggerFrames;
        const s = spring({
          frame: frame - charDelay,
          fps,
          config: AD_SPRINGS.snappy,
        });

        // Deterministic random offsets seeded per character position
        const offsetX = interpolate(
          s,
          [0, 1],
          [random(`char-x-${i}`) * scatterX * 2 - scatterX, 0],
        );
        const offsetY = interpolate(
          s,
          [0, 1],
          [random(`char-y-${i}`) * scatterY * 2 - scatterY, 0],
        );
        const opacity = interpolate(s, [0, 1], [0, 1]);

        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              transform: `translate(${offsetX}px, ${offsetY}px)`,
              opacity,
            }}
          >
            {char}
          </span>
        );
      })}
    </div>
  );
};
