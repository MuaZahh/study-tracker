# Hybrid Autonomous UGC Engine — Design Spec

**Date:** 2026-05-05  
**Product:** Recall  
**Scope:** Design for a mostly autonomous, free-first UGC video generation engine for Recall marketing.  
**User-approved direction:** Hybrid autonomous pipeline: free/local tools for the core workflow, paid avatar providers only behind swappable adapters when realism is the bottleneck.

---

## 1. Purpose

Recall needs a UGC ad pipeline that feels like real student content, not flat TTS over app footage. The target output is a short-form video where a creator has a believable emotional shift, Recall appears as real app proof, captions feel native, and every creative can be measured and improved.

The system should produce many structured variants, preview them cheaply, promote only promising versions to higher-quality media, render final platform exports, and learn from performance metrics.

This design copies the observable shape of tools like Creatify, not their proprietary internals:

```text
product context -> campaign angle -> script variants -> creator/media generation
  -> preview render -> QC -> approval -> final render -> publishing -> metrics loop
```

---

## 2. Design Principles

1. **Free/local first**
   Use real voice, real selfie clips, real app recordings, Remotion, ffmpeg, and local transcription wherever quality is acceptable.

2. **Paid only at the bottleneck**
   Realistic AI avatars are the hardest free/local piece. Paid providers such as Creatify, HeyGen, Arcads, or similar should be optional provider adapters, not the foundation.

3. **Real app proof only**
   Recall UI should come from real screenshots or screen recordings. Generated app UI is out of scope.

4. **Provider-swappable**
   Scripts, voice, avatar, transcription, b-roll, and publishing should sit behind adapters so tools can change without rewriting the renderer.

5. **Preview before final**
   The system should generate cheap previews first. Final renders and paid avatar calls happen only after a variant passes quality and budget gates.

6. **Trace everything by creative ID**
   Scripts, audio, avatar clips, captions, renders, QC reports, posts, and metrics all share the same creative ID.

---

## 3. System Architecture

The new system lives beside the existing Nekta batch flow and gradually replaces it.

```text
creative inputs
  -> campaign planner
  -> variant generator
  -> asset matcher
  -> voice/caption generator
  -> avatar provider adapter
  -> Remotion preview/final renderer
  -> QC runner
  -> review/publish queue
  -> metrics importer
  -> learning loop
```

### Key Boundaries

- **Creative data lives in JSON**, not directly in `videos.json`.
- **Provider adapters produce media files and metadata**; Remotion does not know whether an avatar came from a real selfie, manual upload, Creatify, HeyGen, Together-hosted experiment, or local lip-sync.
- **Remotion remains the final editor** for deterministic templates, captions, overlays, green-screen handling, and platform-specific exports.
- **Automation is resumable** through per-creative job state.
- **Budget config controls all paid calls**.

---

## 4. Tool And Model Strategy

| Pipeline Part | Free / Local First | Paid Fallback | Decision |
|---|---|---|---|
| Scripts / hooks | local LLM or low-cost API model | stronger model for repair/strategy | cheap model for volume, stronger model for difficult review |
| Voice | real phone-recorded voice | OpenAI TTS / ElevenLabs / provider voice | real voice for authenticity, TTS for previews/scaling |
| Captions | faster-whisper / whisper.cpp / local Whisper | OpenAI Whisper API | local first if setup is stable, API fallback for reliability |
| Lip-sync | Wav2Lip / MuseTalk | avatar provider lip-sync | experimental first, not required for MVP |
| Emotion / face motion | LivePortrait with driving video | Creatify / HeyGen / Arcads | paid likely wins early for quality |
| Avatar clip | real selfie/manual clip | paid avatar provider | manual adapter first, API adapter later |
| B-roll | real clips / free stock | Together video | use for mood hooks only, not app proof |
| App proof | real Recall screen recordings | none | never generate fake app screens |
| Editing | Remotion | none | core renderer |
| Subtitles | Remotion caption renderer | none | style variants rendered locally |
| Green screen | ffmpeg chromakey / provider alpha | provider transparent export | optional; use only when edges are clean |
| QC | ffprobe, ffmpeg, screenshots, transcript checks | none | required before final/post |
| Publishing | existing Buffer scripts | platform APIs in a separate future spec | Buffer first |
| Metrics | CSV import | platform APIs in a separate future spec | CSV first |

### Avatar Quality Ladder

1. **Manual creator clip adapter**
   Use real selfie clips or exported avatar-provider clips. This gets quality quickly without API complexity.

2. **Local experiment adapter**
   Run Wav2Lip, MuseTalk, or LivePortrait against local source footage. This tests how far free tools can go.

3. **Paid API adapter**
   Add Creatify, HeyGen, Arcads, or whichever provider wins a side-by-side quality/cost test.

4. **Together/container adapter**
   Later, run open-source avatar/lip-sync stacks on a GPU container if paid provider cost becomes painful.

---

## 5. Data Model And Repo Layout

Add a structured creative layer:

```text
recall-marketing/
  creative/
    product-profile.json
    model-registry.json
    budget.json
    angles.json
    assets.json
    avatars.json
    campaigns/
      exam-panic.json
    variants/
      recall_exam-panic_20260505.json
    results/
      creative-results.csv

  scripts/
    ugc-engine/
      run-autonomous-campaign.mjs
      plan-campaign.mjs
      generate-variants.mjs
      generate-audio.mjs
      generate-avatars.mjs
      render-previews.mjs
      render-finals.mjs
      qc-video.mjs
      import-metrics.mjs

      lib/
        creative-id.mjs
        model-registry.mjs
        budget.mjs
        ffprobe.mjs
        schemas.mjs
        captions.mjs
        assets.mjs
        job-state.mjs

      providers/
        manual-avatar.mjs
        local-lipsync.mjs
        together-video.mjs
        openai-tts.mjs
        local-whisper.mjs
        creatify-avatar.mjs
        heygen-avatar.mjs

  src/
    templates/
      CreatorFullFrame.tsx
      CreatorPhoneOverlay.tsx
      AvatarBubbleOverApp.tsx
      GreenScreenOverApp.tsx
```

### Core Files

- **`product-profile.json`**
  Recall audience, promise, proof points, CTAs, brand rules, banned claims.

- **`angles.json`**
  Student pains such as exam panic, notes graveyard, flashcard overload, past paper weakness, and messy timetable.

- **`assets.json`**
  Real app screenshots and screen recordings tagged by feature, angle, duration, quality, and first meaningful frame.

- **`avatars.json`**
  Real/manual/provider creators, style, voice, consent/usage status, and quality notes.

- **`model-registry.json`**
  Task-to-provider mapping for script generation, TTS, transcription, b-roll, and avatar.

- **`budget.json`**
  Daily/monthly limits and per-provider caps.

- **`variants/*.json`**
  Generated variants with creative IDs and job state.

- **`results/creative-results.csv`**
  Imported metrics joined back to creative IDs.

The existing `scripts/nekta-batch/videos.json` remains during migration. The new engine may compile into it temporarily.

---

## 6. Autonomous Job Flow

Target command:

```bash
npm run ugc:auto -- --campaign exam-panic --variants 20 --mode preview-only --budget-usd 10
```

### Steps

1. **Load context**
   Read product profile, angles, app assets, avatar assets, model registry, budget rules, and previous metrics.

2. **Plan campaign**
   Select pain angle, audience, promise, proof features, CTA, target duration, and output count.

3. **Generate variants**
   Create combinations of hook, persona, scene plan, app demo pair, caption style, edit template, and avatar source.

4. **Estimate cost**
   Check budget before paid APIs. If the estimated cost is too high, downshift to free/manual/preview mode.

5. **Generate or attach voice**
   Prefer real recorded audio. Use generated voice for previews or scaling.

6. **Generate or attach creator clip**
   First support manual clips. Later support paid APIs and local lip-sync adapters.

7. **Transcribe and caption**
   Produce word-level or phrase-level timing, group captions, and generate style variants.

8. **Select app proof**
   Match Recall screen recordings by angle, feature, duration, and quality. Reject mismatched claims.

9. **Render previews**
   Create low-cost preview videos and thumbnails with Remotion.

10. **Run QC**
    Validate technical, caption, transcript, and creative rules.

11. **Review gate**
    Human approval is required for early versions. Later, high-scoring previews under budget can auto-advance.

12. **Render finals**
    Export TikTok, Instagram Reels, YouTube Shorts, and paid-clean versions.

13. **Queue or publish**
    Use the existing Buffer flow after approval.

14. **Import metrics**
   Start with platform CSV exports. Platform API imports are outside this spec and should be handled in a separate follow-up spec.

15. **Learn**
    Decide what to regenerate:
    - low 2s hold: new hook/avatar
    - good hold, low click: new promise/CTA
    - good click, low install: store page mismatch
    - good install, low activation: onboarding/product issue
    - good activation: graduate creative

### Creative ID Format

```text
recall_{angle}_{hook}_{persona}_{template}_{date}_{variant}
```

Example:

```text
recall_exam-panic_h03_p02_t01_20260505_v01
```

---

## 7. Editing Templates

### 7.1 CreatorFullFrame

Full-screen creator, selfie, or avatar clip with captions. Best for emotional hook and final verdict.

### 7.2 CreatorPhoneOverlay

Creator remains full-screen with a floating Recall phone mockup or app clip beside them. Best for the “it actually shows me what to revise” moment.

### 7.3 AvatarBubbleOverApp

Recall app recording is full-screen. Creator appears in a circular or rounded reaction bubble. Best for app proof while keeping the human present.

### 7.4 GreenScreenOverApp

Creator is keyed or alpha-composited over app footage. Use only when the cutout edges are clean and the app remains readable.

### Default 15-Second Structure

```text
0-4s    creator hook
4-9s    app proof + reaction
9-13s   second proof or creator verdict
13-15s  CTA / freeze / end beat
```

---

## 8. Subtitles

Captions are generated from transcript timing and grouped for short-form readability.

Rules:

- 1-2 lines max
- 5-7 words per group
- keep inside TikTok/Reels/Shorts safe zones
- do not cover the face, phone, or key UI
- style variants: native plain, rounded textbox, kinetic highlight
- highlight only meaningful words
- avoid corporate-looking captions

Caption QC checks:

- group duration is not too short
- text fits width
- captions do not leave safe zones
- final freeze is not cluttered

---

## 9. Green Screen And Overlays

Green screen is optional, not default.

Preferred first mix:

- creator full-screen for emotional beats
- app screen recording in a phone mockup for proof
- avatar bubble for reaction-over-app moments

For green-screen clips:

1. Use provider alpha if available; otherwise chromakey.
2. Scale creator to 25-35% screen height.
3. Position lower-left or lower-right.
4. Add soft shadow.
5. Preserve app readability.
6. Fall back to avatar bubble if edges are poor.

---

## 10. Quality Control

### Automated QC

Run before final render or posting:

- file exists
- 1080x1920
- duration is within configured range
- audio exists
- loudness is not clipping
- first frame is not black
- app proof appears within the first 6.0 seconds for a 15-second video
- captions exist
- captions are inside safe zones
- transcript roughly matches expected script
- CTA exists
- creative ID is present in filename

### Human QC

Human review remains required at first:

- same creator throughout
- face and lips are believable
- emotion shift feels natural
- app proof matches claim
- video feels like a real student TikTok
- no fake Recall UI
- no risky claims about guaranteed grades
- paid provider output is not uncanny

---

## 11. Rollout Phases

### Phase 1: Structured Creative Foundation

Add creative JSON files, schemas, budget config, asset tagging, and creative ID generation.

Success: one command loads Recall context and produces a valid campaign plan.

### Phase 2: Variant Generator

Generate hooks, personas, scene plans, app proof choices, caption styles, and edit template choices.

Success: one command creates 20 structured variants for `exam-panic`.

### Phase 3: Manual Media Pipeline

Support real/selfie/manual avatar clips and real voice recordings.

Success: dropped clips/audio can become preview videos without hand-editing `videos.json`.

### Phase 4: Captions And Preview Rendering

Generate transcripts, caption JSON, thumbnails, and Remotion previews.

Success: preview-only mode outputs videos, thumbnails, captions, and QC reports.

### Phase 5: QC And Review Board

Add automated ffprobe checks, caption safe-zone checks, transcript checks, and a local review page.

Success: bad previews are caught before final render.

### Phase 6: Provider Adapters

Add paid or experimental adapters after the manual/free pipeline works:

- Creatify or HeyGen avatar
- Together video for b-roll
- OpenAI or ElevenLabs voice if needed
- local lip-sync as experimental

Success: changing provider config changes the media source without changing Remotion templates.

### Phase 7: Final Render And Publishing

Render platform-specific finals and queue through Buffer after approval.

Success: approved videos are rendered and queued with traceable creative IDs.

### Phase 8: Metrics Loop

Import CSV metrics, attach them to creative IDs, and generate next-round recommendations.

Success: the system identifies which hook/avatar/template/app-proof combo won and what to generate next.

---

## 12. First Campaign Target

Campaign: `exam-panic`

Output target:

- 20 previews
- 4 selected finals
- 2 platform exports each
- budget cap respected
- no hand-editing `videos.json`

Success metric:

The pipeline can produce believable UGC-style Recall videos where a human mostly approves or adjusts, instead of manually assembling every video.

---

## 13. References

Research for this design used official/public docs and project context:

- Remotion renderer and composition docs: https://www.remotion.dev/docs/renderer
- ffmpeg filters such as `blackdetect`, `loudnorm`, and chromakey: https://ffmpeg.org/ffmpeg-filters.html
- whisper.cpp project: https://github.com/ggml-org/whisper.cpp
- faster-whisper project: https://github.com/SYSTRAN/faster-whisper
- Wav2Lip project: https://github.com/Rudrabha/Wav2Lip
- MuseTalk project: https://github.com/TMElyralab/MuseTalk
- LivePortrait project: https://github.com/KwaiVGI/LivePortrait
- Together video generation docs: https://docs.together.ai/docs/videos-overview
- Creatify API docs: https://docs.creatify.ai/
- HeyGen API docs: https://docs.heygen.com/

---

## 14. Out Of Scope

- Building paid provider adapters before the free/manual pipeline works.
- Fully autonomous paid ad scaling.
- Generating fake Recall UI.
- Posting without human approval in the first version.
- Guaranteeing grade outcomes in ad claims.
