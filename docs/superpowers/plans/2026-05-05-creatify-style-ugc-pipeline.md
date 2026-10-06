# Creatify-Style UGC Pipeline Plan for Recall

**Date:** 2026-05-05  
**Product:** Recall  
**Goal:** Build a repeatable UGC ad engine that can create realistic, high-quality app ads with multiple avatar/script/edit variants, app overlays, subtitles, quality checks, and metrics feedback.

This does not copy Creatify's proprietary internals. It copies the observable product workflow:

`product info -> creative variants -> avatar/performance generation -> preview videos -> selected final renders -> QC -> publishing -> metrics -> improved variants`

---

## 0. North Star

The target output should feel like:

- A real student recorded a short TikTok.
- The creator's emotion changes naturally across the video.
- The Recall app appears as proof, not as a dead screen recording.
- Subtitles feel native and timed.
- The edit has jump cuts, zooms, pacing, and handheld imperfection.
- The team can generate many options and pick winners before spending on final renders.

The pipeline should avoid:

- Flat TTS over screen recording.
- One repeated AI voice.
- Corporate avatar delivery.
- App footage that appears too late.
- Generated UI screenshots.
- Videos with no measurable creative ID.

---

## 1. System Overview

### Final Pipeline

1. Product profile
2. Asset library
3. Angle bank
4. Script generation
5. Scene planning
6. Avatar/performance generation
7. App demo selection
8. Remotion preview render
9. Human selection
10. Final render
11. Automated QC
12. Platform-specific export
13. Publishing
14. Metrics import
15. Winner graduation

### Why this shape works

The expensive part is realistic avatar generation. So we should generate cheap previews first, then spend money only on promising variants.

---

## 2. Data Model

### 2.1 Product Profile

Create `recall-marketing/creative/product-profile.json`.

Fields:

- product name
- one-line promise
- audience
- tone
- proof points
- banned claims
- CTA lines
- App Store / Play Store links
- screenshots
- demo clips
- brand colors

Example:

```json
{
  "productName": "Recall",
  "audience": "GCSE and A-level students",
  "promise": "Know exactly what to revise today.",
  "tone": ["student", "honest", "casual", "slightly stressed", "relieved"],
  "avoid": ["guaranteed grades", "medical claims", "over-polished influencer language"],
  "cta": ["Try Recall", "Search Recall on the App Store", "Download Recall today"]
}
```

### 2.2 Asset Library

Create `recall-marketing/creative/assets.json`.

Every app clip/image gets metadata:

- file path
- asset type: screenshot, screen recording, logo, icon, sound
- feature shown
- pain angles supported
- visual quality
- duration
- safe crop area
- first meaningful frame
- whether it can be green-screened into a phone mockup

Example:

```json
{
  "id": "today-plan-calendar",
  "type": "screenRecording",
  "file": "../../Documents/int_calendar-strip-tap-days_5s.mov",
  "feature": "daily revision plan",
  "angles": ["exam-panic", "no-plan"],
  "durationMs": 5000,
  "firstMeaningfulFrameMs": 400,
  "quality": "good"
}
```

### 2.3 Angle Bank

Create `recall-marketing/creative/angles.json`.

Each angle is a marketable student pain:

- `exam-panic`
- `flashcard-overload`
- `past-paper-weakness`
- `messy-timetable`
- `notes-graveyard`
- `blanking-in-exams`

Each angle maps to:

- hook pain
- emotional arc
- target feature
- demo clips
- objection
- CTA

### 2.4 Variant Manifest

Create generated `recall-marketing/creative/variants.json`.

Each variant is one potential ad:

- angle ID
- script ID
- avatar ID
- voice ID
- edit template
- app demo A
- app demo B
- caption style
- status
- creative ID

Statuses:

- `draft`
- `preview`
- `needs-review`
- `approved-preview`
- `final-rendered`
- `posted`
- `winner`
- `retired`

---

## 3. Creative Generation

### 3.1 Generate Scripts

For each angle, generate:

- 5 hook variants
- 3 body reactions
- 3 final verdicts
- 2 CTAs

Script length targets:

- Hook: 3-4 seconds
- Reaction: 4-5 seconds
- Verdict: 4-5 seconds
- Total: 13-15 seconds

### 3.2 Script Quality Rules

Every script must:

- sound like one student talking
- mention one pain only
- show Recall as the fix
- avoid feature dumping
- avoid impossible claims
- include a natural emotional change

Bad:

> This app revolutionizes study productivity with AI-powered spaced repetition.

Good:

> I thought this was just another revision app, but it literally told me what to study today.

### 3.3 Generate Scene Plan

Each video should compile to 3 scenes:

1. Skeptical hook
2. Surprised usage
3. Confident verdict

Scene plan fields:

- time range
- camera framing
- avatar expression
- voice direction
- app overlay requirements
- cut type
- zoom/crop behavior

---

## 4. Avatar / Creator Quality

### 4.1 Quality Ladder

Use a ladder because no single option is perfect.

| Level | Method | Cost | Quality | Use |
|-------|--------|------|---------|-----|
| L0 | Real voice + app footage only | free | medium | fast script tests |
| L1 | Stock/AI b-roll + voice | cheap | medium | hook tests |
| L2 | AI avatar provider | paid | good | scalable UGC |
| L3 | Custom avatar / trained creator | paid | very good | winner scaling |
| L4 | Real micro-creator | paid | best | top winners |

### 4.2 Best Avatar Input

The avatar should be driven by **audio with emotion**, not plain text.

Preferred order:

1. Real human recorded audio
2. ElevenLabs expressive generated voice
3. Avatar-provider voice
4. Flat TTS only for previews

### 4.3 Driving Video Option

For the most realistic AI performance:

1. Record a 15-second selfie performance.
2. Use it as a driving video if the chosen tool supports it.
3. Transfer expression/head movement to the avatar or use it as direct creator footage.

This solves:

- emotion mismatch
- dead eyes
- unnatural pauses
- stiff head movement

### 4.4 Avatar Shot Rules

For Recall:

- Use one creator per video.
- Keep outfit/location consistent across cuts.
- Use bedroom/desk/apartment, not studio.
- Use phone-camera framing.
- Avoid perfect lighting.
- Avoid aggressive influencer energy.
- Keep the app visible in at least one creator shot when possible.

---

## 5. Provider Strategy

### 5.1 Paid Provider Role

Use Creatify, Arcads, HeyGen, or similar only for:

- talking-head creator segments
- avatar lip sync
- emotion/expression generation
- optional green-screen avatar export

Do **not** use them as the final editor if it reduces control over app footage and testing metadata.

### 5.2 Local/Open Source Role

Use open-source tools only after the commercial workflow is understood.

Possible local stack:

- MuseTalk for lip sync
- LivePortrait for expression/head movement
- Wav2Lip as fallback
- Remotion for final assembly

Risk:

- GPU setup
- uncanny quality
- inconsistent faces
- slower iteration

### 5.3 Recommended First Provider Test

Test 2 paid tools side-by-side with the same script:

- Creatify or Arcads for UGC ad feel
- HeyGen for API/workflow control

Run the same 3 scripts through both and compare:

- face realism
- emotion change
- voice naturalness
- export options
- green-screen support
- API friction
- cost per usable video

---

## 6. Editing Templates

### 6.1 Template Types

Build Remotion templates:

1. `CreatorFullFrame`
   - full-screen avatar or real creator clip
   - captions over video

2. `CreatorWithPhoneOverlay`
   - creator full-screen
   - floating phone mockup with Recall screen

3. `GreenScreenCreatorOverApp`
   - app screen recording as background
   - cutout creator in corner

4. `AppDemoWithAvatarBubble`
   - app recording full-screen
   - circular avatar reaction bubble

5. `FaceTimeReaction`
   - creator close-up with slight handheld crop and app insert

### 6.2 Edit Timeline

For 15-second UGC:

- 0.0-1.5s: immediate human face + skeptical hook
- 1.5-4.5s: product/app appears
- 4.5-8.5s: app proof A
- 8.5-12.0s: app proof B or reaction close-up
- 12.0-15.0s: verdict + CTA

### 6.3 Jump Cuts

Use 2-4 jump cuts:

- remove dead space
- cut on breaths
- vary crop scale by 3-8%
- add tiny handheld motion
- do not overanimate

### 6.4 App Overlay

Phone overlay options:

- 3D phone mockup
- simple rounded-rect screen crop
- real hand holding phone from avatar provider
- green-screen app screen composited onto phone

Best first version:

- Use app screen recording in a clean phone mockup.
- Add subtle reflections and handheld movement.
- Avoid trying to perfectly replace a generated phone screen unless needed.

---

## 7. Subtitles

### 7.1 Generation

Use Whisper or provider timestamps to get word-level timing.

Store captions as JSON:

- word
- start
- end
- confidence
- scene ID

### 7.2 Styles

Create 3 caption styles:

1. Native TikTok plain
2. Rounded UGC textbox
3. Word-highlight kinetic captions

### 7.3 Caption Rules

- Max 2 lines.
- 5-7 words per caption group.
- Keep inside safe zones.
- Avoid covering face, phone, or CTA.
- Highlight only important words.
- No captions on final freeze if cluttered.

### 7.4 QC

Automated:

- no caption group longer than target width
- no group duration below 300ms
- captions are within safe area

Human:

- does it feel native?
- does it block emotion?
- does it make the ad look too corporate?

---

## 8. Green Screen / Overlay Strategy

### 8.1 When To Use Green Screen

Use green-screen avatar when:

- the creator should react while app footage is visible
- the avatar provider exports transparent/green background
- the app demo is the real proof

Avoid green screen when:

- the cutout edges look bad
- it makes the ad feel like a webinar
- face becomes too small

### 8.2 Implementation

Inputs:

- creator clip with green background
- app screen recording
- alpha matte or chroma key settings

Steps:

1. Remove green background.
2. Scale creator to 25-35% screen height.
3. Position lower-left or lower-right.
4. Add soft shadow.
5. Keep app UI readable.
6. Cut back to full-face creator for emotional moments.

### 8.3 Preferred Mix

15-second video:

- 60% creator full-screen
- 30% app proof
- 10% creator-over-app / phone overlay

---

## 9. Preview-First Workflow

### 9.1 Preview Mode

Generate cheap previews with:

- low-res avatar
- stock avatar
- placeholder TTS
- watermarked provider exports if needed
- lower Remotion render quality

Goal:

- judge hook, pacing, app proof, and script
- not final quality

### 9.2 Preview Grid

Build local review page:

- thumbnail
- creative ID
- angle
- hook
- avatar
- edit template
- duration
- status buttons
- notes

Actions:

- approve
- reject
- regenerate script
- change avatar
- change app demo
- final render

### 9.3 Variant Count

Per angle:

- 5 scripts
- 2 avatars
- 2 edit templates

That is 20 previews. Pick 2-3 finals.

---

## 10. Final Render Workflow

### 10.1 Final Inputs

Required:

- approved script
- approved avatar clip
- approved voice
- selected app demos
- caption JSON
- edit template
- CTA

### 10.2 Render Steps

1. Normalize all media.
2. Generate or import captions.
3. Render Remotion preview.
4. Run automated QC.
5. Human watch.
6. Render final 1080x1920.
7. Export platform versions.

### 10.3 Platform Versions

Generate:

- TikTok version
- Instagram Reels version
- YouTube Shorts version
- paid ads clean version

Differences:

- CTA phrasing
- caption safe zones
- ending duration
- watermark/no watermark
- music loudness

---

## 11. QC System

### 11.1 Automated QC Checks

Add `npm run ugc:qc -- --video <path>`.

Checks:

- file exists
- 1080x1920
- 24/30fps
- duration 14-18s or configured length
- has audio
- loudness is not clipping
- no black first frame
- no silent voice track
- captions file exists
- app proof appears before 6s
- end card or CTA exists
- creative ID is embedded in filename

### 11.2 Visual QC Checklist

Human checks:

- same creator throughout
- face looks believable
- lips match voice
- emotion changes naturally
- app appears early
- app UI is readable
- captions do not cover face/app
- video does not feel like a corporate ad
- hook is understandable without sound
- final verdict feels earned

### 11.3 Fail Actions

If lips are bad:

- regenerate avatar with better audio
- slow the script
- use provider-native voice

If emotion is bad:

- record human voice
- add driving video
- choose more expressive avatar

If app proof is weak:

- swap demo clip
- zoom app UI
- move app earlier

If edit feels fake:

- add jump cuts
- reduce perfect transitions
- use less polished lighting

---

## 12. Metrics Feedback

### 12.1 Creative ID

Format:

`recall_{angle}_{hook}_{avatar}_{template}_{date}_{variant}`

Example:

`recall_exam-panic_h03_a02_t01_20260505_v01`

### 12.2 Metrics Table

Create `creative-results.csv`:

- creative ID
- platform
- spend
- impressions
- 2s views
- 6s views
- 50% watch
- clicks
- installs
- first subject created
- first revision completed
- trial started
- notes

### 12.3 Decision Rules

- Low 2s hold: hook/face problem.
- Good hold, low click: weak promise or CTA.
- Good click, low install: store page mismatch.
- Good install, low activation: onboarding/product issue.
- Good activation: graduate creative.

---

## 13. Build Phases

### Phase 1: Structured Inputs

Build:

- `product-profile.json`
- `angles.json`
- `assets.json`
- `variants.json`

Outcome:

- creative work is structured, not scattered through `videos.json`.

### Phase 2: Variant Compiler

Build:

- `generate-variants.mjs`
- outputs existing `videos.json`
- supports hook/persona/template combinations

Outcome:

- many variants from a few angles.

### Phase 3: Preview Renderer

Build:

- low-cost preview mode
- thumbnails
- local review HTML

Outcome:

- select winners before final render.

### Phase 4: Provider Adapter

Build:

- `providers/manual.mjs`
- `providers/creatify.mjs` or chosen provider
- `providers/heygen.mjs` if needed
- common interface:
  - create avatar clip
  - poll job
  - download result

Outcome:

- provider can be swapped later.

### Phase 5: Editing Templates

Build:

- creator full-frame
- avatar bubble over app
- green-screen creator over app
- phone overlay

Outcome:

- multiple edit styles per script.

### Phase 6: QC

Build:

- ffprobe checks
- caption checks
- screenshot thumbnail extraction
- QC report JSON

Outcome:

- fewer bad videos get posted.

### Phase 7: Metrics

Build:

- CSV importer
- results dashboard
- winner graduation command

Outcome:

- pipeline learns.

---

## 14. Minimum Useful Version

The smallest version worth building:

1. Product profile JSON
2. Angle bank with 3 angles
3. Asset library with 8-12 app clips
4. Variant generator
5. Remotion preview mode
6. Manual upload of avatar clips from Creatify/Arcads/HeyGen
7. Automated QC with ffprobe
8. Creative ID naming

This gets 70% of the Creatify-style pipeline without needing full API automation.

---

## 15. First Test Campaign

Angles:

1. Exam panic
2. Notes graveyard
3. Flashcard overload

For each angle:

- 5 scripts
- 2 avatar styles
- 2 edit templates

Total previews:

- 60 previews

Final renders:

- 6-9 selected videos

Budget:

- free/manual if using real voice and existing footage
- about $30-$60/month if testing one paid avatar tool
- more if using high-realism avatar endpoints heavily

---

## 16. Critical Product Decision

The biggest choice is not the renderer. It is the creator source.

Recommended:

1. Start with manual avatar clip upload from a paid tool.
2. Keep Remotion as the final editor.
3. Build the structured pipeline around it.
4. Only automate provider APIs after we know which tool gives believable Recall videos.

This avoids building a complex system around the wrong avatar provider.

