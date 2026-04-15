import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { APP_COLORS, AD } from "../utils/constants";

/**
 * Scene 2: Brand Statement — "Recall fixes this."
 * Duration: 30 frames (1 second at 30fps)
 *
 * Hard cut: text and icon appear instantly, hold for 1 second.
 * Only the GlowOrb drifts (built-in animation).
 */
export const RecallFixesThis: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: APP_COLORS.bg,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "column",
      }}
    >
      {/* Subtle purple background glow */}
      <GlowOrb
        color={APP_COLORS.purple}
        size={300}
        cx={AD.width / 2}
        cy={AD.height * 0.4}
        drift={10}
        speed={0.5}
        opacity={0.15}
      />

      {/* Recall icon — centered horizontally, positioned in upper-middle area */}
      <div style={{ marginBottom: 16 }}>
        <Img
          src={staticFile("assets/recall-icon.png")}
          style={{
            width: 56,
            height: 56,
          }}
        />
      </div>

      {/* Brand statement text */}
      <div
        style={{
          fontSize: 72,
          fontWeight: 800,
          color: APP_COLORS.primaryText,
          fontFamily: "Outfit, system-ui, sans-serif",
          letterSpacing: -2,
          textAlign: "center",
          lineHeight: 1.2,
        }}
      >
        Recall fixes this.
      </div>
    </AbsoluteFill>
  );
};
