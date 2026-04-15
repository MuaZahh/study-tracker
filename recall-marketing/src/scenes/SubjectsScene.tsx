import { Img, staticFile } from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import {
  PhoneMockupStatic,
  PHONE_WIDTH,
  PHONE_HEIGHT,
} from "../components/PhoneMockupStatic";
import { ProgressFillText } from "../components/ProgressFillText";
import { AD, APP_COLORS } from "../utils/constants";

const PROGRESS_TEXT_DELAY = 10;

export function SubjectsScene() {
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
        fontFamily: "Outfit, system-ui, sans-serif",
      }}
    >
      {/* Ambient glow */}
      <GlowOrb
        color={APP_COLORS.blue}
        size={300}
        cx={AD.width / 2}
        cy={AD.height / 2}
        drift={20}
        speed={0.5}
        opacity={0.1}
      />

      {/* Particle field */}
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
            src={staticFile("assets/screenshots/subjects.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        </PhoneMockupStatic>
      </div>

      {/* Progress fill text below phone */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: phoneTop + PHONE_HEIGHT + 40,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ProgressFillText
          text="Grow."
          fontSize={96}
          color={APP_COLORS.blue}
          delay={PROGRESS_TEXT_DELAY}
        />
      </div>
    </div>
  );
}
