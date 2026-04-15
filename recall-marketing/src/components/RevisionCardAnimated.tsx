import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS, APP_COLORS } from "../utils/constants";

interface RevisionCardAnimatedProps {
  readonly liftFrame: number;
  readonly checkFrame: number;
  readonly style?: React.CSSProperties;
}

const CARD_WIDTH = 320;
const TIMELINE_SQUARES = 5;
const FILLED_SQUARES = 4;
const SQUARE_SIZE = 12;
const SQUARE_GAP = 6;
const TIMELINE_STAGGER = 3;
const TIMELINE_DELAY_OFFSET = 15;

function useSpring(frame: number, fps: number, delayFrame: number, config: object) {
  return spring({
    frame: Math.max(0, frame - delayFrame),
    fps,
    config,
  });
}

function CheckmarkSvg() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M2.5 7L5.5 10L11.5 4"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TimelineSquare({
  index,
  liftFrame,
}: {
  readonly index: number;
  readonly liftFrame: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const delayFrame = liftFrame + TIMELINE_DELAY_OFFSET + index * TIMELINE_STAGGER;
  const fillSpring = useSpring(frame, fps, delayFrame, AD_SPRINGS.snappy);
  const isFilled = index < FILLED_SQUARES && fillSpring > 0.5;

  return (
    <div
      style={{
        width: SQUARE_SIZE,
        height: SQUARE_SIZE,
        borderRadius: 2,
        backgroundColor: isFilled ? APP_COLORS.orange : "transparent",
        border: `1.5px solid ${isFilled ? APP_COLORS.orange : APP_COLORS.border}`,
        transition: "none",
        transform: `scale(${isFilled ? interpolate(fillSpring, [0.5, 0.75, 1], [0.7, 1.15, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1})`,
      }}
    />
  );
}

export function RevisionCardAnimated({
  liftFrame,
  checkFrame,
  style,
}: RevisionCardAnimatedProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Phase 1: Lift spring
  const liftSpring = useSpring(frame, fps, liftFrame, AD_SPRINGS.heavy);
  const scale = interpolate(liftSpring, [0, 1], [0.65, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const translateY = interpolate(liftSpring, [0, 1], [80, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shadowSpread = interpolate(liftSpring, [0, 1], [0, 30], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shadowOpacity = interpolate(liftSpring, [0, 1], [0, 0.5], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Phase 3: Checkbox spring
  const checkSpring = useSpring(frame, fps, checkFrame, AD_SPRINGS.bouncy);
  const checkboxScale = interpolate(checkSpring, [0, 0.6, 1], [0, 1.2, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const isChecked = checkSpring > 0.1;
  const cardOpacity = interpolate(checkSpring, [0, 1], [1, 0.4], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const checkboxBorderColor = isChecked ? APP_COLORS.green : APP_COLORS.border;
  const checkboxBg = isChecked ? APP_COLORS.green : "transparent";

  return (
    <div
      style={{
        width: CARD_WIDTH,
        transform: `scale(${scale}) translateY(${translateY}px)`,
        opacity: cardOpacity,
        boxShadow: `0px ${shadowSpread / 2}px ${shadowSpread}px rgba(0,0,0,${shadowOpacity})`,
        borderRadius: 20,
        ...style,
      }}
    >
      {/* Card body */}
      <div
        style={{
          backgroundColor: APP_COLORS.card,
          borderRadius: 20,
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {/* Top row */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* Icon circle */}
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              backgroundColor: `rgba(245, 158, 11, 0.3)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              fontSize: 20,
            }}
          >
            🧪
          </div>

          {/* Text column */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 3,
              flex: 1,
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: APP_COLORS.primaryText,
                fontFamily: "Outfit, sans-serif",
                lineHeight: 1.3,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              Acids, Bases &amp; Salts
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: APP_COLORS.secondaryText,
                fontFamily: "Outfit, sans-serif",
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              CHEMISTRY
            </span>
          </div>

          {/* Checkbox */}
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              border: `2px solid ${checkboxBorderColor}`,
              backgroundColor: checkboxBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              transform: `scale(${checkboxScale})`,
            }}
          >
            {isChecked && <CheckmarkSvg />}
          </div>
        </div>

        {/* Divider */}
        <div
          style={{
            height: 1,
            backgroundColor: APP_COLORS.border,
            marginLeft: -16,
            marginRight: -16,
          }}
        />

        {/* Bottom row: revision history */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: APP_COLORS.secondaryText,
              fontFamily: "Outfit, sans-serif",
              textTransform: "uppercase",
              letterSpacing: 0.8,
            }}
          >
            REVISION HISTORY
          </span>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              gap: SQUARE_GAP,
              alignItems: "center",
            }}
          >
            {Array.from({ length: TIMELINE_SQUARES }, (_, i) => (
              <TimelineSquare key={i} index={i} liftFrame={liftFrame} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
