import React from "react";
import { Img, staticFile } from "remotion";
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
 * Scene 4: ChaptersScene (75 frames / 2.5s)
 * Shows the chapters screen inside a phone mockup with a "Track." headline.
 */
export const ChaptersScene: React.FC = () => {
  const phoneLeft = AD.width / 2 - PHONE_WIDTH / 2;
  const phoneTop = AD.height * 0.08;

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
      {/* Ambient green glow behind phone */}
      <GlowOrb
        color={APP_COLORS.green}
        size={300}
        cx={AD.width / 2}
        cy={phoneTop + PHONE_HEIGHT / 2}
        drift={10}
        speed={1}
        opacity={0.1}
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
          <Img
            src={staticFile("assets/screenshots/chapters.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </PhoneMockupStatic>
      </div>

      {/* "Track." headline below the phone */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: phoneTop + PHONE_HEIGHT + 48,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ScaleSlam
          text="Track."
          fontSize={96}
          color={APP_COLORS.green}
          delay={10}
        />
      </div>
    </div>
  );
};
