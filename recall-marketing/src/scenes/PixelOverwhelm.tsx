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
import { PixelNotification } from "../components/PixelNotification";

// Ad canvas is 1080x1920 — use a slightly smaller dp multiplier so notifications fit
const DP = 2.4;

const SCREEN_WIDTH = 1080;
const SCREEN_HEIGHT = 1920;

// Notification sizing
const NOTIF_HEIGHT = 56 * DP; // ~134px
const NOTIF_GAP = 8 * DP;     // ~19px
const SLOT_HEIGHT = NOTIF_HEIGHT + NOTIF_GAP; // ~153px

// The lock screen screenshot has a centered clock around y≈520px.
// Notifications start just below that — approx 540px from the top.
const FIRST_NOTIF_Y = 540;
const OFFSCREEN_Y = -200;

// Index of the final "punchline" notification
const FINAL_INDEX = 17;

interface NotifData {
  readonly icon: string;
  readonly iconBg: string;
  readonly title: string;
  readonly body: string;
  readonly isFinal?: boolean;
}

const NOTIFICATIONS: readonly NotifData[] = [
  { icon: "💬", iconBg: "#1A73E8", title: "Jake", body: "party tmrw, you coming?? 🎉" },
  { icon: "👩", iconBg: "#0D904F", title: "Mum", body: "How's revision going? 👀" },
  { icon: "📅", iconBg: "#C5221F", title: "Calendar", body: "Biology exam in 3 days" },
  { icon: "🧪", iconBg: "#E37400", title: "Calendar", body: "Chemistry test tomorrow" },
  { icon: "💬", iconBg: "#1A73E8", title: "Group chat", body: "47 unread messages" },
  { icon: "👨", iconBg: "#0D904F", title: "Dad", body: "How did the mock go?" },
  { icon: "📅", iconBg: "#C5221F", title: "Reminder", body: "Results day: 47 days" },
  { icon: "📝", iconBg: "#7B1FA2", title: "Notes", body: "3 chapters still incomplete" },
  { icon: "📅", iconBg: "#C5221F", title: "Calendar", body: "Physics mock on Monday" },
  { icon: "💬", iconBg: "#1A73E8", title: "Sarah", body: "have you started revising yet 😭" },
  { icon: "📅", iconBg: "#C5221F", title: "School", body: "Coursework deadline Friday" },
  { icon: "👩", iconBg: "#0D904F", title: "Mum", body: "Your tutor called..." },
  { icon: "📝", iconBg: "#7B1FA2", title: "Reminder", body: "0/15 flashcards studied" },
  { icon: "💬", iconBg: "#1A73E8", title: "Tom", body: "bro I'm cooked for this exam 💀" },
  { icon: "📅", iconBg: "#C5221F", title: "Calendar", body: "Maths exam next week" },
  { icon: "💬", iconBg: "#1A73E8", title: "Group chat", body: "anyone got ch. 7 notes?" },
  { icon: "📅", iconBg: "#C5221F", title: "Reminder", body: "English essay overdue" },
  {
    icon: "📱",
    iconBg: "#FFFFFF",
    title: "You",
    body: "This is how you're studying right now.",
    isFinal: true,
  },
];

/**
 * Maps notification index to the frame it first appears.
 *
 * Phase 1 (indices 0-2):  1 per 15 frames → frames 0, 15, 30
 * Phase 2 (indices 3-9):  accelerating gap shrinks 10→3
 * Phase 3 (indices 10-16): rapid fire ~2 frames apart (starts ~frame 75)
 * Phase 4 (index 17):     final notification, enters at frame 88
 */
function getEnterFrame(index: number): number {
  // Phase 1: normal pace
  if (index < 3) {
    return index * 15;
  }

  // Phase 2: accelerating, starting at frame 45
  if (index < 10) {
    const phase2Start = 45;
    let elapsed = 0;
    for (let i = 3; i < index; i++) {
      // Gap shrinks: starts at 10, decreases by 1 each step, floors at 3
      const gap = Math.max(10 - (i - 3) * 1.2, 3);
      elapsed += gap;
    }
    return Math.round(phase2Start + elapsed);
  }

  // Phase 3: rapid fire starting at frame 75
  if (index < FINAL_INDEX) {
    const phase3Start = 75;
    return Math.round(phase3Start + (index - 10) * 2);
  }

  // Phase 4: final notification
  return 88;
}

/**
 * Computes the animated Y position and opacity for a single notification.
 *
 * Model (same as NotificationDemo):
 * - Own enter: spring from OFFSCREEN_Y → FIRST_NOTIF_Y
 * - Each later notification pushes this one down by one slot (spring-driven)
 */
function useNotificationState(
  index: number,
  fps: number,
  frame: number,
): { readonly y: number; readonly opacity: number } {
  const enterFrame = getEnterFrame(index);

  if (frame < enterFrame) {
    return { y: OFFSCREEN_Y, opacity: 0 };
  }

  const localFrame = frame - enterFrame;

  // Own enter spring
  const enterSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 20, stiffness: 170, mass: 0.6 },
  });

  const enterY = interpolate(enterSpring, [0, 1], [OFFSCREEN_Y, FIRST_NOTIF_Y]);

  const opacity = interpolate(enterSpring, [0, 0.25], [0, 1], {
    extrapolateRight: "clamp",
  });

  // Accumulate downward shifts from every notification that entered after this one
  let shiftY = 0;
  for (let later = index + 1; later < NOTIFICATIONS.length; later++) {
    const laterEnter = getEnterFrame(later);
    if (frame < laterEnter) break;

    const framesSinceLaterEntered = frame - laterEnter;
    const isPhase3 = laterEnter >= 75;

    const shiftSpring = spring({
      frame: framesSinceLaterEntered,
      fps,
      config: isPhase3
        ? { damping: 25, stiffness: 300, mass: 0.3 }
        : { damping: 20, stiffness: 170, mass: 0.6 },
    });

    // In phase 3 compress spacing so the flood effect reads clearly
    const effectiveSlot = isPhase3 ? SLOT_HEIGHT * 0.45 : SLOT_HEIGHT;
    shiftY += interpolate(shiftSpring, [0, 1], [0, effectiveSlot]);
  }

  return { y: enterY + shiftY, opacity };
}

const AnimatedNotification: React.FC<{
  readonly index: number;
  readonly data: NotifData;
}> = ({ index, data }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { y, opacity } = useNotificationState(index, fps, frame);

  // Final notification gets a slightly elevated visual treatment
  const resolvedIconBg =
    data.isFinal && data.iconBg === "#FFFFFF"
      ? "rgba(255,255,255,0.15)"
      : data.iconBg;

  return (
    <PixelNotification
      icon={data.icon}
      iconBg={resolvedIconBg}
      title={data.title}
      body={data.body}
      y={y}
      opacity={opacity}
    />
  );
};

/**
 * Scene 1 — Notification flood on a Pixel lock screen.
 *
 * Duration: 105 frames (3.5 s at 30 fps)
 * Canvas:   1080 × 1920
 *
 * 18 notifications arrive in four pacing phases — normal → accelerating →
 * rapid-fire → single punchline — layered over a real Pixel 7 Pro lock
 * screen screenshot.
 */
export const PixelOverwhelm: React.FC = () => {
  const frame = useCurrentFrame();

  // Hard-cut to black at end of scene
  if (frame >= 105) {
    return (
      <AbsoluteFill
        style={{ backgroundColor: "#000", width: SCREEN_WIDTH, height: SCREEN_HEIGHT }}
      />
    );
  }

  return (
    <AbsoluteFill
      style={{
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT,
        overflow: "hidden",
      }}
    >
      {/* Real Pixel 7 Pro lock screen screenshot as full-bleed background */}
      <Img
        src={staticFile("assets/screenshots/lockscreen.png")}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: "center top",
        }}
      />

      {/* Subtle dark scrim so notifications read clearly over the screenshot */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(180deg, transparent 30%, rgba(0,0,0,0.25) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Notifications — each independently animated via spring system */}
      {NOTIFICATIONS.map((data, i) => (
        <AnimatedNotification key={i} index={i} data={data} />
      ))}
    </AbsoluteFill>
  );
};
