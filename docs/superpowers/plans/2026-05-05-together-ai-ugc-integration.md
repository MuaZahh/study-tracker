# Together AI Integration Plan for Recall UGC Engine

**Date:** 2026-05-05  
**Goal:** Use Together AI as much as possible in the autonomous UGC pipeline while keeping the system provider-swappable.

---

## 1. What Together Should Own

Together can be used for:

1. **LLM generation**
   - campaign plans
   - script variants
   - scene directions
   - provider prompts
   - QC summaries

2. **Text-to-speech**
   - preview voiceovers
   - optionally final voices if the available voice quality is good enough

3. **Speech-to-text**
   - transcription
   - subtitle timing
   - script-vs-output verification

4. **Text-to-video / b-roll**
   - desk stress scenes
   - study ambience
   - emotional hook backgrounds
   - non-product atmospheric clips

5. **Dedicated containers later**
   - hosted open-source avatar/lip-sync models
   - MuseTalk / LivePortrait / Wav2Lip-style workflows if we want to avoid paid avatar SaaS

Together should **not** be assumed to fully replace Creatify/HeyGen immediately for realistic avatar performance. That requires either:

- a hosted talking-head/avatar model available through Together, or
- deploying our own avatar/lip-sync stack on Together GPU containers.

---

## 2. Architecture

Add Together as a first-class provider behind adapters:

```text
creative/model-registry.json
scripts/ugc-engine/providers/together-llm.mjs
scripts/ugc-engine/providers/together-tts.mjs
scripts/ugc-engine/providers/together-stt.mjs
scripts/ugc-engine/providers/together-video.mjs
scripts/ugc-engine/providers/together-avatar-container.mjs
```

The autonomous runner should never call Together directly. It should call generic interfaces:

```text
generateScript()
generateVoice()
transcribeAudio()
generateBroll()
generateAvatarClip()
```

Then the registry decides whether those calls go to Together, OpenAI, Creatify, HeyGen, or manual assets.

---

## 3. Model Registry Entry

Create/update:

`recall-marketing/creative/model-registry.json`

Example:

```json
{
  "llm": {
    "default": {
      "provider": "together",
      "model": "meta-llama/Llama-3.3-70B-Instruct-Turbo"
    },
    "cheap": {
      "provider": "together",
      "model": "meta-llama/Llama-3.1-8B-Instruct-Turbo"
    },
    "reasoning": {
      "provider": "openai",
      "model": "gpt-5.4"
    }
  },
  "tts": {
    "preview": {
      "provider": "together",
      "model": "rime/mist"
    },
    "final": {
      "provider": "openai",
      "model": "gpt-4o-mini-tts"
    }
  },
  "stt": {
    "wordTimestamps": {
      "provider": "together",
      "model": "openai/whisper-large-v3"
    }
  },
  "broll": {
    "default": {
      "provider": "together",
      "model": "Wan-AI/wan2.7-t2v",
      "ratio": "9:16",
      "resolution": "720P",
      "seconds": 5
    }
  },
  "avatar": {
    "preview": {
      "provider": "manual",
      "model": "uploaded-provider-export"
    },
    "final": {
      "provider": "creatify",
      "model": "aurora"
    },
    "experimentalLocal": {
      "provider": "together-container",
      "model": "musetalk-liveportrait"
    }
  }
}
```

Notes:

- Exact Together model IDs should be verified from Together docs/model list before implementation.
- Keep OpenAI or another strong model available for reasoning repair.
- Keep Creatify/HeyGen available for avatar quality until Together-hosted avatar models prove good enough.

---

## 4. Together Video Integration

There is already a script:

`recall-marketing/scripts/nekta-batch/generate-ai-broll.mjs`

Upgrade it into:

`recall-marketing/scripts/ugc-engine/providers/together-video.mjs`

Responsibilities:

1. Read model config from `model-registry.json`.
2. Create a Together video job.
3. Poll until complete.
4. Download video.
5. Save to:

```text
out/ugc-engine/broll/{creativeId}_{sceneId}.mp4
```

6. Return metadata:

```json
{
  "provider": "together",
  "model": "Wan-AI/wan2.7-t2v",
  "jobId": "job-id",
  "videoPath": "out/ugc-engine/broll/...",
  "durationSeconds": 5
}
```

Use Together video for:

- hook backgrounds
- room/desk mood shots
- transition b-roll

Do not use it for:

- fake Recall UI
- full creator talking head unless a model is explicitly validated for consistency
- app proof

---

## 5. Together TTS Integration

Add:

`providers/together-tts.mjs`

Responsibilities:

1. Accept script text and voice direction.
2. Call Together TTS endpoint or websocket.
3. Save audio:

```text
out/ugc-engine/audio/{creativeId}_{sceneId}.wav
```

4. Return duration and model metadata.

Use for:

- cheap previews
- voice experiments

Final quality rule:

- If Together TTS sounds too synthetic for UGC, use OpenAI/ElevenLabs/provider-native voice for finals.

---

## 6. Together STT Integration

Add:

`providers/together-stt.mjs`

Responsibilities:

1. Transcribe generated voice/avatar output.
2. Produce caption JSON.
3. Compare transcript to expected script.

Use model:

- Together recommended docs list `openai/whisper-large-v3` as a speech-to-text option.

Output:

```text
out/ugc-engine/captions/{creativeId}.json
```

If word-level timestamps are unavailable or weak for a chosen model, fallback to OpenAI `whisper-1`.

---

## 7. Together LLM Integration

Add:

`providers/together-llm.mjs`

Use it for:

- bulk hook generation
- persona rewrites
- caption grouping
- scene plan drafts
- low-cost variant generation

Fallback to OpenAI:

- strict structured output failures
- poor script quality
- weekly strategy reasoning

Important:

- Validate all model outputs with JSON schemas.
- Automatically retry with a stronger model when schema validation fails.

---

## 8. Together Avatar Path

There are two options.

### Option A: Together as support layer

Use Together for:

- scripts
- TTS
- STT
- b-roll

Use Creatify/HeyGen/Arcads for:

- realistic avatar/talking-head clips

This is fastest and highest quality.

### Option B: Together-hosted avatar system

Use Together GPU/dedicated containers to run an open-source avatar stack:

```text
reference face/image
  + emotional voice audio
  + optional driving selfie video
  -> LivePortrait / MuseTalk / Wav2Lip-style model
  -> avatar talking-head MP4
  -> Remotion final edit
```

This could reduce SaaS dependency but adds:

- GPU/container setup
- model installation
- face consistency problems
- lip-sync QA
- more engineering work

Recommended path:

1. Build Option A first.
2. Add Option B only after the pipeline works and avatar costs are painful.

---

## 9. Environment Variables

Add:

```text
TOGETHER_API_KEY=
TOGETHER_LLM_MODEL=
TOGETHER_TTS_MODEL=
TOGETHER_STT_MODEL=
TOGETHER_VIDEO_MODEL=
TOGETHER_VIDEO_RATIO=9:16
TOGETHER_VIDEO_RESOLUTION=720P
TOGETHER_VIDEO_SECONDS=5
TOGETHER_POLL_MS=10000
TOGETHER_POLL_MAX=120
```

Keep current compatibility:

```text
TOGETHER_AI_API_KEY=
```

---

## 10. Implementation Steps

### Step 1: Extract current Together video code

Move reusable functions from:

`scripts/nekta-batch/generate-ai-broll.mjs`

into:

`scripts/ugc-engine/providers/together-video.mjs`

Keep the old command working as a wrapper.

### Step 2: Add registry loader

Create:

`scripts/ugc-engine/lib/model-registry.mjs`

It should:

- load `creative/model-registry.json`
- resolve provider/model by task
- apply env overrides
- expose `getModel("broll.default")`

### Step 3: Add Together LLM provider

Implement:

`providers/together-llm.mjs`

Use for bulk variant generation.

### Step 4: Add Together TTS provider

Implement:

`providers/together-tts.mjs`

Use for preview audio only until quality is approved.

### Step 5: Add Together STT provider

Implement:

`providers/together-stt.mjs`

Fallback to OpenAI `whisper-1` if timestamps are not good enough.

### Step 6: Wire into autonomous runner

The runner flow:

```text
variant script: Together LLM
preview audio: Together TTS
caption transcript: Together STT
b-roll: Together Video
avatar: manual/Creatify/HeyGen for now
final edit: Remotion
```

### Step 7: Add cost logging

Each provider call writes:

```text
out/ugc-engine/costs/{date}.jsonl
```

Fields:

- provider
- model
- task
- creative ID
- input size
- output path
- estimated cost
- actual cost if API returns it

---

## 11. Practical Recommendation

Use Together heavily, but not blindly.

Best first version:

```text
Together LLM -> scripts
Together TTS/OpenAI TTS -> preview voice
Together STT/OpenAI Whisper -> captions
Together Video -> hook b-roll
Creatify/HeyGen/manual -> avatar clips
Remotion -> final edit
```

Best later version:

```text
Together LLM + TTS + STT + Video
Together GPU container -> custom avatar/lip-sync stack
Remotion -> final edit
```

The realistic avatar is the only major piece that Together may not solve out-of-the-box. Everything else can be added cleanly.

---

## 12. References

- Together Video Generation docs: `https://docs.together.ai/docs/videos-overview`
- Together Create Video API: `https://docs.together.ai/reference/create-videos`
- Together Text-to-Speech docs: `https://docs.together.ai/docs/text-to-speech`
- Together recommended models: `https://docs.together.ai/docs/recommended-models`

