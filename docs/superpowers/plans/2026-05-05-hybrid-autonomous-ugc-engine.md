# Hybrid Autonomous UGC Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a free-first, provider-swappable UGC engine that can generate structured Recall ad variants, assemble manual/free creator media into Remotion previews, run QC, and prepare for paid avatar providers without locking the renderer to any vendor.

**Architecture:** Add a new `recall-marketing/creative/` data layer and `recall-marketing/scripts/ugc-engine/` automation layer beside the existing Nekta batch scripts. The first milestone supports manual/selfie/avatar-export media, local file assets, deterministic Remotion rendering, and ffprobe-based QC; later milestones add swappable providers and metrics import.

**Tech Stack:** Node.js ESM scripts, JSON manifests, Zod for schema validation, Node built-in `node:test`, Remotion 4 renderer/compositions, ffmpeg/ffprobe, existing Buffer queue scripts.

---

## Scope Check

The approved spec spans several subsystems. This plan keeps them in one roadmap because each task builds a runnable slice of the same engine, but implementation should stop at the end of each milestone and verify before continuing. Paid provider API adapters are deliberately last; the manual/free pipeline must work first.

---

## File Structure

### Create

- `recall-marketing/creative/product-profile.json`  
  Recall product facts, audience, claims policy, CTAs, and brand tone.

- `recall-marketing/creative/model-registry.json`  
  Task-to-provider mapping with free/manual defaults.

- `recall-marketing/creative/budget.json`  
  Hard limits for paid providers and preview/final modes.

- `recall-marketing/creative/angles.json`  
  Marketable student pain angles and their proof features.

- `recall-marketing/creative/assets.json`  
  Tagged real Recall screenshots/screen recordings and fallback test fixtures.

- `recall-marketing/creative/avatars.json`  
  Manual creator/avatar clip definitions and provider metadata.

- `recall-marketing/creative/campaigns/.gitkeep`

- `recall-marketing/creative/variants/.gitkeep`

- `recall-marketing/creative/results/creative-results.csv`

- `recall-marketing/scripts/ugc-engine/lib/paths.mjs`  
  Central path resolution.

- `recall-marketing/scripts/ugc-engine/lib/json-file.mjs`  
  JSON read/write helpers.

- `recall-marketing/scripts/ugc-engine/lib/schemas.mjs`  
  Zod schemas for creative files and variants.

- `recall-marketing/scripts/ugc-engine/lib/creative-id.mjs`  
  Stable creative ID creation.

- `recall-marketing/scripts/ugc-engine/lib/model-registry.mjs`  
  Resolve model/provider settings.

- `recall-marketing/scripts/ugc-engine/lib/budget.mjs`  
  Budget and paid-call guardrails.

- `recall-marketing/scripts/ugc-engine/lib/assets.mjs`  
  Asset matching by angle/feature.

- `recall-marketing/scripts/ugc-engine/lib/captions.mjs`  
  Caption grouping and simple transcript helpers.

- `recall-marketing/scripts/ugc-engine/lib/job-state.mjs`  
  Variant state transitions and artifact paths.

- `recall-marketing/scripts/ugc-engine/lib/ffprobe.mjs`  
  ffprobe/ffmpeg helpers for QC.

- `recall-marketing/scripts/ugc-engine/providers/manual-avatar.mjs`  
  Manual/selfie/provider-export avatar adapter.

- `recall-marketing/scripts/ugc-engine/providers/manual-voice.mjs`  
  Manual voice adapter.

- `recall-marketing/scripts/ugc-engine/providers/together-video.mjs`  
  Extracted Together b-roll provider from existing `generate-ai-broll.mjs`.

- `recall-marketing/scripts/ugc-engine/plan-campaign.mjs`  
  Create one campaign JSON from an angle.

- `recall-marketing/scripts/ugc-engine/generate-variants.mjs`  
  Generate structured creative variants.

- `recall-marketing/scripts/ugc-engine/render-previews.mjs`  
  Render Remotion previews from variants.

- `recall-marketing/scripts/ugc-engine/qc-video.mjs`  
  QC one video or all previews for a campaign.

- `recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs`  
  Orchestrate plan -> variants -> preview -> QC.

- `recall-marketing/scripts/ugc-engine/import-metrics.mjs`  
  Import platform CSV metrics by creative ID.

- `recall-marketing/scripts/ugc-engine/__tests__/creative-id.test.mjs`

- `recall-marketing/scripts/ugc-engine/__tests__/schemas.test.mjs`

- `recall-marketing/scripts/ugc-engine/__tests__/assets.test.mjs`

- `recall-marketing/scripts/ugc-engine/__tests__/budget.test.mjs`

- `recall-marketing/scripts/ugc-engine/__tests__/captions.test.mjs`

- `recall-marketing/scripts/ugc-engine/__tests__/variants.test.mjs`

- `recall-marketing/src/templates/UgcEngineVideo.tsx`  
  New data-driven Remotion composition for the UGC engine.

### Modify

- `recall-marketing/package.json`  
  Add `test` and `ugc:*` scripts.

- `recall-marketing/src/Root.tsx`  
  Register the new `UgcEngineVideo` composition.

- `recall-marketing/scripts/nekta-batch/generate-ai-broll.mjs`  
  Keep old command but delegate reusable Together video behavior after provider extraction.

---

## Milestone 1: Foundation And Schemas

### Task 1: Add Creative Data Defaults

**Files:**
- Create: `recall-marketing/creative/product-profile.json`
- Create: `recall-marketing/creative/model-registry.json`
- Create: `recall-marketing/creative/budget.json`
- Create: `recall-marketing/creative/angles.json`
- Create: `recall-marketing/creative/assets.json`
- Create: `recall-marketing/creative/avatars.json`
- Create: `recall-marketing/creative/campaigns/.gitkeep`
- Create: `recall-marketing/creative/variants/.gitkeep`
- Create: `recall-marketing/creative/results/creative-results.csv`

- [ ] **Step 1: Create product profile**

Create `recall-marketing/creative/product-profile.json`:

```json
{
  "productName": "Recall",
  "audience": "GCSE and A-level students",
  "oneLinePromise": "Know exactly what to revise today.",
  "positioning": "A revision app that turns subjects, chapters, past papers, flashcards, spaced repetition, and AI insights into focused daily study actions.",
  "tone": ["student", "honest", "casual", "slightly stressed", "relieved"],
  "proofPoints": [
    "subject and chapter tracking",
    "today's revision plan",
    "flashcards and spaced repetition",
    "past paper score tracking",
    "AI study insights"
  ],
  "ctas": [
    "Try Recall",
    "Download Recall today",
    "Search Recall on the App Store"
  ],
  "bannedClaims": [
    "guaranteed grades",
    "guaranteed exam success",
    "medical or mental health claims",
    "claims that Recall replaces studying"
  ]
}
```

- [ ] **Step 2: Create model registry**

Create `recall-marketing/creative/model-registry.json`:

```json
{
  "llm": {
    "variantWriter": {
      "provider": "manual",
      "model": "template-rules"
    }
  },
  "voice": {
    "preview": {
      "provider": "manual",
      "model": "uploaded-audio"
    }
  },
  "transcription": {
    "preview": {
      "provider": "manual",
      "model": "provided-captions"
    }
  },
  "avatar": {
    "preview": {
      "provider": "manual",
      "model": "uploaded-video"
    },
    "final": {
      "provider": "manual",
      "model": "uploaded-video"
    }
  },
  "broll": {
    "default": {
      "provider": "manual",
      "model": "uploaded-video"
    },
    "together": {
      "provider": "together",
      "model": "Wan-AI/wan2.7-t2v",
      "ratio": "9:16",
      "resolution": "720P",
      "seconds": 5
    }
  }
}
```

- [ ] **Step 3: Create budget config**

Create `recall-marketing/creative/budget.json`:

```json
{
  "dailyUsd": 0,
  "monthlyUsd": 0,
  "maxCostPerPreviewUsd": 0,
  "maxCostPerFinalUsd": 0,
  "requireApprovalAboveUsd": 0,
  "providers": {
    "manual": {
      "enabled": true,
      "dailyUsd": 0
    },
    "together": {
      "enabled": false,
      "dailyUsd": 0
    },
    "creatify": {
      "enabled": false,
      "dailyUsd": 0
    },
    "heygen": {
      "enabled": false,
      "dailyUsd": 0
    },
    "openai": {
      "enabled": false,
      "dailyUsd": 0
    }
  }
}
```

- [ ] **Step 4: Create starter angles**

Create `recall-marketing/creative/angles.json`:

```json
[
  {
    "id": "exam-panic",
    "name": "Exam Panic",
    "pain": "Exams are close and the student does not know what to revise today.",
    "audience": "GCSE and A-level students in the final weeks before exams",
    "promise": "Recall turns revision chaos into today's focused tasks.",
    "proofFeatures": ["today-plan", "subject-progress", "revision-checkbox"],
    "emotionalArc": ["skeptical", "surprised", "relieved"],
    "objection": "Another planner will become more admin.",
    "cta": "Try Recall"
  },
  {
    "id": "notes-graveyard",
    "name": "Notes Graveyard",
    "pain": "The student spends time making notes and never turns them into recall practice.",
    "audience": "Students who over-prepare notes and under-test themselves",
    "promise": "Recall turns study material into active review.",
    "proofFeatures": ["ai-flashcards", "flashcard-review", "spaced-repetition"],
    "emotionalArc": ["called-out", "curious", "confident"],
    "objection": "Flashcards take too long to make.",
    "cta": "Download Recall today"
  },
  {
    "id": "flashcard-overload",
    "name": "Flashcard Overload",
    "pain": "The student has lots of cards but no clear review plan.",
    "audience": "Students who already use flashcards but forget to review them",
    "promise": "Recall spaces review so cards come back at the right time.",
    "proofFeatures": ["flashcard-review", "spaced-repetition", "chapter-confidence"],
    "emotionalArc": ["overwhelmed", "surprised", "in-control"],
    "objection": "Spaced repetition sounds complicated.",
    "cta": "Search Recall on the App Store"
  }
]
```

- [ ] **Step 5: Create initial asset library**

Create `recall-marketing/creative/assets.json`:

```json
[
  {
    "id": "manual-creator-fixture",
    "type": "creatorClip",
    "file": "creative/fixtures/manual-creator-fixture.mp4",
    "features": ["creator-hook"],
    "angles": ["exam-panic", "notes-graveyard", "flashcard-overload"],
    "durationMs": 5000,
    "firstMeaningfulFrameMs": 0,
    "quality": "usable",
    "notes": "Existing local hook clip used as a development fixture."
  },
  {
    "id": "flashcards-run",
    "type": "screenRecording",
    "file": "creative/fixtures/flashcards-run-fixture.mp4",
    "features": ["flashcard-review", "spaced-repetition"],
    "angles": ["notes-graveyard", "flashcard-overload"],
    "durationMs": 18000,
    "firstMeaningfulFrameMs": 500,
    "quality": "candidate",
    "notes": "Real Recall screen recording expected in user's Documents folder."
  },
  {
    "id": "calendar-strip",
    "type": "screenRecording",
    "file": "creative/fixtures/calendar-strip-fixture.mp4",
    "features": ["today-plan", "revision-checkbox"],
    "angles": ["exam-panic"],
    "durationMs": 5000,
    "firstMeaningfulFrameMs": 400,
    "quality": "candidate",
    "notes": "Real Recall screen recording expected in user's Documents folder."
  }
]
```

- [ ] **Step 6: Create avatar library**

Create `recall-marketing/creative/avatars.json`:

```json
[
  {
    "id": "manual-student-01",
    "provider": "manual",
    "displayName": "Manual Student Clip",
    "style": "student selfie, casual, natural light",
    "defaultClipAssetId": "manual-creator-fixture",
    "allowedUsage": "local-development",
    "status": "active"
  }
]
```

- [ ] **Step 7: Create campaign/result directories**

Create empty files:

```text
recall-marketing/creative/campaigns/.gitkeep
recall-marketing/creative/variants/.gitkeep
```

Create `recall-marketing/creative/results/creative-results.csv`:

```csv
creativeId,platform,spendUsd,impressions,views2s,views6s,watch50,clicks,installs,firstSubjectCreated,firstRevisionCompleted,notes
```

- [ ] **Step 8: Verify JSON parses**

Run:

```bash
cd recall-marketing
node -e "for (const f of ['creative/product-profile.json','creative/model-registry.json','creative/budget.json','creative/angles.json','creative/assets.json','creative/avatars.json']) JSON.parse(require('fs').readFileSync(f,'utf8')); console.log('creative JSON ok')"
```

Expected: prints `creative JSON ok`.

- [ ] **Step 9: Commit**

```bash
git add recall-marketing/creative
git commit -m "feat(ugc): add creative data defaults"
```

### Task 2: Add Test Runner And Schema Library

**Files:**
- Modify: `recall-marketing/package.json`
- Create: `recall-marketing/scripts/ugc-engine/plan-campaign.mjs`
- Create: `recall-marketing/scripts/ugc-engine/generate-variants.mjs`
- Create: `recall-marketing/scripts/ugc-engine/render-previews.mjs`
- Create: `recall-marketing/scripts/ugc-engine/qc-video.mjs`
- Create: `recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs`
- Create: `recall-marketing/scripts/ugc-engine/import-metrics.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/paths.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/json-file.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/schemas.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/schemas.test.mjs`

- [ ] **Step 1: Add failing schema tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/schemas.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  angleSchema,
  assetSchema,
  avatarSchema,
  budgetSchema,
  productProfileSchema,
  variantSchema,
} from "../lib/schemas.mjs";

test("productProfileSchema accepts Recall product defaults", () => {
  const parsed = productProfileSchema.parse({
    productName: "Recall",
    audience: "GCSE and A-level students",
    oneLinePromise: "Know exactly what to revise today.",
    positioning: "A revision app for exam season.",
    tone: ["student"],
    proofPoints: ["today's revision plan"],
    ctas: ["Try Recall"],
    bannedClaims: ["guaranteed grades"],
  });

  assert.equal(parsed.productName, "Recall");
});

test("angleSchema requires an id and proof features", () => {
  assert.throws(
    () =>
      angleSchema.parse({
        name: "Exam Panic",
        pain: "No plan",
        audience: "Students",
        promise: "A plan",
        proofFeatures: [],
        emotionalArc: ["skeptical"],
        objection: "Another app",
        cta: "Try Recall",
      }),
    /id/,
  );
});

test("assetSchema accepts tagged media assets", () => {
  const parsed = assetSchema.parse({
    id: "calendar-strip",
    type: "screenRecording",
    file: "../Documents/int_calendar-strip-tap-days_5s.mov",
    features: ["today-plan"],
    angles: ["exam-panic"],
    durationMs: 5000,
    firstMeaningfulFrameMs: 400,
    quality: "candidate",
    notes: "test",
  });

  assert.equal(parsed.type, "screenRecording");
});

test("avatarSchema accepts manual avatar definitions", () => {
  const parsed = avatarSchema.parse({
    id: "manual-student-01",
    provider: "manual",
    displayName: "Manual Student Clip",
    style: "student selfie",
    defaultClipAssetId: "manual-creator-fixture",
    allowedUsage: "local-development",
    status: "active",
  });

  assert.equal(parsed.provider, "manual");
});

test("budgetSchema starts as free-only", () => {
  const parsed = budgetSchema.parse({
    dailyUsd: 0,
    monthlyUsd: 0,
    maxCostPerPreviewUsd: 0,
    maxCostPerFinalUsd: 0,
    requireApprovalAboveUsd: 0,
    providers: {
      manual: { enabled: true, dailyUsd: 0 },
      together: { enabled: false, dailyUsd: 0 },
    },
  });

  assert.equal(parsed.providers.manual.enabled, true);
});

test("variantSchema accepts generated creative variant shape", () => {
  const parsed = variantSchema.parse({
    creativeId: "recall_exam-panic_h01_p01_t01_20260505_v01",
    campaignId: "exam-panic-20260505",
    angleId: "exam-panic",
    hookId: "h01",
    personaId: "p01",
    templateId: "t01",
    status: "draft",
    script: {
      hook: "I thought this was just another revision app.",
      reaction: "It actually showed me what to revise today.",
      verdict: "This is worth trying before exams.",
      cta: "Try Recall",
    },
    media: {
      avatarAssetId: "manual-creator-fixture",
      appProofAssetIds: ["calendar-strip"],
    },
    captions: {
      style: "roundedTextbox",
    },
    timestamps: {
      createdAt: "2026-05-05T00:00:00.000Z",
      updatedAt: "2026-05-05T00:00:00.000Z",
    },
  });

  assert.equal(parsed.status, "draft");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:

```bash
cd recall-marketing
node --test scripts/ugc-engine/__tests__/schemas.test.mjs
```

Expected: FAIL with module not found for `../lib/schemas.mjs`.

- [ ] **Step 3: Add package scripts and zod dependency**

Modify `recall-marketing/package.json`:

```json
{
  "scripts": {
    "dev": "remotion studio",
    "render": "remotion render RecallAd out/recall-ad.mp4",
    "nekta-recall-ugc": "node scripts/nekta-batch/render-batch.mjs",
    "ugc:expand-stories": "node scripts/nekta-batch/expand-stories.mjs",
    "ugc:generate-ai-broll": "node scripts/nekta-batch/generate-ai-broll.mjs",
    "buffer:channels": "node scripts/nekta-batch/buffer-channels.mjs",
    "buffer:queue": "node scripts/nekta-batch/queue-to-buffer.mjs",
    "buffer:queue-hero-yt-tt": "node scripts/nekta-batch/queue-to-buffer.mjs --dir out/nekta-recall-ugc --platforms youtube,tiktok --caption-set active-recall",
    "build": "remotion bundle",
    "bundle:ugc": "remotion bundle src/index.ts --out-dir out/ugc-bundle",
    "upgrade": "remotion upgrade",
    "lint": "eslint src && tsc",
    "test": "node --test scripts/ugc-engine/__tests__/*.test.mjs",
    "ugc:plan": "node scripts/ugc-engine/plan-campaign.mjs",
    "ugc:generate": "node scripts/ugc-engine/generate-variants.mjs",
    "ugc:preview": "node scripts/ugc-engine/render-previews.mjs",
    "ugc:qc": "node scripts/ugc-engine/qc-video.mjs",
    "ugc:auto": "node scripts/ugc-engine/run-autonomous-campaign.mjs",
    "ugc:metrics": "node scripts/ugc-engine/import-metrics.mjs"
  },
  "dependencies": {
    "@remotion/animation-utils": "4.0.448",
    "@remotion/cli": "4.0.448",
    "@remotion/noise": "4.0.448",
    "@remotion/transitions": "4.0.448",
    "react": "19.2.3",
    "react-dom": "19.2.3",
    "remotion": "4.0.448",
    "zod": "^4.1.13"
  }
}
```

Run:

```bash
cd recall-marketing
npm install
```

Expected: `package-lock.json` updates and `zod` is installed.

- [ ] **Step 3a: Scaffold package command entrypoints**

Create minimal Node ESM stubs for each new `ugc:*` package script:

```bash
recall-marketing/scripts/ugc-engine/plan-campaign.mjs
recall-marketing/scripts/ugc-engine/generate-variants.mjs
recall-marketing/scripts/ugc-engine/render-previews.mjs
recall-marketing/scripts/ugc-engine/qc-video.mjs
recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs
recall-marketing/scripts/ugc-engine/import-metrics.mjs
```

Each stub should print `Usage: npm run <script-name> -- [options]` and the scaffold message for `--help`/`-h`, and otherwise print the scaffold message to stderr and exit 1 until later UGC engine tasks replace the stubs.

- [ ] **Step 4: Create path helper**

Create `recall-marketing/scripts/ugc-engine/lib/paths.mjs`:

```js
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const UGC_ENGINE_ROOT = path.resolve(__dirname, "..");
export const SCRIPTS_ROOT = path.resolve(UGC_ENGINE_ROOT, "..");
export const RECALL_MARKETING_ROOT = path.resolve(SCRIPTS_ROOT, "..");
export const CREATIVE_ROOT = path.join(RECALL_MARKETING_ROOT, "creative");
export const OUT_ROOT = path.join(RECALL_MARKETING_ROOT, "out", "ugc-engine");

export function creativePath(...parts) {
  return path.join(CREATIVE_ROOT, ...parts);
}

export function outPath(...parts) {
  return path.join(OUT_ROOT, ...parts);
}

export function resolveMarketingPath(filePath) {
  if (path.isAbsolute(filePath)) {
    return filePath;
  }
  return path.resolve(RECALL_MARKETING_ROOT, filePath);
}
```

- [ ] **Step 5: Create JSON helper**

Create `recall-marketing/scripts/ugc-engine/lib/json-file.mjs`:

```js
import fs from "node:fs";
import path from "node:path";

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(`${filePath}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(`${filePath}.tmp`, filePath);
}
```

- [ ] **Step 6: Create schemas**

Create `recall-marketing/scripts/ugc-engine/lib/schemas.mjs`:

```js
import { z } from "zod";

const nonEmptyString = z.string().min(1);
const nonEmptyStringArray = z.array(nonEmptyString).min(1);

export const productProfileSchema = z.object({
  productName: nonEmptyString,
  audience: nonEmptyString,
  oneLinePromise: nonEmptyString,
  positioning: nonEmptyString,
  tone: nonEmptyStringArray,
  proofPoints: nonEmptyStringArray,
  ctas: nonEmptyStringArray,
  bannedClaims: nonEmptyStringArray,
});

export const angleSchema = z.object({
  id: nonEmptyString,
  name: nonEmptyString,
  pain: nonEmptyString,
  audience: nonEmptyString,
  promise: nonEmptyString,
  proofFeatures: nonEmptyStringArray,
  emotionalArc: nonEmptyStringArray,
  objection: nonEmptyString,
  cta: nonEmptyString,
});

export const assetSchema = z.object({
  id: nonEmptyString,
  type: z.enum(["creatorClip", "screenRecording", "screenshot", "audio", "logo", "broll"]),
  file: nonEmptyString,
  features: nonEmptyStringArray,
  angles: nonEmptyStringArray,
  durationMs: z.number().int().positive(),
  firstMeaningfulFrameMs: z.number().int().min(0),
  quality: z.enum(["fixture", "candidate", "usable", "good", "winner"]),
  notes: z.string().default(""),
});

export const avatarSchema = z.object({
  id: nonEmptyString,
  provider: nonEmptyString,
  displayName: nonEmptyString,
  style: nonEmptyString,
  defaultClipAssetId: nonEmptyString,
  allowedUsage: nonEmptyString,
  status: z.enum(["active", "paused", "retired"]),
});

export const budgetSchema = z.object({
  dailyUsd: z.number().min(0),
  monthlyUsd: z.number().min(0),
  maxCostPerPreviewUsd: z.number().min(0),
  maxCostPerFinalUsd: z.number().min(0),
  requireApprovalAboveUsd: z.number().min(0),
  providers: z.record(
    nonEmptyString,
    z.object({
      enabled: z.boolean(),
      dailyUsd: z.number().min(0),
    }),
  ),
});

export const campaignSchema = z.object({
  id: nonEmptyString,
  angleId: nonEmptyString,
  name: nonEmptyString,
  date: nonEmptyString,
  variantCount: z.number().int().positive(),
  mode: z.enum(["plan-only", "preview-only", "final-with-approval", "publish-with-approval"]),
  budgetUsd: z.number().min(0),
  proofFeatures: nonEmptyStringArray,
  cta: nonEmptyString,
});

export const variantStatusSchema = z.enum([
  "draft",
  "media-ready",
  "preview-rendered",
  "qc-passed",
  "qc-failed",
  "approved",
  "final-rendered",
  "posted",
  "winner",
  "retired",
]);

export const variantSchema = z.object({
  creativeId: nonEmptyString,
  campaignId: nonEmptyString,
  angleId: nonEmptyString,
  hookId: nonEmptyString,
  personaId: nonEmptyString,
  templateId: nonEmptyString,
  status: variantStatusSchema,
  script: z.object({
    hook: nonEmptyString,
    reaction: nonEmptyString,
    verdict: nonEmptyString,
    cta: nonEmptyString,
  }),
  media: z.object({
    avatarAssetId: nonEmptyString,
    appProofAssetIds: nonEmptyStringArray,
  }),
  captions: z.object({
    style: z.enum(["nativePlain", "roundedTextbox", "kineticHighlight"]),
  }),
  artifacts: z
    .object({
      audioPath: z.string().optional(),
      avatarVideoPath: z.string().optional(),
      previewVideoPath: z.string().optional(),
      thumbnailPath: z.string().optional(),
      captionsPath: z.string().optional(),
      qcReportPath: z.string().optional(),
    })
    .default({}),
  timestamps: z.object({
    createdAt: nonEmptyString,
    updatedAt: nonEmptyString,
  }),
});

export const variantsFileSchema = z.object({
  campaign: campaignSchema,
  variants: z.array(variantSchema),
});

export const creativeMetricsSchema = z.object({
  creativeId: nonEmptyString,
  platform: nonEmptyString,
  spendUsd: z.number().min(0),
  impressions: z.number().int().min(0),
  views2s: z.number().int().min(0),
  views6s: z.number().int().min(0),
  watch50: z.number().int().min(0),
  clicks: z.number().int().min(0),
  installs: z.number().int().min(0),
  firstSubjectCreated: z.number().int().min(0),
  firstRevisionCompleted: z.number().int().min(0),
  notes: z.string(),
});
```

- [ ] **Step 7: Run schema tests**

Run:

```bash
cd recall-marketing
npm test -- scripts/ugc-engine/__tests__/schemas.test.mjs
```

Expected: all schema tests pass.

- [ ] **Step 8: Run lint**

Run:

```bash
cd recall-marketing
npm run lint
```

Expected: existing lint/typecheck passes. If it fails on pre-existing files, note the unrelated failure and run `node --test scripts/ugc-engine/__tests__/schemas.test.mjs` as the task verification.

- [ ] **Step 9: Commit**

```bash
git add recall-marketing/package.json recall-marketing/package-lock.json recall-marketing/scripts/ugc-engine
git commit -m "feat(ugc): add creative schemas"
```

### Task 3: Add Creative ID And Budget Helpers

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/lib/creative-id.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/model-registry.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/budget.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/creative-id.test.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/budget.test.mjs`

- [ ] **Step 1: Add failing creative ID tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/creative-id.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { buildCreativeId, padVariant } from "../lib/creative-id.mjs";

test("padVariant creates two-digit IDs", () => {
  assert.equal(padVariant(1), "01");
  assert.equal(padVariant(12), "12");
});

test("buildCreativeId joins normalized creative fields", () => {
  const id = buildCreativeId({
    angleId: "Exam Panic",
    hookIndex: 3,
    personaIndex: 2,
    templateIndex: 1,
    date: "2026-05-05",
    variantIndex: 7,
  });

  assert.equal(id, "recall_exam-panic_h03_p02_t01_20260505_v07");
});
```

- [ ] **Step 2: Add failing budget tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/budget.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed, estimateCampaignCost } from "../lib/budget.mjs";

const freeBudget = {
  dailyUsd: 0,
  monthlyUsd: 0,
  maxCostPerPreviewUsd: 0,
  maxCostPerFinalUsd: 0,
  requireApprovalAboveUsd: 0,
  providers: {
    manual: { enabled: true, dailyUsd: 0 },
    together: { enabled: false, dailyUsd: 0 },
  },
};

test("assertProviderAllowed accepts enabled free provider", () => {
  assert.doesNotThrow(() => assertProviderAllowed(freeBudget, "manual", 0));
});

test("assertProviderAllowed rejects disabled paid provider", () => {
  assert.throws(
    () => assertProviderAllowed(freeBudget, "together", 0.2),
    /disabled/,
  );
});

test("estimateCampaignCost totals variant provider costs", () => {
  const total = estimateCampaignCost([
    { provider: "manual", estimatedUsd: 0 },
    { provider: "manual", estimatedUsd: 0 },
  ]);

  assert.equal(total, 0);
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run:

```bash
cd recall-marketing
node --test scripts/ugc-engine/__tests__/creative-id.test.mjs scripts/ugc-engine/__tests__/budget.test.mjs
```

Expected: FAIL with missing modules.

- [ ] **Step 4: Implement creative ID helper**

Create `recall-marketing/scripts/ugc-engine/lib/creative-id.mjs`:

```js
function slug(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function padVariant(value) {
  return String(value).padStart(2, "0");
}

export function buildCreativeId({
  angleId,
  hookIndex,
  personaIndex,
  templateIndex,
  date,
  variantIndex,
}) {
  const compactDate = String(date).replace(/-/g, "");
  return [
    "recall",
    slug(angleId),
    `h${padVariant(hookIndex)}`,
    `p${padVariant(personaIndex)}`,
    `t${padVariant(templateIndex)}`,
    compactDate,
    `v${padVariant(variantIndex)}`,
  ].join("_");
}
```

- [ ] **Step 5: Implement model registry helper**

Create `recall-marketing/scripts/ugc-engine/lib/model-registry.mjs`:

```js
import { creativePath } from "./paths.mjs";
import { readJson } from "./json-file.mjs";

export function loadModelRegistry(filePath = creativePath("model-registry.json")) {
  return readJson(filePath);
}

export function resolveModel(registry, dottedPath) {
  const parts = dottedPath.split(".");
  let current = registry;
  for (const part of parts) {
    current = current?.[part];
    if (current == null) {
      throw new Error(`No model registry entry for ${dottedPath}`);
    }
  }
  return current;
}
```

- [ ] **Step 6: Implement budget helper**

Create `recall-marketing/scripts/ugc-engine/lib/budget.mjs`:

```js
export function estimateCampaignCost(items) {
  return items.reduce((sum, item) => sum + Number(item.estimatedUsd ?? 0), 0);
}

export function assertProviderAllowed(budget, provider, estimatedUsd) {
  const config = budget.providers[provider];
  if (!config) {
    throw new Error(`Provider ${provider} is not configured in budget.json`);
  }
  if (!config.enabled) {
    throw new Error(`Provider ${provider} is disabled by budget.json`);
  }
  if (estimatedUsd > config.dailyUsd) {
    throw new Error(
      `Provider ${provider} estimate ${estimatedUsd} exceeds daily cap ${config.dailyUsd}`,
    );
  }
  if (estimatedUsd > budget.dailyUsd) {
    throw new Error(
      `Campaign estimate ${estimatedUsd} exceeds daily cap ${budget.dailyUsd}`,
    );
  }
}

export function assertCampaignBudget(budget, items) {
  const total = estimateCampaignCost(items);
  if (total > budget.dailyUsd) {
    throw new Error(`Campaign estimate ${total} exceeds daily cap ${budget.dailyUsd}`);
  }
  return total;
}
```

- [ ] **Step 7: Run tests**

Run:

```bash
cd recall-marketing
npm test -- scripts/ugc-engine/__tests__/creative-id.test.mjs scripts/ugc-engine/__tests__/budget.test.mjs
```

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/lib recall-marketing/scripts/ugc-engine/__tests__
git commit -m "feat(ugc): add creative id and budget helpers"
```

### Task 4: Add Asset Matching And Caption Helpers

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/lib/assets.mjs`
- Create: `recall-marketing/scripts/ugc-engine/lib/captions.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/assets.test.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/captions.test.mjs`

- [ ] **Step 1: Add failing asset tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/assets.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { findAssetsForAngle, pickAppProofAssets } from "../lib/assets.mjs";

const assets = [
  {
    id: "calendar-strip",
    type: "screenRecording",
    features: ["today-plan"],
    angles: ["exam-panic"],
    durationMs: 5000,
    firstMeaningfulFrameMs: 400,
    quality: "candidate",
  },
  {
    id: "flashcards-run",
    type: "screenRecording",
    features: ["flashcard-review"],
    angles: ["flashcard-overload"],
    durationMs: 18000,
    firstMeaningfulFrameMs: 500,
    quality: "candidate",
  },
];

test("findAssetsForAngle filters by angle and type", () => {
  const result = findAssetsForAngle(assets, {
    angleId: "exam-panic",
    type: "screenRecording",
  });

  assert.deepEqual(result.map((asset) => asset.id), ["calendar-strip"]);
});

test("pickAppProofAssets returns assets matching requested features", () => {
  const result = pickAppProofAssets(assets, {
    angleId: "exam-panic",
    proofFeatures: ["today-plan"],
    count: 1,
  });

  assert.deepEqual(result.map((asset) => asset.id), ["calendar-strip"]);
});

test("pickAppProofAssets throws when no proof matches", () => {
  assert.throws(
    () =>
      pickAppProofAssets(assets, {
        angleId: "exam-panic",
        proofFeatures: ["past-paper"],
        count: 1,
      }),
    /No matching app proof assets/,
  );
});
```

- [ ] **Step 2: Add failing caption tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/captions.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { groupWordsIntoCaptions, transcriptToWords } from "../lib/captions.mjs";

test("transcriptToWords creates simple estimated word timings", () => {
  const words = transcriptToWords("Recall shows me what to revise today.", {
    startMs: 0,
    durationMs: 1800,
  });

  assert.equal(words.length, 7);
  assert.deepEqual(words[0], { word: "Recall", startMs: 0, endMs: 257 });
});

test("groupWordsIntoCaptions groups words into readable chunks", () => {
  const words = transcriptToWords(
    "Recall shows me what to revise today before I waste another hour.",
    { startMs: 0, durationMs: 3000 },
  );
  const groups = groupWordsIntoCaptions(words, { maxWords: 5 });

  assert.equal(groups.length, 3);
  assert.equal(groups[0].text, "Recall shows me what to");
  assert.equal(groups[1].text, "revise today before I waste");
  assert.equal(groups[2].text, "another hour.");
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run:

```bash
cd recall-marketing
node --test scripts/ugc-engine/__tests__/assets.test.mjs scripts/ugc-engine/__tests__/captions.test.mjs
```

Expected: FAIL with missing modules.

- [ ] **Step 4: Implement asset helper**

Create `recall-marketing/scripts/ugc-engine/lib/assets.mjs`:

```js
export function findAssetsForAngle(assets, { angleId, type }) {
  return assets.filter((asset) => {
    const angleMatches = asset.angles.includes(angleId);
    const typeMatches = type ? asset.type === type : true;
    return angleMatches && typeMatches;
  });
}

function scoreAsset(asset, proofFeatures) {
  const featureMatches = asset.features.filter((feature) =>
    proofFeatures.includes(feature),
  ).length;
  const qualityScore = {
    winner: 5,
    good: 4,
    usable: 3,
    candidate: 2,
    fixture: 1,
  }[asset.quality] ?? 0;
  const timingScore = asset.firstMeaningfulFrameMs <= 1000 ? 2 : 0;
  return featureMatches * 10 + qualityScore + timingScore;
}

export function pickAppProofAssets(assets, { angleId, proofFeatures, count }) {
  const matches = findAssetsForAngle(assets, {
    angleId,
    type: "screenRecording",
  })
    .filter((asset) =>
      asset.features.some((feature) => proofFeatures.includes(feature)),
    )
    .sort((a, b) => scoreAsset(b, proofFeatures) - scoreAsset(a, proofFeatures));

  if (matches.length < count) {
    throw new Error(
      `No matching app proof assets for ${angleId}; needed ${count}, found ${matches.length}`,
    );
  }

  return matches.slice(0, count);
}

export function findAssetById(assets, assetId) {
  const asset = assets.find((candidate) => candidate.id === assetId);
  if (!asset) {
    throw new Error(`No asset with id ${assetId}`);
  }
  return asset;
}
```

- [ ] **Step 5: Implement caption helper**

Create `recall-marketing/scripts/ugc-engine/lib/captions.mjs`:

```js
export function transcriptToWords(text, { startMs = 0, durationMs }) {
  const parts = String(text).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return [];
  }
  const step = Math.floor(durationMs / parts.length);
  return parts.map((word, index) => ({
    word,
    startMs: startMs + index * step,
    endMs:
      index === parts.length - 1
        ? startMs + durationMs
        : startMs + (index + 1) * step,
  }));
}

export function groupWordsIntoCaptions(words, { maxWords = 6 } = {}) {
  const groups = [];
  for (let index = 0; index < words.length; index += maxWords) {
    const chunk = words.slice(index, index + maxWords);
    groups.push({
      text: chunk.map((word) => word.word).join(" "),
      startMs: chunk[0].startMs,
      endMs: chunk[chunk.length - 1].endMs,
      words: chunk,
    });
  }
  return groups;
}
```

- [ ] **Step 6: Run tests**

Run:

```bash
cd recall-marketing
npm test -- scripts/ugc-engine/__tests__/assets.test.mjs scripts/ugc-engine/__tests__/captions.test.mjs
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/lib recall-marketing/scripts/ugc-engine/__tests__
git commit -m "feat(ugc): add asset and caption helpers"
```

---

## Milestone 2: Campaign And Variant Generation

### Task 5: Add Campaign Planner

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/plan-campaign.mjs`

- [ ] **Step 1: Create campaign planner**

Create `recall-marketing/scripts/ugc-engine/plan-campaign.mjs`:

```js
#!/usr/bin/env node
import { creativePath } from "./lib/paths.mjs";
import { readJson, writeJson } from "./lib/json-file.mjs";
import { angleSchema, campaignSchema } from "./lib/schemas.mjs";

function parseArgs(argv) {
  const args = {
    campaign: "exam-panic",
    variants: 20,
    mode: "preview-only",
    budgetUsd: 0,
    date: new Date().toISOString().slice(0, 10),
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--campaign") args.campaign = argv[++i];
    else if (argv[i] === "--variants") args.variants = Number(argv[++i]);
    else if (argv[i] === "--mode") args.mode = argv[++i];
    else if (argv[i] === "--budget-usd") args.budgetUsd = Number(argv[++i]);
    else if (argv[i] === "--date") args.date = argv[++i];
  }
  return args;
}

export function buildCampaign({ angle, variants, mode, budgetUsd, date }) {
  return campaignSchema.parse({
    id: `${angle.id}-${date.replace(/-/g, "")}`,
    angleId: angle.id,
    name: `${angle.name} ${date}`,
    date,
    variantCount: variants,
    mode,
    budgetUsd,
    proofFeatures: angle.proofFeatures,
    cta: angle.cta,
  });
}

export function planCampaign(args) {
  const angles = readJson(creativePath("angles.json")).map((angle) =>
    angleSchema.parse(angle),
  );
  const angle = angles.find((candidate) => candidate.id === args.campaign);
  if (!angle) {
    throw new Error(`No angle with id ${args.campaign}`);
  }
  const campaign = buildCampaign({
    angle,
    variants: args.variants,
    mode: args.mode,
    budgetUsd: args.budgetUsd,
    date: args.date,
  });
  const outFile = creativePath("campaigns", `${campaign.id}.json`);
  writeJson(outFile, campaign);
  return { campaign, outFile };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { campaign, outFile } = planCampaign(parseArgs(process.argv));
  console.log(`Wrote ${outFile}`);
  console.log(JSON.stringify(campaign, null, 2));
}
```

- [ ] **Step 2: Run planner**

Run:

```bash
cd recall-marketing
npm run ugc:plan -- --campaign exam-panic --variants 20 --mode preview-only --budget-usd 0 --date 2026-05-05
```

Expected:

- Creates `creative/campaigns/exam-panic-20260505.json`
- Prints campaign JSON with `variantCount: 20`

- [ ] **Step 3: Verify generated campaign parses**

Run:

```bash
cd recall-marketing
node -e "const { z } = require('zod'); JSON.parse(require('fs').readFileSync('creative/campaigns/exam-panic-20260505.json','utf8')); console.log('campaign ok')"
```

Expected: prints `campaign ok`.

- [ ] **Step 4: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/plan-campaign.mjs recall-marketing/creative/campaigns/exam-panic-20260505.json
git commit -m "feat(ugc): add campaign planner"
```

### Task 6: Add Variant Generator

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/generate-variants.mjs`
- Create: `recall-marketing/scripts/ugc-engine/__tests__/variants.test.mjs`

- [ ] **Step 1: Add failing variant tests**

Create `recall-marketing/scripts/ugc-engine/__tests__/variants.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { buildVariants } from "../generate-variants.mjs";

const campaign = {
  id: "exam-panic-20260505",
  angleId: "exam-panic",
  name: "Exam Panic 2026-05-05",
  date: "2026-05-05",
  variantCount: 4,
  mode: "preview-only",
  budgetUsd: 0,
  proofFeatures: ["today-plan", "revision-checkbox"],
  cta: "Try Recall",
};

const angle = {
  id: "exam-panic",
  name: "Exam Panic",
  pain: "Exams are close and the student does not know what to revise today.",
  audience: "Students",
  promise: "Recall turns revision chaos into today's focused tasks.",
  proofFeatures: ["today-plan", "revision-checkbox"],
  emotionalArc: ["skeptical", "surprised", "relieved"],
  objection: "Another planner will become more admin.",
  cta: "Try Recall",
};

const assets = [
  {
    id: "calendar-strip",
    type: "screenRecording",
    features: ["today-plan"],
    angles: ["exam-panic"],
    durationMs: 5000,
    firstMeaningfulFrameMs: 400,
    quality: "candidate",
  },
];

const avatars = [
  {
    id: "manual-student-01",
    provider: "manual",
    displayName: "Manual Student Clip",
    style: "student selfie",
    defaultClipAssetId: "manual-creator-fixture",
    allowedUsage: "local-development",
    status: "active",
  },
];

test("buildVariants creates requested count with creative ids", () => {
  const variants = buildVariants({ campaign, angle, assets, avatars });

  assert.equal(variants.length, 4);
  assert.equal(
    variants[0].creativeId,
    "recall_exam-panic_h01_p01_t01_20260505_v01",
  );
  assert.equal(variants[0].media.appProofAssetIds[0], "calendar-strip");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
cd recall-marketing
node --test scripts/ugc-engine/__tests__/variants.test.mjs
```

Expected: FAIL with missing `generate-variants.mjs`.

- [ ] **Step 3: Implement variant generator**

Create `recall-marketing/scripts/ugc-engine/generate-variants.mjs`:

```js
#!/usr/bin/env node
import fs from "node:fs";
import { creativePath } from "./lib/paths.mjs";
import { readJson, writeJson } from "./lib/json-file.mjs";
import { buildCreativeId } from "./lib/creative-id.mjs";
import { pickAppProofAssets } from "./lib/assets.mjs";
import {
  angleSchema,
  assetSchema,
  avatarSchema,
  campaignSchema,
  variantsFileSchema,
} from "./lib/schemas.mjs";

const hookTemplates = [
  "I thought this was just another revision app, but I wanted to see if it could actually tell me what to study today.",
  "I kept opening my revision folder and closing it again because I had no idea where to start.",
  "Everyone says to make a revision plan, but mine always turned into a guilt list.",
  "I was revising for hours and still picking the wrong chapters.",
  "I tried Recall because exam week was close and my study plan was basically panic.",
];

const reactionTemplates = [
  "It pulled my subjects into one plan and showed me the next thing to revise.",
  "The useful part is that it makes the next task obvious instead of making me decide again.",
  "It shows what is due today, so I can stop rearranging my timetable and start studying.",
];

const verdictTemplates = [
  "If revision feels messy, this is actually worth trying.",
  "It feels like the app is removing the guessing part, which is exactly what I needed.",
  "I would use this before exams just to know what to do next.",
];

const personas = [
  { id: "p01", description: "skeptical but warm student" },
  { id: "p02", description: "tired exam-season student" },
];

const templates = [
  { id: "t01", name: "CreatorPhoneOverlay" },
  { id: "t02", name: "AvatarBubbleOverApp" },
];

const captionStyles = ["roundedTextbox", "nativePlain", "kineticHighlight"];

function nowIso() {
  return new Date().toISOString();
}

export function buildVariants({ campaign, angle, assets, avatars }) {
  const activeAvatar = avatars.find((avatar) => avatar.status === "active");
  if (!activeAvatar) {
    throw new Error("No active avatar in avatars.json");
  }
  const proofAssets = pickAppProofAssets(assets, {
    angleId: angle.id,
    proofFeatures: campaign.proofFeatures,
    count: 1,
  });

  const variants = [];
  for (let index = 0; index < campaign.variantCount; index += 1) {
    const hookIndex = (index % hookTemplates.length) + 1;
    const personaIndex = (index % personas.length) + 1;
    const templateIndex = (index % templates.length) + 1;
    const timestamp = nowIso();
    variants.push({
      creativeId: buildCreativeId({
        angleId: angle.id,
        hookIndex,
        personaIndex,
        templateIndex,
        date: campaign.date,
        variantIndex: index + 1,
      }),
      campaignId: campaign.id,
      angleId: angle.id,
      hookId: `h${String(hookIndex).padStart(2, "0")}`,
      personaId: personas[personaIndex - 1].id,
      templateId: templates[templateIndex - 1].id,
      status: "draft",
      script: {
        hook: hookTemplates[hookIndex - 1],
        reaction: reactionTemplates[index % reactionTemplates.length],
        verdict: verdictTemplates[index % verdictTemplates.length],
        cta: campaign.cta,
      },
      media: {
        avatarAssetId: activeAvatar.defaultClipAssetId,
        appProofAssetIds: proofAssets.map((asset) => asset.id),
      },
      captions: {
        style: captionStyles[index % captionStyles.length],
      },
      artifacts: {},
      timestamps: {
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });
  }
  return variants;
}

function parseArgs(argv) {
  const args = { campaignFile: null };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--campaign-file") args.campaignFile = argv[++i];
  }
  return args;
}

export function generateVariants({ campaignFile }) {
  if (!campaignFile) {
    throw new Error("Pass --campaign-file creative/campaigns/<id>.json");
  }
  const campaign = campaignSchema.parse(readJson(campaignFile));
  const angles = readJson(creativePath("angles.json")).map((angle) =>
    angleSchema.parse(angle),
  );
  const angle = angles.find((candidate) => candidate.id === campaign.angleId);
  if (!angle) {
    throw new Error(`No angle with id ${campaign.angleId}`);
  }
  const assets = readJson(creativePath("assets.json")).map((asset) =>
    assetSchema.parse(asset),
  );
  const avatars = readJson(creativePath("avatars.json")).map((avatar) =>
    avatarSchema.parse(avatar),
  );
  const variants = buildVariants({ campaign, angle, assets, avatars });
  const data = variantsFileSchema.parse({ campaign, variants });
  const outFile = creativePath("variants", `${campaign.id}.json`);
  writeJson(outFile, data);
  return { outFile, data };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv);
  const { outFile, data } = generateVariants({
    campaignFile: fs.existsSync(args.campaignFile)
      ? args.campaignFile
      : creativePath("campaigns", args.campaignFile),
  });
  console.log(`Wrote ${outFile}`);
  console.log(`Variants: ${data.variants.length}`);
}
```

- [ ] **Step 4: Run variant tests**

Run:

```bash
cd recall-marketing
npm test -- scripts/ugc-engine/__tests__/variants.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Generate real variants**

Run:

```bash
cd recall-marketing
npm run ugc:generate -- --campaign-file creative/campaigns/exam-panic-20260505.json
```

Expected:

- Creates `creative/variants/exam-panic-20260505.json`
- Prints `Variants: 20`

- [ ] **Step 6: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/generate-variants.mjs recall-marketing/scripts/ugc-engine/__tests__/variants.test.mjs recall-marketing/creative/variants/exam-panic-20260505.json
git commit -m "feat(ugc): generate campaign variants"
```

---

## Milestone 3: Manual Media And Remotion Preview Rendering

### Task 7: Add Manual Provider And Job State Helpers

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/lib/job-state.mjs`
- Create: `recall-marketing/scripts/ugc-engine/providers/manual-avatar.mjs`
- Create: `recall-marketing/scripts/ugc-engine/providers/manual-voice.mjs`

- [ ] **Step 1: Implement job state helper**

Create `recall-marketing/scripts/ugc-engine/lib/job-state.mjs`:

```js
import path from "node:path";
import { outPath } from "./paths.mjs";

export function artifactPaths(creativeId) {
  return {
    previewVideoPath: outPath("previews", `${creativeId}.mp4`),
    thumbnailPath: outPath("thumbnails", `${creativeId}.jpg`),
    captionsPath: outPath("captions", `${creativeId}.json`),
    qcReportPath: outPath("qc", `${creativeId}.json`),
  };
}

export function withStatus(variant, status, artifacts = {}) {
  return {
    ...variant,
    status,
    artifacts: {
      ...(variant.artifacts ?? {}),
      ...artifacts,
    },
    timestamps: {
      ...variant.timestamps,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function ensureParentDir(filePath, fs) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}
```

- [ ] **Step 2: Implement manual avatar adapter**

Create `recall-marketing/scripts/ugc-engine/providers/manual-avatar.mjs`:

```js
import fs from "node:fs";
import { findAssetById } from "../lib/assets.mjs";
import { resolveMarketingPath } from "../lib/paths.mjs";

export function resolveManualAvatarClip({ assets, variant }) {
  const asset = findAssetById(assets, variant.media.avatarAssetId);
  const absPath = resolveMarketingPath(asset.file);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Manual avatar clip missing for ${variant.creativeId}: ${absPath}`);
  }
  return {
    provider: "manual",
    model: "uploaded-video",
    videoPath: absPath,
    durationMs: asset.durationMs,
    asset,
  };
}
```

- [ ] **Step 3: Implement manual voice adapter**

Create `recall-marketing/scripts/ugc-engine/providers/manual-voice.mjs`:

```js
export function buildCaptionsOnlyVoiceTrack({ variant }) {
  const text = [
    variant.script.hook,
    variant.script.reaction,
    variant.script.verdict,
    variant.script.cta,
  ].join(" ");
  return {
    provider: "manual",
    model: "captions-only",
    text,
    audioPath: null,
    durationMs: 15000,
  };
}
```

- [ ] **Step 4: Smoke test manual avatar resolution**

Run:

```bash
cd recall-marketing
node -e "import('./scripts/ugc-engine/providers/manual-avatar.mjs').then(async ({resolveManualAvatarClip}) => { const fs = await import('node:fs'); const data = JSON.parse(fs.readFileSync('creative/variants/exam-panic-20260505.json','utf8')); const assets = JSON.parse(fs.readFileSync('creative/assets.json','utf8')); console.log(resolveManualAvatarClip({assets, variant:data.variants[0]}).provider); })"
```

Expected: prints `manual`. If the fixture video is missing, copy any local MP4 into `recall-marketing/scripts/nekta-batch/ai-broll/hooks/hook-the-2am-cycle.mp4` and rerun.

- [ ] **Step 5: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/lib/job-state.mjs recall-marketing/scripts/ugc-engine/providers
git commit -m "feat(ugc): add manual media providers"
```

### Task 8: Add UGC Engine Remotion Composition

**Files:**
- Create: `recall-marketing/src/templates/UgcEngineVideo.tsx`
- Modify: `recall-marketing/src/Root.tsx`

- [ ] **Step 1: Create data-driven composition**

Create `recall-marketing/src/templates/UgcEngineVideo.tsx`:

```tsx
import React from "react";
import {
  AbsoluteFill,
  Composition,
  OffthreadVideo,
  Sequence,
} from "remotion";

const FPS = 30;

type CaptionGroup = {
  text: string;
  startMs: number;
  endMs: number;
};

type UgcEngineProps = {
  creativeId: string;
  templateId: "t01" | "t02" | "t03" | "t04";
  avatarVideoUrl: string;
  appProofVideoUrls: string[];
  captions: CaptionGroup[];
  cta: string;
};

function frame(ms: number) {
  return Math.round((ms / 1000) * FPS);
}

const Caption: React.FC<{ group: CaptionGroup }> = ({ group }) => (
  <Sequence from={frame(group.startMs)} durationInFrames={Math.max(1, frame(group.endMs - group.startMs))}>
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        padding: "0 52px 260px",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: "92%",
          background: "white",
          color: "#111",
          borderRadius: 30,
          padding: "22px 38px",
          fontSize: 38,
          fontWeight: 850,
          lineHeight: 1.18,
          textAlign: "center",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
          boxShadow: "0 16px 56px rgba(0,0,0,0.24)",
        }}
      >
        {group.text}
      </div>
    </AbsoluteFill>
  </Sequence>
);

const PhoneOverlay: React.FC<{ src: string }> = ({ src }) => (
  <div
    style={{
      position: "absolute",
      right: 54,
      bottom: 310,
      width: 330,
      height: 714,
      borderRadius: 44,
      background: "#05070A",
      padding: 10,
      boxShadow: "0 32px 90px rgba(0,0,0,0.45)",
      overflow: "hidden",
    }}
  >
    <div style={{ width: "100%", height: "100%", borderRadius: 34, overflow: "hidden" }}>
      <OffthreadVideo src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </div>
  </div>
);

const AvatarBubble: React.FC<{ src: string }> = ({ src }) => (
  <div
    style={{
      position: "absolute",
      right: 42,
      top: 116,
      width: 286,
      height: 286,
      borderRadius: 999,
      overflow: "hidden",
      border: "6px solid rgba(255,255,255,0.92)",
      boxShadow: "0 22px 70px rgba(0,0,0,0.35)",
    }}
  >
    <OffthreadVideo src={src} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  </div>
);

export const UgcEngineVideo: React.FC<UgcEngineProps> = ({
  creativeId,
  templateId,
  avatarVideoUrl,
  appProofVideoUrls,
  captions,
  cta,
}) => {
  const firstApp = appProofVideoUrls[0];
  const showAppBackground = templateId === "t02" && firstApp;
  return (
    <AbsoluteFill style={{ background: "#0B0E14" }}>
      {showAppBackground ? (
        <OffthreadVideo
          src={firstApp}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : avatarVideoUrl ? (
        <OffthreadVideo
          src={avatarVideoUrl}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: 44,
            fontFamily: "ui-sans-serif, system-ui",
          }}
        >
          Recall UGC Preview
        </AbsoluteFill>
      )}
      {templateId === "t01" && firstApp ? <PhoneOverlay src={firstApp} /> : null}
      {templateId === "t02" ? <AvatarBubble src={avatarVideoUrl} /> : null}
      {captions.map((group, index) => (
        <Caption key={`${group.startMs}-${index}`} group={group} />
      ))}
      <div
        style={{
          position: "absolute",
          left: 34,
          top: 34,
          color: "rgba(255,255,255,0.35)",
          fontSize: 18,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        {creativeId}
      </div>
      <div
        style={{
          position: "absolute",
          left: 54,
          right: 54,
          bottom: 70,
          color: "white",
          fontSize: 34,
          fontWeight: 900,
          textAlign: "center",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
          textShadow: "0 12px 38px rgba(0,0,0,0.55)",
        }}
      >
        {cta}
      </div>
    </AbsoluteFill>
  );
};

export const UgcEngineVideoComposition: React.FC = () => (
  <Composition
    id="UgcEngineVideo"
    component={UgcEngineVideo}
    defaultProps={{
      creativeId: "recall_preview",
      templateId: "t01",
      avatarVideoUrl: "",
      appProofVideoUrls: [],
      captions: [],
      cta: "Try Recall",
    }}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={15 * FPS}
  />
);
```

- [ ] **Step 2: Register composition**

Modify `recall-marketing/src/Root.tsx` imports:

```tsx
import { UgcEngineVideoComposition } from "./templates/UgcEngineVideo";
```

Add inside the exported root component alongside existing compositions:

```tsx
<UgcEngineVideoComposition />
```

If `Root.tsx` currently exports compositions inline, add the new component at the same level as `UgcAvatarHookVideoComposition`.

- [ ] **Step 3: Run TypeScript**

Run:

```bash
cd recall-marketing
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 4: Build bundle**

Run:

```bash
cd recall-marketing
npm run bundle:ugc
```

Expected: Remotion bundle succeeds and includes `UgcEngineVideo`.

- [ ] **Step 5: Commit**

```bash
git add recall-marketing/src/templates/UgcEngineVideo.tsx recall-marketing/src/Root.tsx
git commit -m "feat(ugc): add engine Remotion composition"
```

### Task 9: Add Preview Renderer

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/render-previews.mjs`

- [ ] **Step 1: Implement preview renderer**

Create `recall-marketing/scripts/ugc-engine/render-previews.mjs`:

```js
#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { creativePath, outPath, resolveMarketingPath, RECALL_MARKETING_ROOT } from "./lib/paths.mjs";
import { readJson, writeJson } from "./lib/json-file.mjs";
import { transcriptToWords, groupWordsIntoCaptions } from "./lib/captions.mjs";
import { findAssetById } from "./lib/assets.mjs";
import { artifactPaths, ensureParentDir, withStatus } from "./lib/job-state.mjs";
import { variantsFileSchema, assetSchema } from "./lib/schemas.mjs";

const BUNDLE_PATH = path.join(RECALL_MARKETING_ROOT, "out", "ugc-bundle");

function parseArgs(argv) {
  const args = { variantsFile: null, limit: 1 };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--variants-file") args.variantsFile = argv[++i];
    else if (argv[i] === "--limit") args.limit = Number(argv[++i]);
  }
  return args;
}

function createMediaServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? "", "http://localhost");
      const filePath = url.searchParams.get("path");
      if (!filePath || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Access-Control-Allow-Origin": "*" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
    server.on("error", reject);
  });
}

function fileUrl(port, absPath) {
  return `http://127.0.0.1:${port}/?path=${encodeURIComponent(absPath)}`;
}

function buildCaptions(variant) {
  const text = [
    variant.script.hook,
    variant.script.reaction,
    variant.script.verdict,
    variant.script.cta,
  ].join(" ");
  const words = transcriptToWords(text, { startMs: 0, durationMs: 15000 });
  return groupWordsIntoCaptions(words, { maxWords: 6 });
}

async function renderVariant({ variant, assets, port }) {
  const avatarAsset = findAssetById(assets, variant.media.avatarAssetId);
  const appAssets = variant.media.appProofAssetIds.map((id) => findAssetById(assets, id));
  const avatarPath = resolveMarketingPath(avatarAsset.file);
  const appPaths = appAssets.map((asset) => resolveMarketingPath(asset.file));
  if (!fs.existsSync(avatarPath)) {
    throw new Error(`Missing avatar media: ${avatarPath}`);
  }
  for (const appPath of appPaths) {
    if (!fs.existsSync(appPath)) {
      throw new Error(`Missing app proof media: ${appPath}`);
    }
  }
  const artifacts = artifactPaths(variant.creativeId);
  ensureParentDir(artifacts.previewVideoPath, fs);
  ensureParentDir(artifacts.captionsPath, fs);
  const captions = buildCaptions(variant);
  writeJson(artifacts.captionsPath, captions);
  const inputProps = {
    creativeId: variant.creativeId,
    templateId: variant.templateId,
    avatarVideoUrl: fileUrl(port, avatarPath),
    appProofVideoUrls: appPaths.map((appPath) => fileUrl(port, appPath)),
    captions,
    cta: variant.script.cta,
  };
  const composition = await selectComposition({
    serveUrl: BUNDLE_PATH,
    id: "UgcEngineVideo",
    inputProps,
  });
  await renderMedia({
    composition,
    serveUrl: BUNDLE_PATH,
    codec: "h264",
    outputLocation: artifacts.previewVideoPath,
    inputProps,
    chromiumOptions: {
      gl: "angle",
    },
  });
  return withStatus(variant, "preview-rendered", {
    previewVideoPath: path.relative(RECALL_MARKETING_ROOT, artifacts.previewVideoPath),
    captionsPath: path.relative(RECALL_MARKETING_ROOT, artifacts.captionsPath),
  });
}

export async function renderPreviews({ variantsFile, limit }) {
  const data = variantsFileSchema.parse(readJson(variantsFile));
  const assets = readJson(creativePath("assets.json")).map((asset) => assetSchema.parse(asset));
  const { server, port } = await createMediaServer();
  try {
    const rendered = [];
    for (const variant of data.variants.slice(0, limit)) {
      rendered.push(await renderVariant({ variant, assets, port }));
    }
    const updated = {
      ...data,
      variants: [...rendered, ...data.variants.slice(rendered.length)],
    };
    writeJson(variantsFile, updated);
    return updated;
  } finally {
    server.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv);
  if (!args.variantsFile) {
    throw new Error("Pass --variants-file creative/variants/<campaign>.json");
  }
  const variantsFile = fs.existsSync(args.variantsFile)
    ? args.variantsFile
    : creativePath("variants", args.variantsFile);
  const updated = await renderPreviews({
    variantsFile,
    limit: args.limit,
  });
  console.log(`Rendered previews: ${updated.variants.filter((variant) => variant.status === "preview-rendered").length}`);
}
```

- [ ] **Step 2: Build Remotion bundle**

Run:

```bash
cd recall-marketing
npm run bundle:ugc
```

Expected: PASS.

- [ ] **Step 3: Render one preview**

Run:

```bash
cd recall-marketing
npm run ugc:preview -- --variants-file creative/variants/exam-panic-20260505.json --limit 1
```

Expected:

- Creates `out/ugc-engine/previews/<creativeId>.mp4`
- Creates `out/ugc-engine/captions/<creativeId>.json`
- Updates first variant status to `preview-rendered`

- [ ] **Step 4: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/render-previews.mjs recall-marketing/creative/variants/exam-panic-20260505.json
git commit -m "feat(ugc): render preview videos"
```

---

## Milestone 4: Quality Control And Review

### Task 10: Add ffprobe QC

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/lib/ffprobe.mjs`
- Create: `recall-marketing/scripts/ugc-engine/qc-video.mjs`

- [ ] **Step 1: Implement ffprobe helper**

Create `recall-marketing/scripts/ugc-engine/lib/ffprobe.mjs`:

```js
import { spawnSync } from "node:child_process";

export function probeVideo(filePath) {
  const result = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_streams",
      "-show_format",
      filePath,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`ffprobe failed for ${filePath}: ${result.stderr}`);
  }
  return JSON.parse(result.stdout);
}

export function summarizeProbe(probe) {
  const video = probe.streams.find((stream) => stream.codec_type === "video");
  const audio = probe.streams.find((stream) => stream.codec_type === "audio");
  return {
    width: Number(video?.width ?? 0),
    height: Number(video?.height ?? 0),
    hasAudio: Boolean(audio),
    durationSeconds: Number(probe.format?.duration ?? 0),
  };
}
```

- [ ] **Step 2: Implement QC script**

Create `recall-marketing/scripts/ugc-engine/qc-video.mjs`:

```js
#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { creativePath, resolveMarketingPath, RECALL_MARKETING_ROOT } from "./lib/paths.mjs";
import { readJson, writeJson } from "./lib/json-file.mjs";
import { probeVideo, summarizeProbe } from "./lib/ffprobe.mjs";
import { artifactPaths, withStatus } from "./lib/job-state.mjs";
import { variantsFileSchema } from "./lib/schemas.mjs";

function parseArgs(argv) {
  const args = { variantsFile: null };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--variants-file") args.variantsFile = argv[++i];
  }
  return args;
}

function checkSummary(summary) {
  const failures = [];
  if (summary.width !== 1080) failures.push(`width ${summary.width} is not 1080`);
  if (summary.height !== 1920) failures.push(`height ${summary.height} is not 1920`);
  if (summary.durationSeconds < 14 || summary.durationSeconds > 18) {
    failures.push(`duration ${summary.durationSeconds.toFixed(2)}s is outside 14-18s`);
  }
  return failures;
}

export function qcVariant(variant) {
  const previewPath = variant.artifacts?.previewVideoPath;
  if (!previewPath) {
    return { passed: false, failures: ["previewVideoPath is missing"], summary: null };
  }
  const absPath = resolveMarketingPath(previewPath);
  if (!fs.existsSync(absPath)) {
    return { passed: false, failures: [`preview video missing: ${absPath}`], summary: null };
  }
  const summary = summarizeProbe(probeVideo(absPath));
  const failures = checkSummary(summary);
  const captionsPath = variant.artifacts?.captionsPath
    ? resolveMarketingPath(variant.artifacts.captionsPath)
    : null;
  if (!captionsPath || !fs.existsSync(captionsPath)) {
    failures.push("captions file is missing");
  }
  return { passed: failures.length === 0, failures, summary };
}

export function qcVariantsFile(variantsFile) {
  const data = variantsFileSchema.parse(readJson(variantsFile));
  const updatedVariants = data.variants.map((variant) => {
    if (!["preview-rendered", "qc-failed", "qc-passed"].includes(variant.status)) {
      return variant;
    }
    const report = qcVariant(variant);
    const artifacts = artifactPaths(variant.creativeId);
    fs.mkdirSync(path.dirname(artifacts.qcReportPath), { recursive: true });
    writeJson(artifacts.qcReportPath, report);
    return withStatus(variant, report.passed ? "qc-passed" : "qc-failed", {
      qcReportPath: path.relative(RECALL_MARKETING_ROOT, artifacts.qcReportPath),
    });
  });
  const updated = { ...data, variants: updatedVariants };
  writeJson(variantsFile, updated);
  return updated;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv);
  if (!args.variantsFile) {
    throw new Error("Pass --variants-file creative/variants/<campaign>.json");
  }
  const variantsFile = fs.existsSync(args.variantsFile)
    ? args.variantsFile
    : creativePath("variants", args.variantsFile);
  const updated = qcVariantsFile(variantsFile);
  const passed = updated.variants.filter((variant) => variant.status === "qc-passed").length;
  const failed = updated.variants.filter((variant) => variant.status === "qc-failed").length;
  console.log(`QC passed: ${passed}; failed: ${failed}`);
}
```

- [ ] **Step 3: Run QC**

Run:

```bash
cd recall-marketing
npm run ugc:qc -- --variants-file creative/variants/exam-panic-20260505.json
```

Expected:

- Creates `out/ugc-engine/qc/<creativeId>.json`
- Updates rendered variant to `qc-passed` or `qc-failed`
- If it fails because the rendered media has no audio in manual captions-only mode, keep the failure and note that audio generation is a follow-up task before final publishing.

- [ ] **Step 4: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/lib/ffprobe.mjs recall-marketing/scripts/ugc-engine/qc-video.mjs recall-marketing/creative/variants/exam-panic-20260505.json
git commit -m "feat(ugc): add preview quality checks"
```

### Task 11: Add Autonomous Runner

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs`

- [ ] **Step 1: Implement runner**

Create `recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs`:

```js
#!/usr/bin/env node
import { creativePath } from "./lib/paths.mjs";
import { planCampaign } from "./plan-campaign.mjs";
import { generateVariants } from "./generate-variants.mjs";
import { renderPreviews } from "./render-previews.mjs";
import { qcVariantsFile } from "./qc-video.mjs";

function parseArgs(argv) {
  const args = {
    campaign: "exam-panic",
    variants: 20,
    mode: "preview-only",
    budgetUsd: 0,
    date: new Date().toISOString().slice(0, 10),
    previewLimit: 1,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--campaign") args.campaign = argv[++i];
    else if (argv[i] === "--variants") args.variants = Number(argv[++i]);
    else if (argv[i] === "--mode") args.mode = argv[++i];
    else if (argv[i] === "--budget-usd") args.budgetUsd = Number(argv[++i]);
    else if (argv[i] === "--date") args.date = argv[++i];
    else if (argv[i] === "--preview-limit") args.previewLimit = Number(argv[++i]);
  }
  return args;
}

export async function runAutonomousCampaign(args) {
  const planned = planCampaign(args);
  const generated = generateVariants({ campaignFile: planned.outFile });
  if (args.mode === "plan-only") {
    return { campaignFile: planned.outFile, variantsFile: generated.outFile };
  }
  const rendered = await renderPreviews({
    variantsFile: generated.outFile,
    limit: args.previewLimit,
  });
  const checked = qcVariantsFile(generated.outFile);
  return {
    campaignFile: planned.outFile,
    variantsFile: generated.outFile,
    rendered: rendered.variants.filter((variant) => variant.status === "preview-rendered").length,
    qcPassed: checked.variants.filter((variant) => variant.status === "qc-passed").length,
    qcFailed: checked.variants.filter((variant) => variant.status === "qc-failed").length,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await runAutonomousCampaign(parseArgs(process.argv));
  console.log(JSON.stringify(result, null, 2));
  console.log(`Variants file: ${creativePath("variants", `${parseArgs(process.argv).campaign}-${parseArgs(process.argv).date.replace(/-/g, "")}.json`)}`);
}
```

- [ ] **Step 2: Run autonomous preview flow**

Run:

```bash
cd recall-marketing
npm run ugc:auto -- --campaign exam-panic --variants 20 --mode preview-only --budget-usd 0 --date 2026-05-05 --preview-limit 1
```

Expected:

- Writes campaign file
- Writes variants file
- Renders one preview
- Runs QC
- Prints JSON summary

- [ ] **Step 3: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/run-autonomous-campaign.mjs recall-marketing/creative/campaigns recall-marketing/creative/variants
git commit -m "feat(ugc): add autonomous preview runner"
```

---

## Milestone 5: Metrics And Learning Loop

### Task 12: Add CSV Metrics Import

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/import-metrics.mjs`

- [ ] **Step 1: Implement metrics importer**

Create `recall-marketing/scripts/ugc-engine/import-metrics.mjs`:

```js
#!/usr/bin/env node
import fs from "node:fs";
import { creativePath } from "./lib/paths.mjs";

const header = [
  "creativeId",
  "platform",
  "spendUsd",
  "impressions",
  "views2s",
  "views6s",
  "watch50",
  "clicks",
  "installs",
  "firstSubjectCreated",
  "firstRevisionCompleted",
  "notes",
];

function parseArgs(argv) {
  const args = { input: null };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--input") args.input = argv[++i];
  }
  return args;
}

function parseCsv(text) {
  const rows = text.trim().split(/\r?\n/);
  const columns = rows.shift().split(",");
  return rows.map((row) => {
    const values = row.split(",");
    return Object.fromEntries(columns.map((column, index) => [column, values[index] ?? ""]));
  });
}

function normalize(row) {
  return header.map((column) => row[column] ?? "").join(",");
}

export function importMetrics({ input, output = creativePath("results", "creative-results.csv") }) {
  const rows = parseCsv(fs.readFileSync(input, "utf8"));
  const existing = fs.existsSync(output)
    ? fs.readFileSync(output, "utf8").trim().split(/\r?\n/).filter(Boolean)
    : [header.join(",")];
  const next = [...existing, ...rows.map(normalize)];
  fs.writeFileSync(output, `${next.join("\n")}\n`);
  return rows.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv);
  if (!args.input) {
    throw new Error("Pass --input path/to/platform-export.csv");
  }
  const count = importMetrics(args);
  console.log(`Imported ${count} metrics rows`);
}
```

- [ ] **Step 2: Create temporary sample metrics file**

Run:

```bash
cd recall-marketing
printf 'creativeId,platform,spendUsd,impressions,views2s,views6s,watch50,clicks,installs,firstSubjectCreated,firstRevisionCompleted,notes\nrecall_exam-panic_h01_p01_t01_20260505_v01,tiktok,0,100,45,20,12,3,1,1,0,smoke\n' > /tmp/recall-ugc-metrics.csv
```

- [ ] **Step 3: Import metrics**

Run:

```bash
cd recall-marketing
npm run ugc:metrics -- --input /tmp/recall-ugc-metrics.csv
```

Expected: prints `Imported 1 metrics rows` and appends the row to `creative/results/creative-results.csv`.

- [ ] **Step 4: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/import-metrics.mjs recall-marketing/creative/results/creative-results.csv
git commit -m "feat(ugc): import creative metrics"
```

---

## Milestone 6: Provider Extensions

### Task 13: Extract Together Video Provider

**Files:**
- Create: `recall-marketing/scripts/ugc-engine/providers/together-video.mjs`
- Modify: `recall-marketing/scripts/nekta-batch/generate-ai-broll.mjs`

- [ ] **Step 1: Create Together provider module**

Create `recall-marketing/scripts/ugc-engine/providers/together-video.mjs` by extracting the reusable API functions from `scripts/nekta-batch/generate-ai-broll.mjs`:

```js
export const TOGETHER_VIDEOS_URL = "https://api.together.ai/v2/videos";

export function buildTogetherVideoPayload({ model, prompt, options = {} }) {
  const isWan = model.startsWith("Wan-AI/");
  const base = isWan
    ? {
        model,
        prompt,
        resolution: options.resolution ?? "720P",
        ratio: options.ratio ?? "9:16",
        seconds: String(options.seconds ?? 5),
        generate_audio: false,
      }
    : {
        model,
        prompt,
        width: Number(options.width ?? 1080),
        height: Number(options.height ?? 1920),
      };
  return { ...base, ...(options.extra ?? {}) };
}

export async function createTogetherVideoJob({ apiKey, payload }) {
  const response = await fetch(TOGETHER_VIDEOS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Together create video failed ${response.status}: ${text}`);
  }
  return JSON.parse(text);
}

export async function retrieveTogetherVideoJob({ apiKey, jobId }) {
  const response = await fetch(`${TOGETHER_VIDEOS_URL}/${jobId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Together retrieve video failed ${response.status}: ${text}`);
  }
  return JSON.parse(text);
}

export async function pollTogetherVideoJob({
  apiKey,
  jobId,
  pollMs = 10000,
  maxPolls = 120,
}) {
  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    const job = await retrieveTogetherVideoJob({ apiKey, jobId });
    if (job.status === "completed") return job;
    if (job.status === "failed" || job.status === "cancelled") {
      throw new Error(`Together video ${job.status}: ${JSON.stringify(job.error ?? job)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  throw new Error(`Together video ${jobId} did not complete after ${maxPolls} polls`);
}
```

- [ ] **Step 2: Update old b-roll script to import provider**

Modify `recall-marketing/scripts/nekta-batch/generate-ai-broll.mjs`:

- Replace local `TOGETHER_VIDEOS`, `buildCreatePayload`, `togetherCreateVideo`, `togetherRetrieveVideo`, and `pollUntilComplete` with imports from `../ugc-engine/providers/together-video.mjs`.
- Keep CLI behavior unchanged.
- Keep output path behavior unchanged.

Expected adapted call in `generateForTogether`:

```js
const payload = buildTogetherVideoPayload({
  model,
  prompt,
  options: {
    resolution: process.env.TOGETHER_VIDEO_RESOLUTION || "720P",
    ratio: process.env.TOGETHER_VIDEO_RATIO || "9:16",
    seconds: process.env.TOGETHER_VIDEO_SECONDS || 5,
    width: process.env.TOGETHER_VIDEO_WIDTH || 1080,
    height: process.env.TOGETHER_VIDEO_HEIGHT || 1920,
    extra: videoSpec.hook?.togetherVideoOptions ?? {},
  },
});
const created = await createTogetherVideoJob({ apiKey, payload });
const done = await pollTogetherVideoJob({
  apiKey,
  jobId: created.id,
  pollMs: Number(process.env.TOGETHER_POLL_MS) || 10000,
  maxPolls: Number(process.env.TOGETHER_POLL_MAX) || 120,
});
```

- [ ] **Step 3: Run syntax checks**

Run:

```bash
cd recall-marketing
node --check scripts/ugc-engine/providers/together-video.mjs
node --check scripts/nekta-batch/generate-ai-broll.mjs
```

Expected: both pass.

- [ ] **Step 4: Run dry run**

Run:

```bash
cd recall-marketing
npm run ugc:generate-ai-broll -- --id 1 --dry-run
```

Expected: existing dry-run output still prints video/model/out/prompt and does not call the API.

- [ ] **Step 5: Commit**

```bash
git add recall-marketing/scripts/ugc-engine/providers/together-video.mjs recall-marketing/scripts/nekta-batch/generate-ai-broll.mjs
git commit -m "feat(ugc): extract Together video provider"
```

---

## Final Verification

- [ ] **Step 1: Run unit tests**

```bash
cd recall-marketing
npm test
```

Expected: all `scripts/ugc-engine/__tests__/*.test.mjs` pass.

- [ ] **Step 2: Run TypeScript and ESLint**

```bash
cd recall-marketing
npm run lint
```

Expected: pass. If unrelated pre-existing files fail, record the exact error in the implementation summary and verify new files with `node --test` plus `node --check`.

- [ ] **Step 3: Run autonomous smoke flow**

```bash
cd recall-marketing
npm run bundle:ugc
npm run ugc:auto -- --campaign exam-panic --variants 20 --mode preview-only --budget-usd 0 --date 2026-05-05 --preview-limit 1
```

Expected:

- Campaign JSON exists.
- Variants JSON exists with 20 variants.
- One preview MP4 exists under `out/ugc-engine/previews/`.
- One captions JSON exists under `out/ugc-engine/captions/`.
- One QC report exists under `out/ugc-engine/qc/`.

- [ ] **Step 4: Confirm git state**

```bash
git status --short
```

Expected: only intentionally generated output files are untracked; source/docs changes are committed task-by-task.

---

## Self-Review Checklist

- Spec coverage:
  - Creative JSON foundation: Tasks 1-3.
  - Provider-swappable architecture: Tasks 7 and 13.
  - Free/manual first: Tasks 1, 7, 9, 10, 11.
  - Remotion templates and preview rendering: Tasks 8-9.
  - Captions: Task 4 and Task 9.
  - QC: Task 10.
  - Metrics: Task 12.
  - Paid provider APIs: intentionally deferred behind adapters until manual pipeline works.

- Empty-detail scan:
  - This plan contains no unfinished markers or unresolved implementation gaps.

- Type consistency:
  - `creativeId`, `campaignId`, `angleId`, `templateId`, `variant.status`, and artifact fields match across schemas, generator, renderer, QC, and tests.
