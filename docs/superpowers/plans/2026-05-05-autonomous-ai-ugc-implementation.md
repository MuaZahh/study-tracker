# Autonomous AI UGC Implementation Plan

**Date:** 2026-05-05  
**Product:** Recall  
**Goal:** Build a mostly autonomous Creatify-style UGC ad generation system where code orchestrates strategy, scripts, voices, avatar clips, app footage, editing, subtitles, QC, publishing, and metrics.

This plan is model-specific. The system should use a model registry so providers can be swapped without rewriting the pipeline.

---

## 1. Autonomy Target

The system should autonomously handle:

1. Pulling Recall product context from structured files.
2. Generating pain angles and script variants.
3. Selecting avatar/persona/style combinations.
4. Generating voice or passing script to avatar provider.
5. Generating avatar/talking-head clips through provider APIs.
6. Selecting Recall app screen recordings from an asset library.
7. Rendering preview and final videos in Remotion.
8. Generating and styling subtitles.
9. Running automated QC.
10. Exporting platform-specific versions.
11. Queueing approved videos.
12. Importing metrics and promoting/retiring variants.

The system should not fully automate:

1. Spending above budget caps.
2. Posting without QC approval in early versions.
3. Using custom human likenesses without consent.
4. Making claims about guaranteed grades.
5. Scaling paid ads without activation metrics.

---

## 2. Model Roles

### 2.1 Reasoning / Orchestration Model

**Primary:** `gpt-5.4-mini`  
**Fallback:** `gpt-5.4` for complex campaign planning or bad-output repair  
**Use for:**

- campaign planning
- script variants
- scene plans
- provider prompts
- caption grouping
- QC interpretation
- metrics summarization

Why:

- `gpt-5.4-mini` is the default automation model: strong enough, cheaper than flagship, and suitable for repeated generation jobs.
- `gpt-5.4` is reserved for harder reasoning, prompt repair, and weekly strategy.

### 2.2 Copy / Script Model

**Primary:** `gpt-5.4-mini`  
**Optional cheap fallback:** `gpt-5.4-nano` for bulk hook expansion if quality is acceptable  
**Use for:**

- 15-second scripts
- hook variants
- creator delivery notes
- persona-specific rewrites
- CTA variants

### 2.3 Voice Model

**Primary for code-controlled TTS:** `gpt-4o-mini-tts`  
**Best quality paid alternative:** ElevenLabs expressive TTS  
**Preview fallback:** existing OpenAI `tts-1` / `tts-1-hd` if already integrated  
**Use for:**

- preview narration
- provider-uploaded audio
- fallback when avatar provider voice is weak

Rules:

- Use real recorded human voice or ElevenLabs-style expressive voice for high-quality finals when possible.
- Flat TTS is acceptable for previews, not winner creatives.
- Store emotion instructions with every script.

Example voice direction:

```json
{
  "emotion": "skeptical at first, then surprised, then relieved",
  "pace": "casual TikTok, natural pauses, not announcer-like",
  "accent": "neutral UK student"
}
```

### 2.4 Transcription / Subtitle Timing Model

**Primary:** `whisper-1` when word timestamps are required  
**Alternative:** `gpt-4o-transcribe` for better transcript quality when word-level timing is not required  
**Use for:**

- word-level subtitle timestamps
- transcript verification
- checking avatar output roughly matches script

Why:

- OpenAI docs currently state word timestamp granularity is supported by `whisper-1`, which matters for kinetic captions.

### 2.5 Avatar / Talking-Head Model

Use provider adapters behind a common interface.

**Preferred first integration:** Creatify AI Avatar / Aurora  
**Secondary integration:** HeyGen Avatar III/IV API  
**Manual provider fallback:** Arcads / Creatify dashboard export uploaded into the pipeline  
**Local experimental fallback:** MuseTalk / LivePortrait / Wav2Lip

Recommended usage:

- **Preview:** Creatify AI Avatar or HeyGen Avatar III if cheap enough.
- **Final realistic avatar:** Creatify Aurora or HeyGen Avatar IV if quality beats cost.
- **Best conversion test:** real micro-creator clip.

Provider choice should be data-driven:

- lip sync score
- emotion score
- cost per usable 15-second clip
- render failure rate
- API reliability
- green-screen/transparent export support

### 2.6 Image / Reference Asset Model

**Primary:** GPT Image model via OpenAI image generation when static assets are needed  
**Use for:**

- background stills
- thumbnail concepts
- optional creator reference stills
- storyboard frames

Avoid using image models for:

- fake Recall UI
- product proof
- app screenshots

All app proof must come from real Recall screenshots/screen recordings.

### 2.7 Video B-Roll Model

**Primary:** Together AI video API using the configured model in `generate-ai-broll.mjs`  
**Alternative:** Runway / Kling / Sora-style provider only if manually evaluated  
**Use for:**

- silent emotional b-roll
- study desk stress
- apartment/bedroom hook ambience

Avoid:

- generated app UI
- generated hands holding fake phone UI
- relying on b-roll as the main proof

---

## 3. Model Registry

Create:

`recall-marketing/creative/model-registry.json`

Example:

```json
{
  "llm": {
    "default": {
      "provider": "openai",
      "model": "gpt-5.4-mini",
      "reasoning": "medium"
    },
    "strategy": {
      "provider": "openai",
      "model": "gpt-5.4",
      "reasoning": "high"
    }
  },
  "tts": {
    "preview": {
      "provider": "openai",
      "model": "gpt-4o-mini-tts",
      "voice": "coral"
    },
    "final": {
      "provider": "openai",
      "model": "gpt-4o-mini-tts",
      "voice": "marin"
    }
  },
  "transcription": {
    "wordTimestamps": {
      "provider": "openai",
      "model": "whisper-1"
    }
  },
  "avatar": {
    "preview": {
      "provider": "creatify",
      "model": "ai-avatar-v2"
    },
    "final": {
      "provider": "creatify",
      "model": "aurora-fast"
    },
    "fallback": {
      "provider": "heygen",
      "model": "avatar-iii"
    }
  },
  "broll": {
    "provider": "together",
    "model": "Wan-AI/wan2.7-t2v"
  }
}
```

---

## 4. Provider Adapter Interface

Create:

`recall-marketing/scripts/ugc-engine/providers/`

Adapters:

- `openai-llm.mjs`
- `openai-tts.mjs`
- `openai-transcribe.mjs`
- `creatify-avatar.mjs`
- `heygen-avatar.mjs`
- `together-broll.mjs`
- `manual-avatar.mjs`

All avatar providers expose:

```ts
type AvatarJobInput = {
  creativeId: string;
  script: string;
  audioPath?: string;
  avatarId?: string;
  voiceId?: string;
  background?: "transparent" | "green" | "natural";
  aspectRatio: "9:16";
  durationSeconds: number;
  emotionDirection: string;
};

type AvatarJobOutput = {
  provider: string;
  model: string;
  jobId: string;
  status: "queued" | "running" | "complete" | "failed";
  videoPath?: string;
  costEstimate?: number;
  error?: string;
};
```

---

## 5. Autonomy Commands

Add scripts in `recall-marketing/package.json`:

```json
{
  "ugc:plan": "node scripts/ugc-engine/plan-campaign.mjs",
  "ugc:generate": "node scripts/ugc-engine/generate-variants.mjs",
  "ugc:avatar": "node scripts/ugc-engine/generate-avatars.mjs",
  "ugc:preview": "node scripts/ugc-engine/render-previews.mjs",
  "ugc:qc": "node scripts/ugc-engine/qc-video.mjs",
  "ugc:final": "node scripts/ugc-engine/render-finals.mjs",
  "ugc:queue": "node scripts/nekta-batch/queue-to-buffer.mjs",
  "ugc:metrics": "node scripts/ugc-engine/import-metrics.mjs",
  "ugc:auto": "node scripts/ugc-engine/run-autonomous-campaign.mjs"
}
```

Main autonomous command:

```bash
npm run ugc:auto -- \
  --campaign exam-panic \
  --variants 20 \
  --budget-usd 25 \
  --mode preview-only
```

Modes:

- `plan-only`
- `preview-only`
- `final-with-approval`
- `publish-with-approval`
- `fully-auto` later, once trusted

---

## 6. File Structure

Create:

```text
recall-marketing/
  creative/
    product-profile.json
    model-registry.json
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
      generate-avatars.mjs
      render-previews.mjs
      render-finals.mjs
      qc-video.mjs
      import-metrics.mjs
      lib/
        budget.mjs
        creative-id.mjs
        ffprobe.mjs
        json-schema.mjs
        prompts.mjs
        review-report.mjs
      providers/
        openai-llm.mjs
        openai-tts.mjs
        openai-transcribe.mjs
        creatify-avatar.mjs
        heygen-avatar.mjs
        together-broll.mjs
        manual-avatar.mjs
  src/
    templates/
      CreatorFullFrame.tsx
      CreatorPhoneOverlay.tsx
      AvatarBubbleOverApp.tsx
      GreenScreenOverApp.tsx
```

---

## 7. Autonomous Job Flow

### Step 1: Load Context

Inputs:

- product profile
- angle bank
- asset library
- avatar library
- model registry
- previous metrics

Output:

- campaign plan JSON

### Step 2: Generate Variants

For each campaign:

- 5 hooks
- 2 creator personas
- 2 edit templates
- 2 app demo pairings

The system creates 20-40 variants.

### Step 3: Estimate Cost

Before calling paid APIs:

- count avatar seconds
- calculate provider estimate
- check daily/monthly budget
- reject or downshift to preview model if too expensive

### Step 4: Generate Audio

Preview:

- OpenAI `gpt-4o-mini-tts`

Final:

- same model with stronger voice direction, or provider-native/ElevenLabs if configured

### Step 5: Generate Avatar Clips

Provider decides:

- Creatify AI Avatar for normal clips
- Creatify Aurora/Aurora Fast for high-realism winners
- HeyGen fallback
- Manual upload fallback if API is unavailable

Store:

```text
out/ugc-engine/avatar-clips/{creativeId}.mp4
```

### Step 6: Transcribe

Use `whisper-1` word timestamps:

```text
out/ugc-engine/captions/{creativeId}.json
```

### Step 7: Select App Proof

Match by:

- angle
- feature
- duration
- visual quality
- first meaningful frame

Reject if:

- no matching app proof
- app proof would appear after 6s
- clip is too cluttered

### Step 8: Render Preview

Use Remotion preview templates:

- low quality
- watermark allowed
- quick thumbnails

Output:

```text
out/ugc-engine/previews/{creativeId}.mp4
out/ugc-engine/thumbnails/{creativeId}.jpg
```

### Step 9: QC

Automated checks:

- 1080x1920
- duration 14-18s
- has audio
- voice loudness not clipping
- nonblack first frame
- captions inside safe zone
- app proof before 6s
- CTA exists
- filename has creative ID

Output:

```text
out/ugc-engine/qc/{creativeId}.json
```

### Step 10: Approval Gate

Early stage:

- human approves previews

Later:

- auto-approve only if QC score exceeds threshold and spend is below cap

### Step 11: Final Render

Render platform variants:

- TikTok
- Instagram Reels
- YouTube Shorts
- paid clean version

### Step 12: Publish / Queue

Use existing Buffer queue.

Only queue:

- approved
- QC pass
- no budget violation

### Step 13: Metrics Import

Import manually exported CSVs from:

- TikTok
- Meta
- YouTube
- Apple Search Ads
- Google Ads

Map by creative ID.

### Step 14: Autonomous Learning

Rules:

- Low 2s hold: generate new hook/avatar.
- Good hold, low click: rewrite promise/CTA.
- Good click, low install: change store page.
- Good install, low activation: product/onboarding issue.
- Good activation: graduate to better avatar or real creator.

---

## 8. Budget Guardrails

Create:

`recall-marketing/creative/budget.json`

Example:

```json
{
  "dailyUsd": 25,
  "monthlyUsd": 250,
  "maxCostPerPreview": 1.25,
  "maxCostPerFinal": 6,
  "requireApprovalAboveUsd": 10,
  "providers": {
    "creatify": { "enabled": true, "dailyUsd": 15 },
    "heygen": { "enabled": false, "dailyUsd": 10 },
    "openai": { "enabled": true, "dailyUsd": 5 },
    "together": { "enabled": true, "dailyUsd": 5 }
  }
}
```

---

## 9. Model Selection Rules

### Preview generation

- scripts: `gpt-5.4-mini`
- voice: `gpt-4o-mini-tts`
- avatar: cheapest configured provider or manual placeholder
- subtitles: `whisper-1`
- render: Remotion low quality

### Final generation

- scripts repair: `gpt-5.4`
- voice: `gpt-4o-mini-tts` or configured expressive provider
- avatar: Creatify Aurora/Fast or best-tested provider
- subtitles: `whisper-1`
- render: Remotion 1080x1920 final

### Weekly strategy

- model: `gpt-5.4` or `gpt-5.5` if worth the cost
- input: metrics + winning/losing scripts
- output: next campaign plan

---

## 10. Implementation Phases

### Phase 1: Foundation

Build:

- model registry
- budget config
- product profile
- angle bank
- asset library
- creative ID generator

Done when:

- `npm run ugc:plan -- --campaign exam-panic` creates a valid campaign JSON.

### Phase 2: Script Automation

Build:

- OpenAI LLM provider
- prompt templates
- schema validation
- variant generator

Done when:

- one command creates 20 script variants with scene plans.

### Phase 3: Audio + Captions

Build:

- OpenAI TTS provider
- transcription provider
- caption grouping
- subtitle JSON output

Done when:

- each variant has generated audio and word-level captions.

### Phase 4: Avatar Provider

Build:

- manual avatar adapter first
- Creatify adapter second
- HeyGen adapter optional

Done when:

- pipeline can generate or ingest avatar clips by creative ID.

### Phase 5: Remotion Templates

Build:

- CreatorFullFrame
- CreatorPhoneOverlay
- AvatarBubbleOverApp
- GreenScreenOverApp

Done when:

- one script can render 4 edit styles.

### Phase 6: QC

Build:

- ffprobe wrapper
- frame screenshot checks
- caption safe-zone checks
- QC score/report

Done when:

- bad renders fail before posting.

### Phase 7: Autonomous Runner

Build:

- campaign orchestrator
- cost guardrails
- resumable job state
- retry logic
- approval gates

Done when:

- `npm run ugc:auto -- --campaign exam-panic --variants 20 --mode preview-only` produces previews, thumbnails, captions, and QC reports.

### Phase 8: Metrics Loop

Build:

- CSV importer
- creative result joiner
- winner/retire logic

Done when:

- metrics can automatically choose what to regenerate next.

---

## 11. First End-to-End Target

Campaign:

- `exam-panic`

Generate:

- 20 previews
- 4 approved finals
- 2 platform versions each

Budget:

- no more than $25 in API cost for first run

Human gates:

- approve final scripts
- approve final videos before posting

Success:

- the system can create believable UGC-style Recall videos without hand-editing `videos.json`.

---

## 12. References Checked

- OpenAI model catalog: `gpt-5.4-mini`, `gpt-5.4`, image, TTS, and transcription model families.
- OpenAI TTS docs: `gpt-4o-mini-tts` supports prompted emotional range, intonation, speed, and tone.
- OpenAI transcription docs: `whisper-1` supports word-level timestamp output.
- Creatify billing docs: API Starter/Pro credits and costs for URL-to-video, AI Avatar, Aurora, TTS, and related APIs.
- HeyGen API pricing docs: API video generation is pay-as-you-go by minute; Avatar III/IV have different rates and no free API credits as of February 2026.

