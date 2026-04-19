# Recall TikTok Ad — Design Spec

**Date:** 2026-04-15
**Format:** 1080×1920 (9:16 vertical) | 30fps | ~22 seconds (660 frames)
**Tool:** Remotion 4 (existing `recall-marketing/` project)
**Target:** TikTok in-feed ads, Instagram Reels, YouTube Shorts

---

## Concept

A 22-second ad that opens on a stylized Pixel 7 home screen being overwhelmed by notifications at accelerating, inhuman speed. Hard cut to silence. Rapid-fire text calls out the viewer's reality. Recall enters as the hero. Four app features shown via phone mockups with real screenshots. Closes with CTA.

**Emotional arc:** Overwhelm → Recognition → Relief → Confidence → Action

---

## 5-Act Structure

### Act 1 — Pixel Overwhelm (0s–3.5s | Frames 0–105)

**Base layer:** Static PNG screenshot of a Pixel 7 home screen (dark wallpaper, clock widget, status bar). Provided by user. Used as a full-bleed background image via `staticFile()`.

**Animated layer:** `PixelNotification` components rendered on top of the screenshot. Material You styling — rounded corners (16px radius), semi-transparent dark background (`rgba(40,40,44,0.85)`), backdrop blur, app icon (28×28 rounded square), title line (12px semibold), body text (13px), timestamp.

**Notification content (in order of appearance):**

| # | App icon | Title | Body |
|---|----------|-------|------|
| 1 | 💬 blue | Messages | Jake: party tmrw, you coming?? 🎉 |
| 2 | 👩 green | Mum | How's revision going? 👀 |
| 3 | 📅 red | Calendar | Biology exam in 3 days |
| 4 | 🧪 amber | Calendar | Chemistry test tomorrow |
| 5 | 💬 blue | Group chat | 47 unread messages |
| 6 | 👨 green | Dad | How did the mock go? |
| 7 | 📅 red | Calendar | Results day: 47 days |
| 8 | 📅 red | Reminder | 3 chapters still incomplete |
| 9+ | Various | Various | More exam/social pressure notifications |

**Animation phases:**

- **Phase 1 (0–1.5s, frames 0–45):** Notifications drop from top at ~1 per 0.5s. Normal pace. Each triggers an Android notification beep sound. Clock widget and status bar visible. Feels like a real phone.
- **Phase 2 (1.5–2.5s, frames 45–75):** Pace doubles then triples. Notifications stack and push older ones down. Beeps accelerate. Clock widget gets pushed off-screen by the flood.
- **Phase 3 (2.5–3.5s, frames 75–105):** Inhuman speed — 8-10 notifications per second. Individual notifications become unreadable. Beeps compress into a continuous distorted tone. Slight screen shake (±2px sine wave).
- **Cut (frame 105):** Hard cut to `#000000`. Absolute silence. Hold for 0.5s (15 frames).

### Act 2 — The Callout (3.5s–5.5s | Frames 105–165)

Pure black background. Three lines of text stack vertically, center-screen. Each springs up (fadeUp variant, 30px travel distance) with ~12 frame stagger (~0.4s).

| Line | Text | Color opacity |
|------|------|---------------|
| 1 | Late nights. | 1.0 |
| 2 | Cramming. | 0.85 |
| 3 | Still blanking on the test. | 0.7 |

**Typography:** 36px, weight 800 (ExtraBold), white, system font stack.
**Sound:** Silence continues from Act 1. The quiet is the point.
**Exit:** After third line lands, 0.3s hold (9 frames), then all three fade out together (200ms).

### Act 3 — Hero Reveal (5.5s–8.5s | Frames 165–255)

**5.5–6.5s (frames 165–195) — Logo drop:**
- Background transitions from black to `#0B0E14` (app bg color)
- Purple glow pulse blooms center-screen (reuse `GlowPulse` pattern from existing `HeroLanding`)
- Recall icon (`staticFile("assets/recall-icon.png")`, 120×120) drops from above with `SPRINGS.heavy`
- "Recall" wordmark (64px, weight 800, letterSpacing -2) springs up below icon
- Conic gradient aura rotates behind logo (reuse `AuraBorder` from existing `HeroLanding`)
- Soft bass whoosh sound on land

**6.5–7.5s (frames 195–225) — Tagline:**
- "Study smarter, not harder." fades up below wordmark
- 36px, weight 500, `COLORS.secondary`, letterSpacing -0.5
- `SPRINGS.smooth` spring config
- `ParticleField` (80 particles) and `GlowOrb` (purple + blue) fade in as ambient background

**7.5–8.5s (frames 225–255) — Phone enters:**
- Logo + tagline slide up and scale down (spring animation to top ~15% of screen)
- `PhoneMockup` component springs up from bottom of screen
- Contains Home Dashboard screenshot (user-provided PNG)
- Subtle bounce on land
- Ambient music begins — minimal, clean, confident tone

### Act 4 — Feature Showcase (8.5s–19.5s | Frames 255–585)

Phone mockup stays centered on screen throughout. Four features, ~2.75s each (82 frames). Between each feature:
- Current screenshot cross-dissolves to next (opacity crossfade over 15 frames)
- Subtle scale pulse on the phone (1.0 → 1.02 → 1.0, spring)
- Caption text below phone fades down (150ms), new caption springs up (fadeUp, 20px travel)

| # | Frames | Screenshot | Caption | Caption color |
|---|--------|-----------|---------|---------------|
| 1 | 255–337 | Home dashboard | Your day. Sorted. | `#10B981` (green) |
| 2 | 337–420 | Revision cards / spaced repetition | Remember everything. | `#F59E0B` (orange) |
| 3 | 420–502 | Subjects grid with progress rings | See your growth. | `#3B82F6` (blue) |
| 4 | 502–585 | Flashcard study mode | Powered by AI. | `#8B5CF6` (purple) |

**Caption typography:** 28px, weight 800 (ExtraBold), system font stack.
**Ambient:** GlowOrb + ParticleField continue throughout. Soft click sound on each transition.

### Act 5 — CTA (19.5s–22s | Frames 585–660)

**19.5–20s (frames 585–600) — Phone exit:**
- Phone scales down (1.0 → 0.8) and fades out (opacity 1 → 0)
- Logo + wordmark return center-screen with aura glow (spring animation)

**20–22s (frames 600–660) — Call to action:**
- "Download Free" button springs in below logo
  - White background, `#0B0E14` text, 14px radius, 20px font weight 700
  - Slight scale overshoot on entry (0.9 → 1.05 → 1.0)
- "Available on Google Play" text fades in below button (15px, `COLORS.secondary`)
- Music lifts slightly, subtle chime on button appear
- Fade to black over final 15 frames
- Music fades out

---

## Components to Build

### New Components

| Component | Purpose |
|-----------|---------|
| `PixelHomeScreen` | Static Pixel 7 home screen base (status bar, clock widget, wallpaper). Takes a screenshot PNG as prop. |
| `PixelNotification` | Single Material You notification banner. Props: icon emoji, icon color, app name, body text, timestamp, enter delay (frames). Animates in from top with spring. |
| `NotificationFlood` | Orchestrator that spawns `PixelNotification` instances with accelerating timing. Manages the three phases. |
| `CalloutText` | The three stacking lines of text on black. Self-contained scene. |
| `FeatureShowcase` | Phone mockup + cross-dissolving screenshots + caption text. Takes array of `{screenshot, caption, color}`. |

### Reused Components (from existing codebase)

| Component | Used in |
|-----------|---------|
| `GlowOrb` | Acts 3–5 ambient background |
| `ParticleField` | Acts 3–5 ambient background |
| `PhoneMockup` | Acts 3–5 phone frame |
| `FadeIn` | Various fade-up animations |
| `GlowPulse` (from HeroLanding) | Act 3 logo reveal |
| `AuraBorder` (from HeroLanding) | Act 3 logo aura |

### Reused Constants

| Constant | Used for |
|----------|----------|
| `COLORS` | All color tokens |
| `SPRINGS.heavy` | Logo drop |
| `SPRINGS.smooth` | Tagline, captions |
| `SPRINGS.snappy` | Notifications, text |
| `VIDEO_WIDTH`, `VIDEO_HEIGHT`, `VIDEO_FPS` | Composition registration |

---

## Composition Registration

```
id: "RecallTikTokAd"
durationInFrames: 660
fps: 30
width: 1080
height: 1920
```

Individual acts should also be registered as separate compositions for independent preview/iteration.

---

## Assets Required from User

1. **Pixel home screen screenshot** (PNG, 1080px wide) — dark wallpaper, clock widget visible, notification shade clear
2. **Home dashboard screenshot** (PNG) — populated with data (greeting, calendar strip, analytics ring, today's revisions)
3. **Revision cards screenshot** (PNG) — today's revisions with timeline squares and checkboxes
4. **Subjects grid screenshot** (PNG) — 4-5 subjects with progress rings and chapter counts
5. **Flashcard study mode screenshot** (PNG) — card mid-flip or Learn MCQ mode

All screenshots should be from the app in dark theme.

---

## Sound Design (post-render or embedded)

| Timing | Sound | Source |
|--------|-------|--------|
| Act 1: each notification | Android notification beep | Free SFX library |
| Act 1: peak | Compressed/distorted continuous tone | Synthesized |
| Act 1: cut | Silence | — |
| Act 3: logo land | Soft bass whoosh | Free SFX library |
| Act 4: each transition | Soft click | Free SFX library |
| Act 5: button appear | Subtle chime | Existing `chime.wav` or free SFX |
| Acts 3–5 | Ambient lo-fi/electronic pad | Licensed or royalty-free |

Sound can be added post-render in a video editor or embedded via Remotion's `<Audio>` component if sound files are available.

---

## File Structure (planned)

```
recall-marketing/src/
  scenes/
    TikTokAd.tsx              ← Top-level composition (orchestrates all acts)
    PixelOverwhelm.tsx         ← Act 1
    CalloutText.tsx            ← Act 2
    HeroReveal.tsx             ← Act 3 (adapts existing HeroLanding patterns)
    FeatureShowcase.tsx        ← Act 4
    CTAScene.tsx               ← Act 5
  components/
    PixelHomeScreen.tsx        ← Pixel base layer
    PixelNotification.tsx      ← Single notification banner
    NotificationFlood.tsx      ← Notification spawner/orchestrator
    FeatureCaption.tsx         ← Animated caption below phone
  utils/
    constants.ts               ← Extended with TIKTOK_AD timing constants
```

---

## Out of Scope

- Real screen recording — all elements are programmatic
- Music licensing — user handles separately
- App Store / Play Store metadata
- A/B variants of the ad
- Landscape or square format versions
