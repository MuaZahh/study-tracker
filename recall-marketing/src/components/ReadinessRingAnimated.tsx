import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS, APP_COLORS } from "../utils/constants";

interface ReadinessRingAnimatedProps {
  readonly delay?: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly targetValue?: number;
}

const DEFAULT_DELAY = 0;
const DEFAULT_SIZE = 160;
const DEFAULT_STROKE_WIDTH = 10;
const DEFAULT_TARGET_VALUE = 72;

export function ReadinessRingAnimated({
  delay = DEFAULT_DELAY,
  size = DEFAULT_SIZE,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  targetValue = DEFAULT_TARGET_VALUE,
}: ReadinessRingAnimatedProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: AD_SPRINGS.smooth,
  });

  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const arcFraction = interpolate(progress, [0, 1], [0, targetValue / 100]);
  const dashOffset = circumference - arcFraction * circumference;

  const displayValue = Math.round(
    interpolate(progress, [0, 1], [0, targetValue]),
  );

  const opacity = interpolate(progress, [0, 0.1], [0, 1], {
    extrapolateRight: "clamp",
  });

  const numberFontSize = size * 0.3;
  const labelFontSize = size * 0.08;

  return (
    <div
      style={{
        width: size,
        height: size,
        opacity,
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg
        width={size}
        height={size}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        {/* Track ring */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={APP_COLORS.card2}
          strokeWidth={strokeWidth}
        />

        {/* Progress arc — rotated so arc starts from 12 o'clock */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={APP_COLORS.green}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>

      {/* Center content */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: size * 0.02,
          zIndex: 1,
        }}
      >
        <span
          style={{
            fontSize: numberFontSize,
            fontWeight: 800,
            color: APP_COLORS.primaryText,
            lineHeight: 1,
            fontFamily: "sans-serif",
          }}
        >
          {displayValue}
        </span>
        <span
          style={{
            fontSize: labelFontSize,
            fontWeight: 700,
            color: APP_COLORS.secondaryText,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            lineHeight: 1,
            fontFamily: "sans-serif",
          }}
        >
          Readiness
        </span>
      </div>
    </div>
  );
}
