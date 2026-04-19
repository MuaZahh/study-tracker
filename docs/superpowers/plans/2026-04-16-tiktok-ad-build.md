# Recall TikTok Ad — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 25-second TikTok ad in Remotion with 8 scenes: notification flood hook, brand reveal, home screen with animated revision card pull-out, chapters, study modes, AI insights with readiness ring pull-out, subjects progress, and CTA.

**Architecture:** Master `TikTokAd` composition orchestrates 8 scene components via `TransitionSeries`. Each scene is also registered as an individual composition for isolated preview. Reusable text animation components (`CharacterAssembly`, `ScaleSlam`, `FadeUpBlur`, `ProgressFillText`, `GradientText`) are shared across scenes. Phone mockup with content swapping hosts screenshots and video recordings. Two recreated app elements (revision card, readiness ring) lift out of the phone for animated highlights.

**Tech Stack:** Remotion 4, React 19, TypeScript 5.9, `@remotion/transitions` (TransitionSeries, fade, springTiming), `OffthreadVideo` for .webm recordings, SVG for progress rings, CSS transforms for 3D effects.

**Design spec:** `~/.claude/projects/-Users-zaheemnazoordeen-study-tracker/memory/project_tiktok_ad.md`

---

## File Structure

```
recall-marketing/src/
  Root.tsx                          ← MODIFY: register TikTokAd + individual scene compositions
  utils/
    constants.ts                    ← MODIFY: add AD colors, springs, timing constants
  components/
    PixelNotification.tsx           ← EXISTS: no changes needed
    GlowOrb.tsx                     ← EXISTS: reused in scenes 2, 3, 8
    ParticleField.tsx               ← EXISTS: reused in scenes 3-8
    FadeIn.tsx                      ← EXISTS: reused for basic fades
    PhoneMockupStatic.tsx           ← CREATE: phone frame for screenshots/videos (no entrance animation)
    RevisionCardAnimated.tsx        ← CREATE: recreated revision card with timeline + checkbox + ripple
    ReadinessRingAnimated.tsx       ← CREATE: SVG ring with number count-up + arc fill
    CharacterAssembly.tsx           ← CREATE: per-letter spring text animation
    ScaleSlam.tsx                   ← CREATE: heavy spring scale text
    FadeUpBlur.tsx                  ← CREATE: blur + translateY spring text
    ProgressFillText.tsx            ← CREATE: letters fill via clipPath
    GradientText.tsx                ← CREATE: purple gradient text for "AI"
    CheckboxRipple.tsx              ← CREATE: radial shockwave effect
  scenes/
    TikTokAd.tsx                    ← CREATE: master 750-frame composition
    PixelOverwhelm.tsx              ← CREATE: scene 1 (uses lockscreen.png + PixelNotification)
    RecallFixesThis.tsx             ← CREATE: scene 2
    HomeRevisionScene.tsx           ← CREATE: scene 3 (phone + revision card pull-out)
    ChaptersScene.tsx               ← CREATE: scene 4
    StudyModesScene.tsx             ← CREATE: scene 5 (quick-cuts learn/match recordings)
    AIInsightsScene.tsx             ← CREATE: scene 6 (readiness ring pull-out)
    SubjectsScene.tsx               ← CREATE: scene 7
    CTAScene.tsx                    ← CREATE: scene 8
```

---

## Task 1: Constants & Spring Presets

**Files:**
- Modify: `recall-marketing/src/utils/constants.ts`

- [ ] **Step 1: Add ad-specific constants to constants.ts**

```ts
// ── Ad timing (in frames at 30fps) ──────────────────────────────────
export const AD = {
  fps: 30,
  width: 1080,
  height: 1920,
  totalFrames: 750, // 25s

  // Scene boundaries (frame numbers)
  scene1End: 105,       // 3.5s — notification flood
  scene2Start: 105,
  scene2End: 135,       // 4.5s — "Recall fixes this."
  scene3Start: 135,
  scene3End: 270,       // 9s — home + revision card
  scene4Start: 270,
  scene4End: 345,       // 11.5s — chapters
  scene5Start: 345,
  scene5End: 450,       // 15s — study modes
  scene6Start: 450,
  scene6End: 555,       // 18.5s — AI insights
  scene7Start: 555,
  scene7End: 645,       // 21.5s — subjects progress
  scene8Start: 645,
  scene8End: 750,       // 25s — CTA
} as const;

// ── App design tokens (from Recall app theme.ts) ────────────────────
export const APP_COLORS = {
  bg: "#0B0E14",
  card: "#151A23",
  card2: "#1D2430",
  primaryText: "#FFFFFF",
  secondaryText: "#94A3B8",
  border: "#2A3441",
  green: "#10B981",
  orange: "#F59E0B",
  red: "#EF4444",
  purple: "#8B5CF6",
  blue: "#3B82F6",
  greenDim: "rgba(16, 185, 129, 0.15)",
  purpleDim: "rgba(139, 92, 246, 0.1)",
} as const;

// ── Spring presets ──────────────────────────────────────────────────
export const AD_SPRINGS = {
  smooth: { damping: 200 },
  snappy: { damping: 20, stiffness: 200 },
  bouncy: { damping: 8, stiffness: 100 },
  heavy: { damping: 15, stiffness: 80, mass: 2 },
  slam: { damping: 15, stiffness: 300, mass: 1.5 },
} as const;
```

- [ ] **Step 2: Verify no TypeScript errors**

Run: `cd recall-marketing && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/utils/constants.ts
git commit -m "feat(ad): add timing constants, app color tokens, spring presets"
```

---

## Task 2: Reusable Text Animation Components

**Files:**
- Create: `recall-marketing/src/components/CharacterAssembly.tsx`
- Create: `recall-marketing/src/components/ScaleSlam.tsx`
- Create: `recall-marketing/src/components/FadeUpBlur.tsx`
- Create: `recall-marketing/src/components/ProgressFillText.tsx`
- Create: `recall-marketing/src/components/GradientText.tsx`

- [ ] **Step 1: Create CharacterAssembly component**

Per-letter spring animation. Each letter starts at a random scattered position and springs to its final position with staggered delays.

```tsx
// src/components/CharacterAssembly.tsx
import React, { useMemo } from "react";
import { interpolate, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface CharacterAssemblyProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly fontWeight?: number;
  readonly delay?: number;
  readonly staggerFrames?: number;
  readonly scatterX?: number;
  readonly scatterY?: number;
}

export const CharacterAssembly: React.FC<CharacterAssemblyProps> = ({
  text,
  fontSize = 64,
  color = "#FFFFFF",
  fontWeight = 800,
  delay = 0,
  staggerFrames = 1,
  scatterX = 30,
  scatterY = 40,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const chars = useMemo(() => {
    return [...text].map((char, i) => ({
      char,
      startX: (random(`char-x-${i}-${text}`) - 0.5) * 2 * scatterX,
      startY: scatterY + random(`char-y-${i}-${text}`) * scatterY * 0.5,
    }));
  }, [text, scatterX, scatterY]);

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        flexWrap: "wrap",
      }}
    >
      {chars.map((c, i) => {
        const charDelay = delay + i * staggerFrames;
        const s = spring({
          frame,
          fps,
          config: AD_SPRINGS.snappy,
          delay: charDelay,
        });

        const x = interpolate(s, [0, 1], [c.startX, 0]);
        const y = interpolate(s, [0, 1], [c.startY, 0]);
        const opacity = interpolate(s, [0, 0.3], [0, 1], {
          extrapolateRight: "clamp",
        });

        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              fontSize,
              fontWeight,
              color,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -2,
              opacity,
              transform: `translate(${x}px, ${y}px)`,
              whiteSpace: c.char === " " ? "pre" : undefined,
            }}
          >
            {c.char}
          </span>
        );
      })}
    </div>
  );
};
```

- [ ] **Step 2: Create ScaleSlam component**

Single word that slams in from 1.3x scale to 1.0x with heavy spring.

```tsx
// src/components/ScaleSlam.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface ScaleSlamProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly delay?: number;
}

export const ScaleSlam: React.FC<ScaleSlamProps> = ({
  text,
  fontSize = 96,
  color = "#FFFFFF",
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({ frame, fps, config: AD_SPRINGS.slam, delay });

  const scale = interpolate(s, [0, 1], [1.3, 1]);
  const opacity = interpolate(s, [0, 0.2], [0, 1], {
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        textAlign: "center",
        opacity,
        transform: `scale(${scale})`,
      }}
    >
      <span
        style={{
          fontSize,
          fontWeight: 800,
          color,
          fontFamily: "Outfit, system-ui, sans-serif",
          letterSpacing: -3,
        }}
      >
        {text}
      </span>
    </div>
  );
};
```

- [ ] **Step 3: Create FadeUpBlur component**

Text fades up from below with blur clearing.

```tsx
// src/components/FadeUpBlur.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface FadeUpBlurProps {
  readonly children: React.ReactNode;
  readonly delay?: number;
  readonly style?: React.CSSProperties;
}

export const FadeUpBlur: React.FC<FadeUpBlurProps> = ({
  children,
  delay = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({ frame, fps, config: AD_SPRINGS.smooth, delay });

  const y = interpolate(s, [0, 1], [20, 0]);
  const blur = interpolate(s, [0, 1], [8, 0]);
  const opacity = interpolate(s, [0, 1], [0, 1]);

  return (
    <div
      style={{
        opacity,
        transform: `translateY(${y}px)`,
        filter: `blur(${blur}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
```

- [ ] **Step 4: Create ProgressFillText component**

Letters start as outlines and fill with color from bottom to top.

```tsx
// src/components/ProgressFillText.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS } from "../utils/constants";

interface ProgressFillTextProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly color?: string;
  readonly delay?: number;
  readonly staggerFrames?: number;
}

export const ProgressFillText: React.FC<ProgressFillTextProps> = ({
  text,
  fontSize = 96,
  color = "#3B82F6",
  delay = 0,
  staggerFrames = 3,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      {[...text].map((char, i) => {
        const charDelay = delay + i * staggerFrames;
        const s = spring({ frame, fps, config: AD_SPRINGS.smooth, delay: charDelay });

        // Fill from bottom: clipPath inset top starts at 100% (fully hidden) and goes to 0%
        const clipTop = interpolate(s, [0, 1], [100, 0]);

        return (
          <span key={i} style={{ position: "relative", display: "inline-block" }}>
            {/* Outline layer — always visible */}
            <span
              style={{
                fontSize,
                fontWeight: 800,
                fontFamily: "Outfit, system-ui, sans-serif",
                letterSpacing: -3,
                color: "transparent",
                WebkitTextStroke: `2px ${color}`,
              }}
            >
              {char}
            </span>
            {/* Fill layer — clips from bottom to top */}
            <span
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                fontSize,
                fontWeight: 800,
                fontFamily: "Outfit, system-ui, sans-serif",
                letterSpacing: -3,
                color,
                clipPath: `inset(${clipTop}% 0 0 0)`,
              }}
            >
              {char}
            </span>
          </span>
        );
      })}
    </div>
  );
};
```

- [ ] **Step 5: Create GradientText component**

Text with animated purple gradient.

```tsx
// src/components/GradientText.tsx
import React from "react";
import { useCurrentFrame } from "remotion";

interface GradientTextProps {
  readonly text: string;
  readonly fontSize?: number;
  readonly fontWeight?: number;
}

export const GradientText: React.FC<GradientTextProps> = ({
  text,
  fontSize = 64,
  fontWeight = 800,
}) => {
  const frame = useCurrentFrame();
  const angle = 135 + Math.sin(frame * 0.05) * 15;

  return (
    <span
      style={{
        fontSize,
        fontWeight,
        fontFamily: "Outfit, system-ui, sans-serif",
        letterSpacing: -2,
        background: `linear-gradient(${angle}deg, #8B5CF6, #BC82F3, #8B5CF6)`,
        backgroundClip: "text",
        WebkitBackgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      }}
    >
      {text}
    </span>
  );
};
```

- [ ] **Step 6: Verify TypeScript**

Run: `cd recall-marketing && npx tsc --noEmit`

- [ ] **Step 7: Commit**

```bash
git add src/components/CharacterAssembly.tsx src/components/ScaleSlam.tsx src/components/FadeUpBlur.tsx src/components/ProgressFillText.tsx src/components/GradientText.tsx
git commit -m "feat(ad): add 5 reusable text animation components"
```

---

## Task 3: PhoneMockupStatic + CheckboxRipple

**Files:**
- Create: `recall-marketing/src/components/PhoneMockupStatic.tsx`
- Create: `recall-marketing/src/components/CheckboxRipple.tsx`

- [ ] **Step 1: Create PhoneMockupStatic — a phone frame that renders children inside**

This is different from the existing PhoneMockup — no entrance animation, just a frame. Content (screenshots, videos) is passed as children and rendered inside the screen area.

```tsx
// src/components/PhoneMockupStatic.tsx
import React from "react";
import { APP_COLORS } from "../utils/constants";

const PHONE_WIDTH = 340;
const PHONE_HEIGHT = 720;
const BEZEL = 12;
const CORNER_RADIUS = 40;

interface PhoneMockupStaticProps {
  readonly children: React.ReactNode;
  readonly scale?: number;
}

export const PhoneMockupStatic: React.FC<PhoneMockupStaticProps> = ({
  children,
  scale = 1,
}) => {
  return (
    <div
      style={{
        width: PHONE_WIDTH,
        height: PHONE_HEIGHT,
        borderRadius: CORNER_RADIUS,
        backgroundColor: APP_COLORS.card,
        border: `2px solid ${APP_COLORS.border}`,
        padding: BEZEL,
        position: "relative",
        boxShadow: "0 20px 60px rgba(0,0,0,0.5), 0 0 0 1px rgba(42,52,65,0.5)",
        overflow: "hidden",
        transform: `scale(${scale})`,
        transformOrigin: "center center",
      }}
    >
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
  );
};

export { PHONE_WIDTH, PHONE_HEIGHT };
```

- [ ] **Step 2: Create CheckboxRipple — radial shockwave effect**

```tsx
// src/components/CheckboxRipple.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS, APP_COLORS } from "../utils/constants";

interface CheckboxRippleProps {
  readonly triggerFrame: number;
  readonly cx: number;
  readonly cy: number;
  readonly maxRadius?: number;
}

export const CheckboxRipple: React.FC<CheckboxRippleProps> = ({
  triggerFrame,
  cx,
  cy,
  maxRadius = 300,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const localFrame = frame - triggerFrame;
  if (localFrame < 0) return null;

  const s = spring({
    frame: localFrame,
    fps,
    config: { damping: 30, stiffness: 60, mass: 1 },
  });

  const radius = interpolate(s, [0, 1], [0, maxRadius]);
  const opacity = interpolate(s, [0, 0.3, 1], [0, 0.4, 0]);
  const borderWidth = interpolate(s, [0, 1], [4, 1]);

  if (opacity <= 0) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: cx - radius,
        top: cy - radius,
        width: radius * 2,
        height: radius * 2,
        borderRadius: "50%",
        border: `${borderWidth}px solid ${APP_COLORS.green}`,
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};
```

- [ ] **Step 3: Verify TypeScript**

Run: `cd recall-marketing && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/PhoneMockupStatic.tsx src/components/CheckboxRipple.tsx
git commit -m "feat(ad): add phone mockup frame and checkbox ripple effect"
```

---

## Task 4: RevisionCardAnimated

**Files:**
- Create: `recall-marketing/src/components/RevisionCardAnimated.tsx`

- [ ] **Step 1: Create the animated revision card component**

Matches the actual app's "Acids, Bases & Salts — CHEMISTRY" card from the home screenshot. Has timeline squares that fill, checkbox that animates, and supports pull-out positioning.

```tsx
// src/components/RevisionCardAnimated.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS, APP_COLORS } from "../utils/constants";

interface RevisionCardAnimatedProps {
  /** Frame at which the card starts lifting out */
  readonly liftFrame: number;
  /** Frame at which checkbox animates */
  readonly checkFrame: number;
  /** How far the card has lifted (0 = inside phone, 1 = fully expanded) */
  readonly style?: React.CSSProperties;
}

export const RevisionCardAnimated: React.FC<RevisionCardAnimatedProps> = ({
  liftFrame,
  checkFrame,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Lift animation
  const liftProgress = spring({ frame, fps, config: AD_SPRINGS.heavy, delay: liftFrame });
  const cardScale = interpolate(liftProgress, [0, 1], [0.65, 1]);
  const cardY = interpolate(liftProgress, [0, 1], [80, 0]);
  const cardShadow = interpolate(liftProgress, [0, 1], [0, 30]);

  // Checkbox animation
  const checkProgress = spring({ frame, fps, config: AD_SPRINGS.bouncy, delay: checkFrame });
  const checkScale = interpolate(checkProgress, [0, 0.5, 1], [0, 1.2, 1]);
  const cardDim = interpolate(checkProgress, [0, 1], [1, 0.4]);

  // Timeline squares fill — 5 squares, staggered before checkbox
  const timelineStart = liftFrame + 15;

  return (
    <div
      style={{
        transform: `translateY(${cardY}px) scale(${cardScale})`,
        opacity: cardDim,
        filter: `drop-shadow(0 ${cardShadow}px ${cardShadow * 2}px rgba(0,0,0,0.5))`,
        ...style,
      }}
    >
      <div
        style={{
          backgroundColor: APP_COLORS.card,
          borderRadius: 20,
          padding: 16,
          width: 320,
        }}
      >
        {/* Top row: icon + text + checkbox */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* Orange icon circle */}
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              backgroundColor: `${APP_COLORS.orange}30`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
            }}
          >
            🧪
          </div>

          {/* Text */}
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: APP_COLORS.primaryText,
                fontFamily: "Outfit, system-ui, sans-serif",
              }}
            >
              Acids, Bases & Salts
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: APP_COLORS.secondaryText,
                fontFamily: "Outfit, system-ui, sans-serif",
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              CHEMISTRY
            </div>
          </div>

          {/* Checkbox */}
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              border: checkProgress > 0.01
                ? `2px solid ${APP_COLORS.green}`
                : `2px solid ${APP_COLORS.border}`,
              backgroundColor: checkProgress > 0.01 ? APP_COLORS.green : "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `scale(${checkScale})`,
            }}
          >
            {checkProgress > 0.01 && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 13l4 4L19 7"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        </div>

        {/* Timeline squares row */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 6,
            marginTop: 12,
            paddingTop: 12,
            borderTop: `1px solid ${APP_COLORS.border}`,
          }}
        >
          <div
            style={{
              fontSize: 9,
              fontWeight: 700,
              color: APP_COLORS.secondaryText,
              textTransform: "uppercase",
              letterSpacing: 1,
              marginRight: 8,
              alignSelf: "center",
            }}
          >
            REVISION HISTORY
          </div>
          {[0, 1, 2, 3, 4].map((i) => {
            const squareDelay = timelineStart + i * 3;
            const squareProgress = spring({ frame, fps, config: AD_SPRINGS.snappy, delay: squareDelay });
            const filled = i < 4; // 4 out of 5 filled
            return (
              <div
                key={i}
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 2,
                  backgroundColor: filled
                    ? interpolate(squareProgress, [0, 1], [0, 1]) > 0.5
                      ? APP_COLORS.orange
                      : "transparent"
                    : "transparent",
                  border: `1.5px solid ${filled ? APP_COLORS.orange : APP_COLORS.border}`,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Verify TypeScript**

Run: `cd recall-marketing && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/RevisionCardAnimated.tsx
git commit -m "feat(ad): add animated revision card with timeline fill and checkbox"
```

---

## Task 5: ReadinessRingAnimated

**Files:**
- Create: `recall-marketing/src/components/ReadinessRingAnimated.tsx`

- [ ] **Step 1: Create the animated readiness ring component**

SVG ring that counts up from 0 to 72, arc fills with color.

```tsx
// src/components/ReadinessRingAnimated.tsx
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AD_SPRINGS, APP_COLORS } from "../utils/constants";

interface ReadinessRingAnimatedProps {
  readonly delay?: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly targetValue?: number;
}

export const ReadinessRingAnimated: React.FC<ReadinessRingAnimatedProps> = ({
  delay = 0,
  size = 160,
  strokeWidth = 10,
  targetValue = 72,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({ frame, fps, config: AD_SPRINGS.smooth, delay });

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const progress = interpolate(s, [0, 1], [0, targetValue / 100]);
  const dashOffset = circumference * (1 - progress);
  const displayNumber = Math.round(interpolate(s, [0, 1], [0, targetValue]));
  const opacity = interpolate(s, [0, 0.1], [0, 1], { extrapolateRight: "clamp" });

  return (
    <div
      style={{
        width: size,
        height: size,
        position: "relative",
        opacity,
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={APP_COLORS.card2}
          strokeWidth={strokeWidth}
        />
        {/* Green arc — exam readiness */}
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
      {/* Center number */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span
          style={{
            fontSize: size * 0.3,
            fontWeight: 800,
            color: APP_COLORS.primaryText,
            fontFamily: "Outfit, system-ui, sans-serif",
            lineHeight: 1,
          }}
        >
          {displayNumber}
        </span>
        <span
          style={{
            fontSize: size * 0.08,
            fontWeight: 700,
            color: APP_COLORS.secondaryText,
            fontFamily: "Outfit, system-ui, sans-serif",
            textTransform: "uppercase",
            letterSpacing: 1,
            marginTop: 2,
          }}
        >
          READINESS
        </span>
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Verify TypeScript and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/components/ReadinessRingAnimated.tsx
git commit -m "feat(ad): add animated readiness ring with number count-up"
```

---

## Task 6: Scene 1 — PixelOverwhelm

**Files:**
- Create: `recall-marketing/src/scenes/PixelOverwhelm.tsx`

- [ ] **Step 1: Create Scene 1**

Adapts the existing `NotificationDemo` but uses the actual `lockscreen.png` as background, adjusts layout for the centered clock format, and adds the deceleration + final notification.

This scene runs for 105 frames (3.5s). The lock screen screenshot is the base, notifications layer on top, accelerate → decelerate → final notification → hold.

**Note:** The lock screen has a CENTERED clock ("05:22" in huge stacked digits), so notifications should start below the center of the screen (~60% from top) rather than below a top-left clock.

```tsx
// src/scenes/PixelOverwhelm.tsx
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
import { AD } from "../utils/constants";

// Pixel 7 Pro: 1dp = 3px at native resolution, but we're rendering at 1080x1920
// Notifications render proportionally
const NOTIF_HEIGHT = 60;
const NOTIF_GAP = 8;
const FIRST_NOTIF_Y = 520; // below the centered clock on lockscreen

interface NotifData {
  readonly icon: string;
  readonly iconBg: string;
  readonly title: string;
  readonly body: string;
}

const NOTIFICATIONS: readonly NotifData[] = [
  { icon: "\u{1F4AC}", iconBg: "#1A73E8", title: "Jake", body: "party tmrw, you coming?? \u{1F389}" },
  { icon: "\u{1F469}", iconBg: "#0D904F", title: "Mum", body: "How\u2019s revision going? \u{1F440}" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "Calendar", body: "Biology exam in 3 days" },
  { icon: "\u{1F9EA}", iconBg: "#E37400", title: "Calendar", body: "Chemistry test tomorrow" },
  { icon: "\u{1F4AC}", iconBg: "#1A73E8", title: "Group chat", body: "47 unread messages" },
  { icon: "\u{1F468}", iconBg: "#0D904F", title: "Dad", body: "How did the mock go?" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "Reminder", body: "Results day: 47 days" },
  { icon: "\u{1F4DD}", iconBg: "#7B1FA2", title: "Notes", body: "3 chapters still incomplete" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "Calendar", body: "Physics mock on Monday" },
  { icon: "\u{1F4AC}", iconBg: "#1A73E8", title: "Sarah", body: "have you started revising yet \u{1F62D}" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "School", body: "Coursework deadline Friday" },
  { icon: "\u{1F469}", iconBg: "#0D904F", title: "Mum", body: "Your tutor called..." },
  { icon: "\u{1F4DD}", iconBg: "#7B1FA2", title: "Reminder", body: "0/15 flashcards studied" },
  { icon: "\u{1F4AC}", iconBg: "#1A73E8", title: "Group chat", body: "anyone got ch. 7 notes?" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "Calendar", body: "Maths exam next week" },
  { icon: "\u{1F4AC}", iconBg: "#1A73E8", title: "Tom", body: "bro I\u2019m cooked for this exam \u{1F480}" },
  { icon: "\u{1F4C5}", iconBg: "#C5221F", title: "Reminder", body: "English essay overdue" },
  { icon: "\u{1F468}", iconBg: "#0D904F", title: "Dad", body: "We need to talk about your grades" },
  // Final notification — distinct
  { icon: "\u{1F4F1}", iconBg: "#FFFFFF", title: "You", body: "This is how you\u2019re studying right now." },
];

function getEnterFrame(index: number): number {
  if (index < 3) return index * 15; // Phase 1: slow
  if (index < 8) {
    let elapsed = 0;
    for (let i = 0; i < index - 3; i++) elapsed += 10 - i * 1.5;
    return Math.round(45 + elapsed);
  }
  if (index < NOTIFICATIONS.length - 1) {
    return Math.round(75 + (index - 8) * 2); // Phase 3: rapid
  }
  // Final notification — arrives after deceleration
  return 95;
}

function useNotificationY(
  index: number,
  fps: number,
  frame: number,
): { y: number; opacity: number } {
  const enterFrame = getEnterFrame(index);
  if (frame < enterFrame) return { y: -100, opacity: 0 };

  const enterSpring = spring({
    frame: frame - enterFrame,
    fps,
    config: { damping: 22, stiffness: 180, mass: 0.5 },
  });

  const enterY = interpolate(enterSpring, [0, 1], [-100, FIRST_NOTIF_Y]);
  const opacity = interpolate(enterSpring, [0, 0.25], [0, 1], { extrapolateRight: "clamp" });

  let shiftY = 0;
  for (let later = index + 1; later < NOTIFICATIONS.length; later++) {
    const laterEnter = getEnterFrame(later);
    if (frame < laterEnter) break;
    const isRapid = laterEnter >= 75;
    const shiftSpring = spring({
      frame: frame - laterEnter,
      fps,
      config: isRapid ? { damping: 25, stiffness: 300, mass: 0.3 } : { damping: 22, stiffness: 180, mass: 0.5 },
    });
    const effectiveSlot = isRapid ? (NOTIF_HEIGHT + NOTIF_GAP) * 0.45 : NOTIF_HEIGHT + NOTIF_GAP;
    shiftY += interpolate(shiftSpring, [0, 1], [0, effectiveSlot]);
  }

  return { y: enterY + shiftY, opacity };
}

const AnimatedNotif: React.FC<{ readonly index: number; readonly data: NotifData }> = ({ index, data }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { y, opacity } = useNotificationY(index, fps, frame);
  const isFinal = index === NOTIFICATIONS.length - 1;

  return (
    <PixelNotification
      icon={data.icon}
      iconBg={data.iconBg}
      title={data.title}
      body={data.body}
      y={y}
      opacity={opacity}
    />
  );
};

export const PixelOverwhelm: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* Lock screen background */}
      <Img
        src={staticFile("assets/screenshots/lockscreen.png")}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />

      {/* Notifications */}
      {NOTIFICATIONS.map((data, i) => (
        <AnimatedNotif key={i} index={i} data={data} />
      ))}
    </AbsoluteFill>
  );
};
```

**NOTE:** The `PixelNotification` component needs to be updated to work at 1080x1920 canvas (not the 1080x2400 Pixel native res we built the demo at). The dp scaling factor needs adjustment. This will be handled in a refinement step after initial assembly.

- [ ] **Step 2: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/PixelOverwhelm.tsx
git commit -m "feat(ad): scene 1 — notification flood on lock screen"
```

---

## Task 7: Scene 2 — RecallFixesThis

**Files:**
- Create: `recall-marketing/src/scenes/RecallFixesThis.tsx`

- [ ] **Step 1: Create Scene 2 — hard cut brand statement**

```tsx
// src/scenes/RecallFixesThis.tsx
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { APP_COLORS, AD } from "../utils/constants";

export const RecallFixesThis: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      {/* Subtle purple glow */}
      <GlowOrb
        color={APP_COLORS.purple}
        size={300}
        cx={AD.width / 2}
        cy={AD.height * 0.4}
        drift={10}
        speed={0.5}
        opacity={0.15}
      />

      {/* Centered content */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        {/* Recall icon */}
        <Img
          src={staticFile("assets/recall-icon.png")}
          style={{ width: 56, height: 56 }}
        />

        {/* Text — no animation, hard cut appearance */}
        <span
          style={{
            fontSize: 72,
            fontWeight: 800,
            color: APP_COLORS.primaryText,
            fontFamily: "Outfit, system-ui, sans-serif",
            letterSpacing: -2,
            textAlign: "center",
          }}
        >
          Recall fixes this.
        </span>
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/RecallFixesThis.tsx
git commit -m "feat(ad): scene 2 — 'Recall fixes this.' brand statement"
```

---

## Task 8: Scene 3 — HomeRevisionScene

**Files:**
- Create: `recall-marketing/src/scenes/HomeRevisionScene.tsx`

- [ ] **Step 1: Create Scene 3 — phone rises, text, revision card pull-out**

This is the most complex scene. Phone springs up from below (covering "Recall fixes this." from scene 2), shows home screenshot, text appears, revision card lifts out and animates.

The scene runs for 135 frames (4.5s) within its own local time (frame 0 = scene start).

```tsx
// src/scenes/HomeRevisionScene.tsx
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
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { PhoneMockupStatic } from "../components/PhoneMockupStatic";
import { RevisionCardAnimated } from "../components/RevisionCardAnimated";
import { CheckboxRipple } from "../components/CheckboxRipple";
import { CharacterAssembly } from "../components/CharacterAssembly";
import { FadeUpBlur } from "../components/FadeUpBlur";
import { AD_SPRINGS, APP_COLORS, AD } from "../utils/constants";

// Local timing (relative to scene start)
const PHONE_ENTER = 0;
const TEXT1_ENTER = 30; // "Everything. Right here."
const CARD_LIFT = 55;
const CARD_CHECK = 90;
const TEXT2_ENTER = 70; // "Recall tells you what to revise. And when."

export const HomeRevisionScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Phone entrance — springs up from below
  const phoneSpring = spring({ frame, fps, config: AD_SPRINGS.heavy, delay: PHONE_ENTER });
  const phoneY = interpolate(phoneSpring, [0, 1], [AD.height * 0.6, AD.height * 0.08]);
  const phoneOpacity = interpolate(phoneSpring, [0, 0.2], [0, 1], { extrapolateRight: "clamp" });

  // Text 1 fade out when card lifts
  const text1Fade = frame > CARD_LIFT
    ? interpolate(frame, [CARD_LIFT, CARD_LIFT + 10], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 1;

  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      {/* Ambient background */}
      <GlowOrb color={APP_COLORS.purple} size={400} cx={AD.width * 0.3} cy={AD.height * 0.35} drift={20} speed={0.8} opacity={0.2} />
      <GlowOrb color={APP_COLORS.blue} size={350} cx={AD.width * 0.75} cy={AD.height * 0.5} drift={15} speed={0.6} opacity={0.12} />
      <ParticleField count={60} opacity={0.4} />

      {/* Phone mockup */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - 170,
          top: phoneY,
          opacity: phoneOpacity,
        }}
      >
        <PhoneMockupStatic>
          <Img
            src={staticFile("assets/screenshots/home.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </PhoneMockupStatic>
      </div>

      {/* Text 1: "Everything. Right here." */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.08,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: text1Fade,
        }}
      >
        <CharacterAssembly
          text="Everything. Right here."
          fontSize={48}
          delay={TEXT1_ENTER}
        />
      </div>

      {/* Revision card pull-out */}
      {frame >= CARD_LIFT && (
        <div
          style={{
            position: "absolute",
            left: AD.width / 2 - 160,
            top: AD.height * 0.35,
          }}
        >
          <RevisionCardAnimated
            liftFrame={CARD_LIFT}
            checkFrame={CARD_CHECK}
          />
          <CheckboxRipple
            triggerFrame={CARD_CHECK}
            cx={300}
            cy={20}
          />
        </div>
      )}

      {/* Text 2: "Recall tells you what to revise. And when." */}
      {frame >= TEXT2_ENTER && (
        <div
          style={{
            position: "absolute",
            bottom: AD.height * 0.06,
            left: 40,
            right: 40,
            textAlign: "center",
          }}
        >
          <FadeUpBlur delay={TEXT2_ENTER}>
            <span
              style={{
                fontSize: 32,
                fontWeight: 600,
                color: APP_COLORS.primaryText,
                fontFamily: "Outfit, system-ui, sans-serif",
                letterSpacing: -0.5,
                lineHeight: 1.3,
              }}
            >
              Recall tells you what to revise.{"\n"}And when.
            </span>
          </FadeUpBlur>
        </div>
      )}
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/HomeRevisionScene.tsx
git commit -m "feat(ad): scene 3 — home screen with revision card pull-out"
```

---

## Task 9: Scenes 4-5 — Chapters + StudyModes

**Files:**
- Create: `recall-marketing/src/scenes/ChaptersScene.tsx`
- Create: `recall-marketing/src/scenes/StudyModesScene.tsx`

- [ ] **Step 1: Create Scene 4 — Chapters**

```tsx
// src/scenes/ChaptersScene.tsx
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { PhoneMockupStatic } from "../components/PhoneMockupStatic";
import { ScaleSlam } from "../components/ScaleSlam";
import { APP_COLORS, AD } from "../utils/constants";

export const ChaptersScene: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      <GlowOrb color={APP_COLORS.green} size={300} cx={AD.width * 0.5} cy={AD.height * 0.4} drift={15} speed={0.5} opacity={0.1} />
      <ParticleField count={50} opacity={0.3} />

      {/* Phone with chapters screenshot */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - 170,
          top: AD.height * 0.08,
        }}
      >
        <PhoneMockupStatic>
          <Img
            src={staticFile("assets/screenshots/chapters.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </PhoneMockupStatic>
      </div>

      {/* "Track." text */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.08,
          left: 0,
          right: 0,
        }}
      >
        <ScaleSlam text="Track." fontSize={96} color={APP_COLORS.green} delay={10} />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Create Scene 5 — Study Modes**

Quick-cuts between learn MCQ and match recordings inside the phone.

```tsx
// src/scenes/StudyModesScene.tsx
import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { PhoneMockupStatic } from "../components/PhoneMockupStatic";
import { ScaleSlam } from "../components/ScaleSlam";
import { APP_COLORS, AD } from "../utils/constants";

// Scene is 105 frames (3.5s)
// Learn: frames 0-50 (first 1.67s)
// Match: frames 50-105 (last 1.83s)
const LEARN_END = 50;

export const StudyModesScene: React.FC = () => {
  const frame = useCurrentFrame();
  const showingLearn = frame < LEARN_END;
  const modeLabel = showingLearn ? "Learn." : "Match.";

  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      <GlowOrb color={APP_COLORS.purple} size={300} cx={AD.width * 0.4} cy={AD.height * 0.4} drift={15} speed={0.5} opacity={0.1} />
      <ParticleField count={50} opacity={0.3} />

      {/* Phone with video content */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - 170,
          top: AD.height * 0.08,
        }}
      >
        <PhoneMockupStatic>
          {/* Learn recording — trim to the best part (wrong answer moment ~5-8s) */}
          <Sequence from={0} durationInFrames={LEARN_END}>
            <OffthreadVideo
              src={staticFile("assets/screenshots/learn.webm")}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              trimBefore={150}
              trimAfter={225}
            />
          </Sequence>

          {/* Match recording — trim to early game with full grid */}
          <Sequence from={LEARN_END} durationInFrames={105 - LEARN_END}>
            <OffthreadVideo
              src={staticFile("assets/screenshots/match.webm")}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              trimBefore={0}
              trimAfter={55}
            />
          </Sequence>
        </PhoneMockupStatic>
      </div>

      {/* "Study." text */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.12,
          left: 0,
          right: 0,
        }}
      >
        <ScaleSlam text="Study." fontSize={96} color={APP_COLORS.primaryText} delay={5} />
      </div>

      {/* Mode label */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.05,
          left: 0,
          right: 0,
          textAlign: "center",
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
    </AbsoluteFill>
  );
};
```

- [ ] **Step 3: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/ChaptersScene.tsx src/scenes/StudyModesScene.tsx
git commit -m "feat(ad): scenes 4-5 — chapters and study modes"
```

---

## Task 10: Scenes 6-7 — AIInsights + Subjects

**Files:**
- Create: `recall-marketing/src/scenes/AIInsightsScene.tsx`
- Create: `recall-marketing/src/scenes/SubjectsScene.tsx`

- [ ] **Step 1: Create Scene 6 — AI Insights with readiness ring pull-out**

```tsx
// src/scenes/AIInsightsScene.tsx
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
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { PhoneMockupStatic } from "../components/PhoneMockupStatic";
import { ReadinessRingAnimated } from "../components/ReadinessRingAnimated";
import { GradientText } from "../components/GradientText";
import { FadeUpBlur } from "../components/FadeUpBlur";
import { AD_SPRINGS, APP_COLORS, AD } from "../utils/constants";

const RING_LIFT = 25;
const TEXT_ENTER = 35;

export const AIInsightsScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Ring lifts out of phone
  const liftProgress = spring({ frame, fps, config: AD_SPRINGS.heavy, delay: RING_LIFT });
  const ringScale = interpolate(liftProgress, [0, 1], [0.4, 1]);
  const ringY = interpolate(liftProgress, [0, 1], [AD.height * 0.3, AD.height * 0.15]);
  const ringX = interpolate(liftProgress, [0, 1], [AD.width * 0.35, AD.width / 2 - 80]);
  const ringShadow = interpolate(liftProgress, [0, 1], [0, 20]);

  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      <GlowOrb color={APP_COLORS.purple} size={400} cx={AD.width * 0.5} cy={AD.height * 0.3} drift={20} speed={0.7} opacity={0.2} />
      <ParticleField count={50} opacity={0.3} />

      {/* Phone with AI insights screenshot */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - 170,
          top: AD.height * 0.08,
        }}
      >
        <PhoneMockupStatic>
          <Img
            src={staticFile("assets/screenshots/ai-insights.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </PhoneMockupStatic>
      </div>

      {/* Readiness ring — lifts out of phone */}
      {frame >= RING_LIFT && (
        <div
          style={{
            position: "absolute",
            left: ringX,
            top: ringY,
            transform: `scale(${ringScale})`,
            filter: `drop-shadow(0 ${ringShadow}px ${ringShadow * 2}px rgba(0,0,0,0.5))`,
          }}
        >
          <ReadinessRingAnimated delay={RING_LIFT} size={160} targetValue={72} />
        </div>
      )}

      {/* Text: "AI that knows you." */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.08,
          left: 0,
          right: 0,
          textAlign: "center",
        }}
      >
        <FadeUpBlur delay={TEXT_ENTER}>
          <span
            style={{
              fontSize: 48,
              fontWeight: 800,
              color: APP_COLORS.primaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -2,
            }}
          >
            <GradientText text="AI" fontSize={48} /> that knows you.
          </span>
        </FadeUpBlur>
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Create Scene 7 — Subjects Progress**

```tsx
// src/scenes/SubjectsScene.tsx
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { PhoneMockupStatic } from "../components/PhoneMockupStatic";
import { ProgressFillText } from "../components/ProgressFillText";
import { APP_COLORS, AD } from "../utils/constants";

export const SubjectsScene: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      <GlowOrb color={APP_COLORS.blue} size={300} cx={AD.width * 0.5} cy={AD.height * 0.4} drift={15} speed={0.5} opacity={0.1} />
      <ParticleField count={50} opacity={0.3} />

      {/* Phone with subjects screenshot */}
      <div
        style={{
          position: "absolute",
          left: AD.width / 2 - 170,
          top: AD.height * 0.08,
        }}
      >
        <PhoneMockupStatic>
          <Img
            src={staticFile("assets/screenshots/subjects.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </PhoneMockupStatic>
      </div>

      {/* "Grow." text with progress fill */}
      <div
        style={{
          position: "absolute",
          bottom: AD.height * 0.08,
          left: 0,
          right: 0,
        }}
      >
        <ProgressFillText text="Grow." fontSize={96} color={APP_COLORS.blue} delay={10} />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 3: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/AIInsightsScene.tsx src/scenes/SubjectsScene.tsx
git commit -m "feat(ad): scenes 6-7 — AI insights with ring pull-out and subjects progress"
```

---

## Task 11: Scene 8 — CTA

**Files:**
- Create: `recall-marketing/src/scenes/CTAScene.tsx`

- [ ] **Step 1: Create Scene 8 — CTA with logo, tagline, download button**

```tsx
// src/scenes/CTAScene.tsx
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
import { GlowOrb } from "../components/GlowOrb";
import { ParticleField } from "../components/ParticleField";
import { FadeIn } from "../components/FadeIn";
import { AD_SPRINGS, APP_COLORS, AD } from "../utils/constants";

export const CTAScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = AD.scene8End - AD.scene8Start; // 105 frames

  // Logo entrance
  const logoSpring = spring({ frame, fps, config: AD_SPRINGS.heavy, delay: 5 });
  const logoScale = interpolate(logoSpring, [0, 0.6, 1], [0.5, 1.1, 1]);
  const logoOpacity = interpolate(logoSpring, [0, 0.2], [0, 1], { extrapolateRight: "clamp" });

  // Tagline
  const taglineSpring = spring({ frame, fps, config: AD_SPRINGS.smooth, delay: 20 });
  const taglineOpacity = taglineSpring;
  const taglineY = interpolate(taglineSpring, [0, 1], [20, 0]);

  // Button
  const btnSpring = spring({ frame, fps, config: { damping: 12, stiffness: 200 }, delay: 35 });
  const btnScale = interpolate(btnSpring, [0, 0.5, 1], [0.9, 1.05, 1]);
  const btnOpacity = interpolate(btnSpring, [0, 0.2], [0, 1], { extrapolateRight: "clamp" });

  // Platform text
  const platformSpring = spring({ frame, fps, config: AD_SPRINGS.smooth, delay: 45 });

  // Fade to black at end
  const fadeOut = interpolate(frame, [totalFrames - 15, totalFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: APP_COLORS.bg }}>
      <GlowOrb color={APP_COLORS.purple} size={400} cx={AD.width * 0.5} cy={AD.height * 0.35} drift={15} speed={0.6} opacity={0.2} />
      <ParticleField count={60} opacity={0.4} />

      {/* Center content */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}
      >
        {/* Logo + wordmark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            opacity: logoOpacity,
            transform: `scale(${logoScale})`,
          }}
        >
          <Img src={staticFile("assets/recall-icon.png")} style={{ width: 60, height: 60 }} />
          <span
            style={{
              fontSize: 48,
              fontWeight: 800,
              color: APP_COLORS.primaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -1.5,
            }}
          >
            Recall
          </span>
        </div>

        {/* Tagline */}
        <div
          style={{
            opacity: taglineOpacity,
            transform: `translateY(${taglineY}px)`,
          }}
        >
          <span
            style={{
              fontSize: 28,
              fontWeight: 500,
              color: APP_COLORS.secondaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
              letterSpacing: -0.5,
            }}
          >
            Study smarter, not harder.
          </span>
        </div>

        {/* Download button */}
        <div
          style={{
            marginTop: 20,
            opacity: btnOpacity,
            transform: `scale(${btnScale})`,
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              color: APP_COLORS.bg,
              padding: "16px 48px",
              borderRadius: 14,
              fontSize: 22,
              fontWeight: 700,
              fontFamily: "Outfit, system-ui, sans-serif",
            }}
          >
            Download Free
          </div>
        </div>

        {/* Platform */}
        <div style={{ opacity: platformSpring }}>
          <span
            style={{
              fontSize: 16,
              color: APP_COLORS.secondaryText,
              fontFamily: "Outfit, system-ui, sans-serif",
            }}
          >
            Available on Google Play
          </span>
        </div>
      </div>

      {/* Fade to black */}
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: fadeOut }} />
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Verify and commit**

```bash
cd recall-marketing && npx tsc --noEmit
git add src/scenes/CTAScene.tsx
git commit -m "feat(ad): scene 8 — CTA with logo, tagline, download button"
```

---

## Task 12: Master Composition + Root Registration

**Files:**
- Create: `recall-marketing/src/scenes/TikTokAd.tsx`
- Modify: `recall-marketing/src/Root.tsx`

- [ ] **Step 1: Create master TikTokAd composition**

Uses `Sequence` to position each scene at its correct frame offset.

```tsx
// src/scenes/TikTokAd.tsx
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { PixelOverwhelm } from "./PixelOverwhelm";
import { RecallFixesThis } from "./RecallFixesThis";
import { HomeRevisionScene } from "./HomeRevisionScene";
import { ChaptersScene } from "./ChaptersScene";
import { StudyModesScene } from "./StudyModesScene";
import { AIInsightsScene } from "./AIInsightsScene";
import { SubjectsScene } from "./SubjectsScene";
import { CTAScene } from "./CTAScene";
import { AD } from "../utils/constants";

export const TikTokAd: React.FC = () => {
  return (
    <AbsoluteFill>
      {/* Scene 1: Notification flood (0–3.5s) */}
      <Sequence from={0} durationInFrames={AD.scene1End}>
        <PixelOverwhelm />
      </Sequence>

      {/* Scene 2: "Recall fixes this." (3.5–4.5s) */}
      <Sequence from={AD.scene2Start} durationInFrames={AD.scene2End - AD.scene2Start}>
        <RecallFixesThis />
      </Sequence>

      {/* Scene 3: Home + revision card (4.5–9s) */}
      <Sequence from={AD.scene3Start} durationInFrames={AD.scene3End - AD.scene3Start}>
        <HomeRevisionScene />
      </Sequence>

      {/* Scene 4: Chapters (9–11.5s) */}
      <Sequence from={AD.scene4Start} durationInFrames={AD.scene4End - AD.scene4Start}>
        <ChaptersScene />
      </Sequence>

      {/* Scene 5: Study modes (11.5–15s) */}
      <Sequence from={AD.scene5Start} durationInFrames={AD.scene5End - AD.scene5Start}>
        <StudyModesScene />
      </Sequence>

      {/* Scene 6: AI Insights (15–18.5s) */}
      <Sequence from={AD.scene6Start} durationInFrames={AD.scene6End - AD.scene6Start}>
        <AIInsightsScene />
      </Sequence>

      {/* Scene 7: Subjects progress (18.5–21.5s) */}
      <Sequence from={AD.scene7Start} durationInFrames={AD.scene7End - AD.scene7Start}>
        <SubjectsScene />
      </Sequence>

      {/* Scene 8: CTA (21.5–25s) */}
      <Sequence from={AD.scene8Start} durationInFrames={AD.scene8End - AD.scene8Start}>
        <CTAScene />
      </Sequence>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Register in Root.tsx**

Add the TikTokAd composition and individual scene compositions for preview.

Add to Root.tsx imports:
```tsx
import { TikTokAd } from "./scenes/TikTokAd";
import { PixelOverwhelm } from "./scenes/PixelOverwhelm";
import { RecallFixesThis } from "./scenes/RecallFixesThis";
import { HomeRevisionScene } from "./scenes/HomeRevisionScene";
import { ChaptersScene } from "./scenes/ChaptersScene";
import { StudyModesScene } from "./scenes/StudyModesScene";
import { AIInsightsScene } from "./scenes/AIInsightsScene";
import { SubjectsScene } from "./scenes/SubjectsScene";
import { CTAScene } from "./scenes/CTAScene";
import { AD } from "./utils/constants";
```

Add compositions inside `<>`:
```tsx
{/* ═══ TikTok Ad (full 25s) ═══ */}
<Composition
  id="TikTokAd"
  component={TikTokAd}
  durationInFrames={AD.totalFrames}
  fps={AD.fps}
  width={AD.width}
  height={AD.height}
/>

{/* ═══ Individual scenes for preview ═══ */}
<Composition id="Ad-PixelOverwhelm" component={PixelOverwhelm} durationInFrames={AD.scene1End} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-RecallFixesThis" component={RecallFixesThis} durationInFrames={AD.scene2End - AD.scene2Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-HomeRevision" component={HomeRevisionScene} durationInFrames={AD.scene3End - AD.scene3Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-Chapters" component={ChaptersScene} durationInFrames={AD.scene4End - AD.scene4Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-StudyModes" component={StudyModesScene} durationInFrames={AD.scene5End - AD.scene5Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-AIInsights" component={AIInsightsScene} durationInFrames={AD.scene6End - AD.scene6Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-Subjects" component={SubjectsScene} durationInFrames={AD.scene7End - AD.scene7Start} fps={AD.fps} width={AD.width} height={AD.height} />
<Composition id="Ad-CTA" component={CTAScene} durationInFrames={AD.scene8End - AD.scene8Start} fps={AD.fps} width={AD.width} height={AD.height} />
```

- [ ] **Step 3: Verify TypeScript and test render**

```bash
cd recall-marketing && npx tsc --noEmit
npx remotion render TikTokAd --frames=0-10 --image-format=jpeg /tmp/ad-test.mp4
```

- [ ] **Step 4: Commit**

```bash
git add src/scenes/TikTokAd.tsx src/Root.tsx
git commit -m "feat(ad): master composition + all scenes registered for preview"
```

---

## Task 13: PixelNotification Adjustment for 1080x1920

**Files:**
- Modify: `recall-marketing/src/components/PixelNotification.tsx`

- [ ] **Step 1: Adjust PixelNotification dimensions for 1080x1920 canvas**

The current component was built for a 1080x2400 canvas with 3x dp scaling. The ad canvas is 1080x1920. We need to adjust the sizing — use approximately 2.4x dp factor instead of 3x, or simply reduce all pixel values by ~20%.

Review the notification on the actual lockscreen screenshot and tune dimensions to match.

- [ ] **Step 2: Test render Ad-PixelOverwhelm individually and verify notifications look correct on the lockscreen**

```bash
npx remotion render Ad-PixelOverwhelm --frames=0-104 --image-format=jpeg /tmp/scene1-test.mp4
open /tmp/scene1-test.mp4
```

- [ ] **Step 3: Commit**

```bash
git add src/components/PixelNotification.tsx
git commit -m "fix(ad): adjust notification dimensions for 1080x1920 canvas"
```

---

## Task 14: Full Assembly Test + Polish

- [ ] **Step 1: Render each scene individually and verify in Remotion Studio**

```bash
npx remotion studio
```

Check each `Ad-*` composition in the sidebar. Scrub through and verify:
- Scene 1: Notifications on lockscreen look correct, timing feels right
- Scene 2: Text appears instantly, icon centered
- Scene 3: Phone rises smoothly, text appears, revision card lifts and animates
- Scene 4: Chapters screenshot loads, "Track." slams in green
- Scene 5: Learn/match videos play inside phone, "Study." text visible
- Scene 6: AI insights screenshot, readiness ring lifts out, "AI that knows you." with gradient
- Scene 7: Subjects screenshot, "Grow." fills with blue
- Scene 8: Logo, tagline, button spring in, fade to black

- [ ] **Step 2: Render full TikTokAd and watch end-to-end**

```bash
npx remotion render TikTokAd --image-format=jpeg --quality=90 /tmp/recall-tiktok-ad.mp4
open /tmp/recall-tiktok-ad.mp4
```

- [ ] **Step 3: Note timing adjustments needed**

After watching, adjust frame numbers in `AD` constants for any scenes that feel too fast or too slow.

- [ ] **Step 4: Polish pass — spring tuning, position adjustments**

Fine-tune:
- Phone position (center on screen)
- Text positions (not overlapping phone)
- Spring damping values (too bouncy? too stiff?)
- Transition smoothness between scenes

- [ ] **Step 5: Final render**

```bash
npx remotion render TikTokAd --image-format=jpeg --quality=95 /tmp/recall-tiktok-ad-final.mp4
```

- [ ] **Step 6: Commit all polish changes**

```bash
git add -A
git commit -m "feat(ad): complete TikTok ad — 25s, 8 scenes, polished"
```

---

## Execution Order

| Task | Description | Depends on | Est. time |
|------|-------------|-----------|-----------|
| 1 | Constants & spring presets | None | 2 min |
| 2 | Text animation components (5) | Task 1 | 10 min |
| 3 | Phone mockup + checkbox ripple | Task 1 | 5 min |
| 4 | Revision card animated | Tasks 1, 3 | 8 min |
| 5 | Readiness ring animated | Task 1 | 5 min |
| 6 | Scene 1 — PixelOverwhelm | Tasks 1, existing PixelNotification | 10 min |
| 7 | Scene 2 — RecallFixesThis | Task 1 | 3 min |
| 8 | Scene 3 — HomeRevisionScene | Tasks 2, 3, 4 | 12 min |
| 9 | Scenes 4-5 — Chapters + StudyModes | Tasks 2, 3 | 8 min |
| 10 | Scenes 6-7 — AIInsights + Subjects | Tasks 2, 3, 5 | 8 min |
| 11 | Scene 8 — CTA | Tasks 1, 2 | 5 min |
| 12 | Master composition + Root | All scenes | 5 min |
| 13 | PixelNotification adjustment | Task 6 | 5 min |
| 14 | Full assembly test + polish | All | 15 min |

**Total estimated: ~100 minutes of focused work.**

Tasks 1-5 (components) can be built independently. Tasks 6-11 (scenes) each depend on the components they use. Task 12 wires everything together. Tasks 13-14 are refinement.
