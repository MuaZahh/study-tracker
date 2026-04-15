import React from "react";
import {
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AD, AD_SPRINGS, APP_COLORS } from "../utils/constants";
import {
  PhoneMockupStatic,
  PHONE_WIDTH,
  PHONE_HEIGHT,
} from "../components/PhoneMockupStatic";
import { RevisionCardAnimated } from "../components/RevisionCardAnimated";
import { CheckboxRipple } from "../components/CheckboxRipple";
import { CharacterAssembly } from "../components/CharacterAssembly";
import { FadeUpBlur } from "../components/FadeUpBlur";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";

// Scene-local timing constants
const TEXT_APPEAR_FRAME = 30;
const CARD_LIFT_FRAME = 55;
const TEXT_FADE_START = 55;
const TEXT_FADE_END = 65;
const CHECKBOX_FRAME = 90;
const SECONDARY_TEXT_DELAY = 70;

// Phone target position
const PHONE_Y_START_RATIO = 0.6;
const PHONE_Y_END_RATIO = 0.08;

// Card position
const CARD_LEFT = AD.width / 2 - 160;
const CARD_TOP = AD.height * 0.35;

// CheckboxRipple position (relative to card top-left, near the checkbox in top-right of card)
const RIPPLE_CX = CARD_LEFT + 300;
const RIPPLE_CY = CARD_TOP + 20;

export const HomeRevisionScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ── Phase 1: Phone spring entrance ──────────────────────────────────
  const phoneSpring = spring({
    frame,
    fps,
    config: AD_SPRINGS.heavy,
  });

  const phoneYStart = AD.height * PHONE_Y_START_RATIO;
  const phoneYEnd = AD.height * PHONE_Y_END_RATIO;
  const phoneY = interpolate(phoneSpring, [0, 1], [phoneYStart, phoneYEnd], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Fade in opacity over first 20% of spring progress
  const phoneOpacity = interpolate(phoneSpring, [0, 0.2, 1], [0, 1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // ── Phase 2: "Everything. Right here." fade out when card lifts ─────
  const phase2Opacity = interpolate(
    frame,
    [TEXT_FADE_START, TEXT_FADE_END],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <div
      style={{
        width: AD.width,
        height: AD.height,
        backgroundColor: APP_COLORS.bg,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* ── Ambient background layer (behind phone) ───────────────────── */}
      <GlowOrb
        color={APP_COLORS.purple}
        size={600}
        cx={AD.width * 0.5}
        cy={AD.height * 0.4}
        drift={40}
        speed={0.8}
        opacity={0.25}
      />
      <ParticleField count={80} opacity={0.6} />

      {/* ── Phase 1: Phone mockup with spring entrance ────────────────── */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - PHONE_WIDTH / 2,
          top: phoneY,
          opacity: phoneOpacity,
        }}
      >
        <PhoneMockupStatic>
          <Img
            src={staticFile("assets/screenshots/home.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        </PhoneMockupStatic>
      </div>

      {/* ── Phase 2: "Everything. Right here." text below phone ───────── */}
      {frame >= TEXT_APPEAR_FRAME && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: phoneY + PHONE_HEIGHT + 32,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            opacity: phase2Opacity,
            pointerEvents: "none",
          }}
        >
          <CharacterAssembly
            text="Everything. Right here."
            fontSize={48}
            color={APP_COLORS.primaryText}
            fontWeight={700}
            delay={TEXT_APPEAR_FRAME}
            staggerFrames={1}
            scatterX={15}
            scatterY={20}
          />
        </div>
      )}

      {/* ── Phase 3: Revision card pull-out ───────────────────────────── */}
      <div
        style={{
          position: "absolute",
          left: CARD_LEFT,
          top: CARD_TOP,
          pointerEvents: "none",
        }}
      >
        <RevisionCardAnimated
          liftFrame={CARD_LIFT_FRAME}
          checkFrame={CHECKBOX_FRAME}
        />
      </div>

      {/* Checkbox ripple — positioned absolutely relative to scene */}
      <CheckboxRipple
        triggerFrame={CHECKBOX_FRAME}
        cx={RIPPLE_CX}
        cy={RIPPLE_CY}
        maxRadius={120}
      />

      {/* ── Phase 3: Secondary text — "Recall tells you what to revise. And when." */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.06,
          left: 40,
          right: 40,
          pointerEvents: "none",
        }}
      >
        <FadeUpBlur delay={SECONDARY_TEXT_DELAY}>
          <span
            style={{
              fontSize: 32,
              fontWeight: 600,
              color: APP_COLORS.primaryText,
              fontFamily: "Outfit, sans-serif",
              letterSpacing: -0.5,
              lineHeight: 1.3,
              display: "block",
              textAlign: "center",
            }}
          >
            Recall tells you what to revise. And when.
          </span>
        </FadeUpBlur>
      </div>
    </div>
  );
};
