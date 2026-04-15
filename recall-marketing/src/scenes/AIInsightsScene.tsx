import {
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FadeUpBlur } from "../components/FadeUpBlur";
import { GlowOrb } from "../components/GlowOrb";
import { GradientText } from "../components/GradientText";
import { ParticleField } from "../components/ParticleField";
import {
  PhoneMockupStatic,
  PHONE_WIDTH,
} from "../components/PhoneMockupStatic";
import { ReadinessRingAnimated } from "../components/ReadinessRingAnimated";
import { AD, AD_SPRINGS, APP_COLORS } from "../utils/constants";

const RING_DELAY = 25;
const TEXT_DELAY = 35;
const RING_SIZE = 160;

export function AIInsightsScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const phoneLeft = AD.width / 2 - PHONE_WIDTH / 2;
  const phoneTop = AD.height * 0.08;

  // Ring lift-out spring
  const liftProgress = spring({
    frame: Math.max(0, frame - RING_DELAY),
    fps,
    config: AD_SPRINGS.heavy,
  });

  // Start position: inside phone at ~(AD.width * 0.35, AD.height * 0.3), small scale
  const startX = AD.width * 0.35;
  const startY = AD.height * 0.3;

  // End position: center-ish above phone, full size
  // Using left/top for the ring's top-left corner, so subtract half ring size
  const endX = AD.width / 2 - 80 - RING_SIZE / 2;
  const endY = AD.height * 0.15 - RING_SIZE / 2;

  const startXOffset = startX - RING_SIZE / 2;
  const startYOffset = startY - RING_SIZE / 2;

  const ringX = interpolate(liftProgress, [0, 1], [startXOffset, endX]);
  const ringY = interpolate(liftProgress, [0, 1], [startYOffset, endY]);
  const ringScale = interpolate(liftProgress, [0, 1], [0.4, 1.0]);
  const shadowBlur = interpolate(liftProgress, [0, 1], [0, 20]);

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
        color={APP_COLORS.purple}
        size={400}
        cx={AD.width / 2}
        cy={AD.height / 2}
        drift={30}
        speed={0.5}
        opacity={0.2}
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
            src={staticFile("assets/screenshots/ai-insights.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        </PhoneMockupStatic>
      </div>

      {/* Readiness ring — lifts out of phone */}
      <div
        style={{
          position: "absolute",
          left: ringX,
          top: ringY,
          transform: `scale(${ringScale})`,
          transformOrigin: "center center",
          filter: `drop-shadow(0 ${shadowBlur}px ${shadowBlur * 1.5}px rgba(139, 92, 246, 0.4))`,
          zIndex: 10,
        }}
      >
        <ReadinessRingAnimated
          delay={RING_DELAY}
          size={RING_SIZE}
          targetValue={72}
        />
      </div>

      {/* Bottom text */}
      <FadeUpBlur
        delay={TEXT_DELAY}
        style={{
          position: "absolute",
          bottom: AD.height * 0.08,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 12,
            fontSize: 48,
            fontWeight: 800,
            letterSpacing: -2,
            lineHeight: 1,
            color: APP_COLORS.primaryText,
          }}
        >
          <GradientText text="AI" fontSize={48} fontWeight={800} />
          <span>that knows you.</span>
        </span>
      </FadeUpBlur>
    </div>
  );
}
