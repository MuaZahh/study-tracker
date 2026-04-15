import React from "react";
import { APP_COLORS } from "../utils/constants";

export const PHONE_WIDTH = 340;
export const PHONE_HEIGHT = 720;
const BEZEL = 12;
const CORNER_RADIUS = 40;

interface PhoneMockupStaticProps {
  readonly children?: React.ReactNode;
  readonly scale?: number;
}

/**
 * Static phone frame with no entrance animation.
 * Scenes that use this component handle their own animations
 * and wrap/position this as needed.
 */
export const PhoneMockupStatic: React.FC<PhoneMockupStaticProps> = ({
  children,
  scale = 1,
}) => {
  return (
    <div
      style={{
        transform: `scale(${scale})`,
        transformOrigin: "center center",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      {/* Phone body */}
      <div
        style={{
          width: PHONE_WIDTH,
          height: PHONE_HEIGHT,
          borderRadius: CORNER_RADIUS,
          backgroundColor: APP_COLORS.card,
          border: `2px solid ${APP_COLORS.border}`,
          padding: BEZEL,
          position: "relative",
          boxShadow:
            "0 20px 60px rgba(0,0,0,0.5), 0 0 0 1px rgba(42,52,65,0.5)",
          boxSizing: "border-box",
        }}
      >
        {/* Side button — power */}
        <div
          style={{
            position: "absolute",
            right: -3,
            top: 100,
            width: 3,
            height: 48,
            backgroundColor: APP_COLORS.border,
            borderRadius: "0 2px 2px 0",
          }}
        />

        {/* Side buttons — volume */}
        <div
          style={{
            position: "absolute",
            left: -3,
            top: 80,
            width: 3,
            height: 32,
            backgroundColor: APP_COLORS.border,
            borderRadius: "2px 0 0 2px",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: -3,
            top: 124,
            width: 3,
            height: 32,
            backgroundColor: APP_COLORS.border,
            borderRadius: "2px 0 0 2px",
          }}
        />

        {/* Dynamic island / notch */}
        <div
          style={{
            position: "absolute",
            top: BEZEL + 6,
            left: "50%",
            transform: "translateX(-50%)",
            width: 90,
            height: 24,
            backgroundColor: "#000000",
            borderRadius: 12,
            zIndex: 10,
          }}
        />

        {/* Inner screen */}
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: CORNER_RADIUS - BEZEL,
            overflow: "hidden",
            backgroundColor: APP_COLORS.bg,
            position: "relative",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
