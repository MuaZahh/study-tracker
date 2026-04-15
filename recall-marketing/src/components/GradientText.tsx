import React from "react";
import { useCurrentFrame } from "remotion";

interface GradientTextProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly fontWeight?: number;
}

/**
 * Text with animated purple gradient, designed for the word "AI".
 * Gradient angle slowly oscillates using frame-based math — no CSS transitions.
 */
export const GradientText: React.FC<GradientTextProps> = ({
  text,
  fontSize = 64,
  fontWeight = 800,
}) => {
  const frame = useCurrentFrame();

  // Oscillate gradient angle: 135° ± 15°
  const angle = 135 + Math.sin(frame * 0.05) * 15;

  return (
    <span
      style={{
        fontFamily: "Outfit, system-ui, sans-serif",
        fontSize,
        fontWeight,
        letterSpacing: "-0.03em",
        lineHeight: 1,
        background: `linear-gradient(${angle}deg, #8B5CF6 0%, #A78BFA 40%, #EC4899 80%, #8B5CF6 100%)`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
        color: "transparent",
        display: "inline-block",
      }}
    >
      {text}
    </span>
  );
};
