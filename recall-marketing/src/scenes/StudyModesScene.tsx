import React from "react";
import {
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { AD, APP_COLORS } from "../utils/constants";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import {
  PhoneMockupStatic,
  PHONE_WIDTH,
  PHONE_HEIGHT,
} from "../components/PhoneMockupStatic";
import { ScaleSlam } from "../components/ScaleSlam";

/**
 * Scene 5: StudyModesScene (105 frames / 3.5s)
 * Quick-cuts between Learn MCQ and Match game recordings inside a phone mockup.
 */
export const StudyModesScene: React.FC = () => {
  const frame = useCurrentFrame();

  const phoneLeft = AD.width / 2 - PHONE_WIDTH / 2;
  const phoneTop = AD.height * 0.08;

  const modeLabel = frame < 50 ? "Learn." : "Match.";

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
      {/* Ambient purple glow behind phone */}
      <GlowOrb
        color={APP_COLORS.purple}
        size={300}
        cx={AD.width / 2}
        cy={phoneTop + PHONE_HEIGHT / 2}
        drift={10}
        speed={1}
        opacity={0.15}
      />

      {/* Subtle particle field */}
      <ParticleField count={50} opacity={0.3} />

      {/* Phone mockup */}
      <div
        style={{
          position: "absolute",
          left: phoneLeft,
          top: phoneTop,
        }}
      >
        <PhoneMockupStatic>
          {/* First half: Learn MCQ recording (frames 0–50) */}
          <Sequence from={0} durationInFrames={50}>
            <OffthreadVideo
              src={staticFile("assets/screenshots/learn.webm")}
              muted
              trimBefore={150}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </Sequence>

          {/* Second half: Match game recording (frames 50–105) */}
          <Sequence from={50} durationInFrames={55}>
            <OffthreadVideo
              src={staticFile("assets/screenshots/match.webm")}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </Sequence>
        </PhoneMockupStatic>
      </div>

      {/* "Study." headline below the phone */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: phoneTop + PHONE_HEIGHT + 32,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ScaleSlam
          text="Study."
          fontSize={96}
          color={APP_COLORS.primaryText}
          delay={5}
        />
      </div>

      {/* Mode label that switches with the video cut */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: phoneTop + PHONE_HEIGHT + 148,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontSize: 24,
            fontWeight: 600,
            color: APP_COLORS.secondaryText,
            fontFamily: "Outfit, system-ui, sans-serif",
          }}
        >
          {modeLabel}
        </span>
      </div>
    </div>
  );
};
