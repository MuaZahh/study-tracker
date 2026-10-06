# Recall AI UGC Growth Pipeline — Design Spec

**Date:** 2026-05-05  
**Scope:** Growth and production pipeline for high-quality AI-assisted UGC videos for Recall.  
**Goal:** Turn Recall marketing from one-off generated videos into a repeatable creative system that produces, tests, learns, and promotes winners.

---

## Diagnosis

The current `recall-marketing/scripts/nekta-batch` pipeline has the right core pieces:

- Structured story rows in `videos.json`
- Remotion assembly via `UgcAvatarHookVideo`
- Real app screen recordings as proof
- TTS, Whisper captions, music, end card, and Buffer queueing
- Optional Together AI hook background generation

The gap is that AI UGC is currently mostly treated as **hook media replacement**. A better system separates strategy, creator/a-roll, app proof, editing, QC, distribution, and metrics. The pipeline should not optimize for “make more videos”; it should optimize for **make more testable pain-angle variants with app proof early and learn which ones actually acquire students**.

---

## Recommended Pipeline

### 1. Angle Bank

Create a source-of-truth `angles.json` or `campaigns.json`.

Each angle should include:

- Student pain
- Target audience
- Promise
- Proof feature
- Objection
- App demo clips
- Store page / CTA mapping

Example:

```json
{
  "id": "exam-panic",
  "pain": "I know exams are close but I do not know what to revise today.",
  "audience": "GCSE/A-level students",
  "promise": "Recall turns revision chaos into today's tasks.",
  "proof": ["calendar-strip", "revision-checkbox", "chapter-confidence"],
  "objection": "Another planner will just become more admin.",
  "cta": "Search Recall on the App Store"
}
```

### 2. Script Variant Generator

Generate variants from the angle bank, not by hand-editing `videos.json`.

For each angle:

- 5 hook lines
- 2 creator personas
- 2 demo pairings
- 2 CTA phrasings

Output should still compile down to `videos.json`, but `videos.json` should become a build artifact rather than the strategy source.

### 3. Creator / A-Roll Layer

Use a ladder instead of one provider for everything:

| Stage | Best tool type | Use |
|-------|----------------|-----|
| Cheap exploration | Stock UGC hooks / existing Nekta hooks | Test copy and demo pairings fast |
| AI graduation | Arcads / Creatify-style AI UGC avatar tools, or HeyGen when API control matters | Talking-head creator hook once an angle shows promise |
| Cinematic b-roll | Together / Runway / similar text-to-video tools | Silent emotional hook, desk chaos, exam stress, before/after scenes |
| Winner scaling | Real micro-creators | Highest trust once a script already works |

Do **not** rely on cinematic AI b-roll as the main UGC proof. It is useful for tension and mood, but Recall needs **human-like creator delivery + real app UI**.

### 4. App Proof Library

Build a tagged demo clip library.

Each screen recording should have metadata:

- `id`
- `file`
- feature shown
- best pain angles
- duration
- first meaningful frame timestamp
- whether it contains readable text
- whether it needs crop/zoom

The renderer should choose demos by tags, not raw filenames. This prevents mismatched scripts like “past paper weakness” paired with a generic flashcard clip.

### 5. Deterministic Assembly

Keep Remotion as the final assembly layer.

Ideal structure:

1. 0-2s: creator hook or high-tension b-roll
2. 2-6s: pain line continues, captions large
3. 5-12s: first app proof clip
4. 12-20s: second app proof clip with mechanism
5. Final main clip: says “Recall”
6. 3-4s: end card / store CTA

The current hook + 2 clips + end card structure is good. The upgrade is richer metadata, better provider inputs, stronger QA, and metrics feedback.

### 6. Automated QC

Add a `ugc:qc` script before publishing.

Minimum checks:

- ffprobe: 1080x1920, fps, duration, audio streams
- first app screen appears before first third of runtime
- captions exist and fit safe zones
- hook media exists and is not black/blank
- end card exists
- generated filename includes angle and variant ID
- ASR transcript approximately matches script

Human QC remains necessary for:

- uncanny avatar delivery
- bad hands / warped text
- weird student age presentation
- fake-looking emotion
- mismatch between pain and demo

### 7. Metrics Loop

Every render needs a creative ID embedded in:

- filename
- caption
- Buffer metadata if possible
- ad campaign / ad group naming
- UTM or deferred deep link

Track:

- 2-second hold
- 6-second hold
- 50% watch
- profile click / store click
- install
- first subject created
- first revision completed
- trial / paid conversion if available

Decision rules:

- Kill if hook retention is poor.
- Rewrite if watch is okay but clicks are poor.
- Change store page if clicks are okay but installs are poor.
- Change onboarding if installs are okay but activation is poor.
- Graduate to AI avatar or real creator only after a cheap variant wins.

---

## Tool Stack Recommendation

### Keep

- **Remotion** for final deterministic assembly.
- **Real app screen recordings** for proof.
- **OpenAI TTS / Whisper** when no avatar provider supplies usable voice and captions.
- **Together AI** for optional silent b-roll hooks.
- **Buffer** for scheduling once QC passes.

### Add or evaluate

- **AI UGC avatar provider:** Arcads or Creatify for fast ad-style creator variants; HeyGen if API reliability/control is more important than native ad feel.
- **Voice provider:** ElevenLabs or provider-native voices for more natural creator delivery; avoid one repeated TTS voice across all ads.
- **Metrics intake:** CSV importer from TikTok/Meta/Google/Apple Search Ads into a local `creative-results.csv` or Supabase table.
- **Creative review board:** lightweight local HTML or spreadsheet showing video thumbnail, angle, script, status, and metrics.

### Avoid

- Generating every full video end-to-end in one AI tool.
- Using AI b-roll without app UI proof.
- Testing 30 unrelated concepts at once.
- Promoting videos before validating hook retention organically or with cheap spend.
- Reusing one voice/persona until every ad sounds like the same synthetic narrator.

---

## Proposed Repo Changes

1. Add `campaigns.json` as the creative source of truth.
2. Convert `expand-stories.mjs` into a compiler from campaigns → `videos.json`.
3. Add `demo-clips.json` with tags and quality metadata.
4. Add provider adapters:
   - `providers/together.mjs`
   - `providers/heygen.mjs` or `providers/creatify.mjs`
   - `providers/manual.mjs`
5. Add `ugc:qc` for automated render checks.
6. Add `creative-results.csv` and an importer script.
7. Add graduation status per variant: `draft`, `stock-test`, `ai-avatar-test`, `winner`, `creator-briefed`, `retired`.

---

## Best First Sprint

Run a 14-day sprint with only three angles:

1. Exam panic
2. Flashcard overload
3. Past paper weakness

For each:

- 5 hook lines
- 2 demo pairings
- 1 stock/cheap hook render per variant
- promote top 1-2 into AI avatar or real creator versions

Target output:

- 30 cheap variants
- 6 graduated AI/avatar variants
- 3 paid test winners
- 1-2 real creator briefs

The pipeline is successful when the team can answer: **which pain, hook, creator persona, and app proof combo drives activated users cheapest?**

