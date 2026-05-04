# Nekta-batch UGC (Recall)

Batch composes **hook + 2 screen clips + end card** into 9:16 MP4s. **Design spec:** [Golden UGC video](../../../docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md). **Implementation plan:** [UGC golden video plan](../../../docs/superpowers/plans/2026-05-04-ugc-golden-video.md).

## Prerequisites

- `recall-marketing`: `npm install`
- `npm run bundle:ugc` (after changing `src/UgcAvatarHookVideo.tsx`)
- Screen MOVs in `~/Documents` (or `DOCUMENTS_MOV_DIR`)
- `OPENAI_API_KEY` for TTS+Whisper (or `--no-tts`)
- Optional: Nekta app data for **stock** hook MP4s; optional: `ai-broll/hooks/` for custom hooks

## Commands (from `recall-marketing/`)

| Command | Purpose |
|---------|---------|
| `npm run ugc:expand-stories` | Regenerate `videos.json` bodies from `expand-stories.mjs` templates |
| `npm run nekta-recall-ugc -- --start 1 --end 3 --no-db` | Render IDs 1–3 |
| `npm run ugc:generate-ai-broll -- --id 1` | Together AI → `ai-broll/hooks/<hook.hookBackgroundFile>` |

## Hook variants (same pain, A/B hook lines)

`videos.json` requires **unique `id` per row**. To test three hook lines with identical demos:

1. Duplicate a row; assign new `id` and `title`; change **`hook.text` only**.
2. Keep **`clips`** and **`musicMood`** identical across the duplicate rows.
3. Render each id; compare in ads manager; promote winner to Together hook if desired (`ai-broll/README.md`).

## Verification

```bash
cd recall-marketing
npm run lint
node --check scripts/nekta-batch/render-batch.mjs
node --check scripts/nekta-batch/expand-stories.mjs
```

## QC

See `ai-broll/QC-CHECKLIST.md` before paid spend on AI hooks.
