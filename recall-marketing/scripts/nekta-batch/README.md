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
| `npm run buffer:channels` | Print Buffer organization/channel IDs |
| `npm run buffer:queue -- --video out/nekta-recall-ugc/01_The\ 2am\ Cycle.mp4 --platforms instagram,tiktok` | Upload MP4 to Supabase Storage, then queue to Buffer |
| `npm run buffer:queue-hero-yt-tt` | Upload hero `01`–`10` MP4s and queue each to **YouTube** + **TikTok** (needs `BUFFER_YOUTUBE_CHANNEL_ID`; run `npm run buffer:channels` to copy IDs) |
| `npm run buffer:queue -- --dir out/nekta-recall-ugc --platforms youtube,tiktok --caption-set active-recall` | Same as above with explicit flags; add `--dry-run` to print GraphQL only |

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

## Story generation rules

The source of truth for the 30 story bank is `expand-stories.mjs`; run
`npm run ugc:expand-stories` after editing it. The generated `videos.json` should
keep each row to: one first-person struggle hook, two distinct app-content clips,
and an end-card CTA. Avoid `{{name}}`/`{{Name}}` in new copy; the batch is now
written as first-person UGC instead of an Adam/protagonist template.

For final videos, do **not** use `--no-tts`, `--no-music`, or `--no-end-card`.
Those flags are only for layout checks.

## Buffer posting

The assistant-operated posting flow is intentionally small:

1. Render/select an MP4 in `out/nekta-recall-ugc/`.
2. Upload it to Supabase Storage as a public marketing asset.
3. Queue it to Buffer for Instagram/TikTok.

Copy `social-env.example` values into `scripts/nekta-batch/.env` (already gitignored). Use a regenerated Buffer key, not one pasted into chat history.

Required env:

| Variable | Purpose |
|----------|---------|
| `BUFFER_API_KEY` | Buffer GraphQL API key |
| `BUFFER_INSTAGRAM_CHANNEL_ID` | Instagram/Reels Buffer channel |
| `BUFFER_TIKTOK_CHANNEL_ID` | TikTok Buffer channel |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side key used only locally for bucket create/upload |
| `SUPABASE_MARKETING_BUCKET` | Defaults to `recall-marketing-videos` |
| `RECALL_BIO_URL` / `RECALL_DOWNLOAD_URL` | CTA token used in captions / first comment |

First setup:

```bash
cd recall-marketing
npm run buffer:channels
```

Copy the Instagram and TikTok channel IDs into `.env`.

Queue a finished render:

```bash
cd recall-marketing
npm run buffer:queue -- \
  --video "out/nekta-recall-ugc/01_The 2am Cycle.mp4" \
  --platforms instagram,tiktok \
  --caption-set active-recall
```

Use `--dry-run` to print the Buffer GraphQL mutation without posting. Use
`--mode customScheduled --due-at 2026-05-05T14:30:00.000Z` for a fixed publish
time; otherwise Buffer adds the post to the next queue slot.

Instagram first comment is sent when `RECALL_DOWNLOAD_URL` or `RECALL_BIO_URL`
exists, but Buffer's public roadmap currently notes an API persistence issue for
Instagram first comments. Treat it as best-effort and verify the first few posts
inside Buffer.
