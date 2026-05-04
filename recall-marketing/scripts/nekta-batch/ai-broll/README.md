# AI hook / human B-roll

You can use **local MP4s**, a **remote URL**, or **Together AI** to supply the hook background. Screen-record beats still come from `~/Documents` MOVs as today.

**Product spec:** [UGC golden video design](../../../../docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md) — scroll-stop, hybrid hooks, beat map.

### Hybrid hook graduation (stock → AI)

1. Lock **one pain angle** and **two screen-record clips** (`clips[0]`, `clips[1]`) in `videos.json`.
2. Create **≥3 rows** (distinct `id`s) that share the **same** `clips` and `musicMood` but differ only in **`hook.text`** (hook line variants). Leave **`hook.hookBackgroundFile` unset** so batch uses **Nekta stock** hooks.
3. Render variants; pick winner using ad early-retention / CPI (channel dashboards).
4. On the winning row only: set **`hook.hookBackgroundFile`** and run `npm run ugc:generate-ai-broll -- --id <id>` **or** drop an MP4 in `hooks/` — see Together section below.

**Note:** `expand-stories.mjs` presets **`hook.hookBackgroundFile`** for videos **1–3** (placeholder filenames). For strict **stock-first** tests on those IDs, remove `hookBackgroundFile` from the row temporarily, or add the real MP4s under `hooks/`.

- **`hooks/`** — drop finished hook clips here (or set `AI_BROLL_HOOKS_DIR` to another folder).
- In each video spec:
  - **`hook.hookBackgroundFile`** — filename **relative to `hooks/`**, or an absolute filesystem path.
  - **`hook.hookBackgroundUrl`** — optional `https://…` MP4. The batch **downloads once** into `.work/hook-url-cache/` (hash of URL) and reuses it.
  - **`hook.aiVideoPrompt`** — optional; passed to Together when you run `generate-ai-broll.mjs` (else a default prompt is built from title + hook copy).
  - **`hook.togetherVideoOptions`** — optional JSON object merged into the Together create payload for model-specific fields (`ratio`, `resolution`, etc.).

`render-batch.mjs` resolves hook media, plays it under hook VO + captions, and **falls back to Nekta stock hooks** if a file path is missing (with a warning).

## Together AI video generation

**Cost:** Charged **per completed video**, model-dependent. Budget options on [Together pricing](https://www.together.ai/pricing) are often around **~$0.14–$0.32/video** (e.g. Seedance lite, Kling standard); higher-quality or longer clips (e.g. Veo) can be **~$0.80–$3+** per render. Treat the pricing page as the source of truth—numbers change.

**Flow:** Async job — create → poll until `completed` → download `outputs.video_url`. See [Videos overview](https://docs.together.ai/docs/videos-overview).

**Env (e.g. `scripts/nekta-batch/.env`):**

| Variable | Purpose |
|----------|---------|
| `TOGETHER_API_KEY` | Required for generation |
| `TOGETHER_VIDEO_MODEL` | Default model id (script default `vidu/vidu-2.0`) |
| `TOGETHER_VIDEO_WIDTH` / `TOGETHER_VIDEO_HEIGHT` | Default `1080` / `1920` |
| `TOGETHER_VIDEO_SECONDS` | Optional; model-dependent |
| `TOGETHER_POLL_MS` | Poll interval ms (default `10000`) |
| `TOGETHER_POLL_MAX` | Max polls (default `120`) |

**Run:**

```bash
cd recall-marketing
npm run ugc:generate-ai-broll -- --id 1
npm run ugc:generate-ai-broll -- --id 1 --model vidu/vidu-2.0 --prompt "Vertical UGC, stressed student at desk, no text, PG"
```

Writes to `ai-broll/hooks/<hook.hookBackgroundFile>` so the next `nekta-recall-ugc` render picks it up.

**QC:** Use `QC-CHECKLIST.md` before batch posting.

## Example filenames (videos 1–3 after expand-stories)

| File | Video id |
|------|----------|
| `hook-stress-notification-overload.mp4` | 1 |
| `hook-stress-cramming.mp4` | 2 |
| `hook-frustrated-notes-backlog.mp4` | 3 |

Tips:

- Prefer **1080×1920** (9:16) and a clip length that fits hook VO.
- Keep content **PG**, no real-person lookalikes, follow provider ToS.
