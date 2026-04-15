import React from "react";
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import {} from "remotion";

// Pixel 7 Pro: 1dp = 3px at native 1080px width
const DP = 3;

interface PixelNotificationProps {
  /** Emoji icon for the app */
  readonly icon: string;
  /** Background color of the icon rounded square */
  readonly iconBg: string;
  /** App name / sender */
  readonly title: string;
  /** Notification body text */
  readonly body: string;
  /** Current Y position (controlled by parent, already interpolated) */
  readonly y: number;
  /** Opacity (controlled by parent) */
  readonly opacity: number;
}

/**
 * Material You lock screen notification pill — Pixel 7 Pro / Android 14.
 * Pure presentational — parent controls position and opacity.
 */
export const PixelNotification: React.FC<PixelNotificationProps> = ({
  icon,
  iconBg,
  title,
  body,
  y,
  opacity,
}) => {
  if (opacity <= 0) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: 16 * DP,
        right: 16 * DP,
        top: y,
        opacity,
        willChange: "transform",
      }}
    >
      <div
        style={{
          background: "rgba(22, 28, 48, 0.88)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderRadius: 28 * DP,
          padding: `${12 * DP}px ${16 * DP}px`,
          display: "flex",
          alignItems: "center",
          gap: 12 * DP,
          minHeight: 56 * DP,
        }}
      >
        {/* App icon */}
        <div
          style={{
            width: 32 * DP,
            height: 32 * DP,
            borderRadius: 8 * DP,
            backgroundColor: iconBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 16 * DP,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>

        {/* Text */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 2 * DP,
          }}
        >
          <div
            style={{
              fontFamily: "'Google Sans', Roboto, system-ui, sans-serif",
              fontSize: 14 * DP,
              fontWeight: 600,
              color: "rgba(255,255,255,0.95)",
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontFamily: "'Google Sans', Roboto, system-ui, sans-serif",
              fontSize: 13 * DP,
              fontWeight: 400,
              color: "rgba(255,255,255,0.68)",
              lineHeight: 1.3,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {body}
          </div>
        </div>

        {/* Chevron */}
        <div
          style={{
            width: 24 * DP,
            height: 24 * DP,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <svg width={16 * DP} height={16 * DP} viewBox="0 0 24 24" fill="none">
            <path
              d="M6 9L12 15L18 9"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
