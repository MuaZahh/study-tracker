import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { AD_SPRINGS, APP_COLORS, VIDEO_WIDTH, VIDEO_HEIGHT } from "../utils/constants";

const TOTAL_FRAMES = 105;
const FADE_TO_BLACK_START = TOTAL_FRAMES - 15;

/**
 * Scene 8: CTA closing scene — logo + tagline + download button
 * Duration: 105 frames (3.5 seconds at 30fps)
 *
 * Apple-style confident close: everything springs in with purpose,
 * holds, then fades to black.
 */
export const CTAScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ── Logo + Wordmark (delay=5) ────────────────────────────────────────
  const logoSpring = spring({
    frame: frame - 5,
    fps,
    config: AD_SPRINGS.heavy,
  });
  // Scale: 0.5 → overshoot 1.1 at ~60% → settle 1.0
  const logoScale = interpolate(logoSpring, [0, 0.6, 1], [0.5, 1.1, 1.0]);
  const logoOpacity = interpolate(logoSpring, [0, 0.2], [0, 1], {
    extrapolateRight: "clamp",
  });

  // ── Tagline (delay=20) ───────────────────────────────────────────────
  const taglineSpring = spring({
    frame: frame - 20,
    fps,
    config: AD_SPRINGS.smooth,
  });
  const taglineTranslateY = interpolate(taglineSpring, [0, 1], [20, 0]);
  const taglineOpacity = interpolate(taglineSpring, [0, 1], [0, 1]);

  // ── Download Button (delay=35) ───────────────────────────────────────
  const buttonSpring = spring({
    frame: frame - 35,
    fps,
    config: { damping: 12, stiffness: 200 },
  });
  // Scale: 0.9 → 1.05 → 1.0 (overshoot bounce)
  const buttonScale = interpolate(buttonSpring, [0, 0.7, 1], [0.9, 1.05, 1.0]);
  const buttonOpacity = interpolate(buttonSpring, [0, 0.2], [0, 1], {
    extrapolateRight: "clamp",
  });

  // ── Platform Text (delay=45) ─────────────────────────────────────────
  const platformSpring = spring({
    frame: frame - 45,
    fps,
    config: AD_SPRINGS.smooth,
  });
  const platformOpacity = interpolate(platformSpring, [0, 1], [0, 1]);

  // ── Fade to Black (last 15 frames) ──────────────────────────────────
  const fadeToBlack = interpolate(
    frame,
    [FADE_TO_BLACK_START, TOTAL_FRAMES],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      {/* Ambient background */}
      <ParticleField count={80} opacity={0.4} />
      <GlowOrb
        color={APP_COLORS.purple}
        size={500}
        cx={VIDEO_WIDTH / 2}
        cy={VIDEO_HEIGHT / 2}
        drift={30}
        speed={0.5}
        opacity={0.12}
      />

      {/* Centered column layout */}
      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}
      >
        {/* Logo + Wordmark */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
            opacity: logoOpacity,
            transform: `scale(${logoScale})`,
          }}
        >
          <Img
            src={staticFile("assets/recall-icon.png")}
            style={{ width: 60, height: 60 }}
          />
          <span
            style={{
              fontSize: 48,
              fontWeight: 800,
              color: APP_COLORS.primaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -1.5,
              lineHeight: 1,
            }}
          >
            Recall
          </span>
        </div>

        {/* Tagline */}
        <div
          style={{
            opacity: taglineOpacity,
            transform: `translateY(${taglineTranslateY}px)`,
          }}
        >
          <span
            style={{
              fontSize: 28,
              fontWeight: 500,
              color: APP_COLORS.secondaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -0.5,
            }}
          >
            Study smarter, not harder.
          </span>
        </div>

        {/* Download Button */}
        <div
          style={{
            opacity: buttonOpacity,
            transform: `scale(${buttonScale})`,
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: 14,
              padding: "16px 48px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: APP_COLORS.bg,
                fontFamily: "Outfit, system-ui, sans-serif",
              }}
            >
              Download Free
            </span>
          </div>
        </div>

        {/* Platform Text */}
        <div style={{ opacity: platformOpacity }}>
          <span
            style={{
              fontSize: 16,
              color: APP_COLORS.secondaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
            }}
          >
            Available on Google Play
          </span>
        </div>
      </AbsoluteFill>

      {/* Fade to Black overlay */}
      <AbsoluteFill
        style={{
          backgroundColor: "#000",
          opacity: fadeToBlack,
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};
