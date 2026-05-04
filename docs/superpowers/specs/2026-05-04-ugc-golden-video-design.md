# Recall UGC Golden Video — Design Spec

**Date:** 2026-05-04  
**Scope:** `recall-marketing` batch UGC pipeline (`videos.json` → `render-batch.mjs` → `UgcAvatarHookVideo`)  
**Distribution goal:** Short-form feeds (TikTok / Reels / similar) — **stop scroll**, then **drive App Store / install intent**  
**Creative strategy:** **Hybrid hook media** — default **stock Nekta hooks** for volume and copy tests; **Together AI or custom MP4** only for promoted pain angles.

---

## 1. North-star goals

| Priority | Goal | How we know it’s working |
|----------|------|---------------------------|
| P0 | **Thumb-stop in ~0–2s** | Hook line + motion read as “native TikTok,” not a logo intro |
| P1 | **App proof before bounce** | Primary UI visible in first **~third** of runtime |
| P2 | **One problem, one fix** | Hook + both body clips orbit the **same** pain—not a feature tour |
| P3 | **Recall + CTA** | Verbal **Recall** in **last main clip**; end card reinforces download / search |

**Out of scope for this spec:** long-form story, full feature enumeration, highly produced brand anthem.

---

## 2. Hybrid hook policy

| Stage | Hook source | Rationale |
|-------|-------------|-----------|
| **Experiment** | Nekta stock UGC (`hookBackgroundFile` missing → stock) | Minimizes cost and latency while testing **script × demo** pairings |
| **Graduate** | `hook.hookBackgroundFile` in `ai-broll/hooks/` (Together `generate-ai-broll.mjs` or manual MP4) | Pay for **face / emotion** when copy already wins in preview |
| **Optional** | `hook.hookBackgroundUrl` | Remote MP4; batch caches under `.work/hook-url-cache/` |

**Rule:** Do not generate AI hooks for every variant. Tie Together spend to **angles that already show stronger early retention or CPI in tests.**

---

## 3. Golden reference structure (hook + 2 clips + end card)

**Format:** 1080×1920, 30fps. **Target total length:** ~22–28s including end card (~4s). Exact frames follow **Whisper** audio duration; composition uses **max(VO, optional visual hold)** so VO is never truncated.

### 3.1 Beat map (directional times)

**Pipeline reality:** The batch renderer composes **one hook segment + exactly two body clips + end card** (`UgcAvatarHookVideo`). There is **no third “bridge” clip**. If you want a quick second agitating detail, fold it into **`hook.text`** (e.g. two short sentences in one hook VO) or into the opening of **Demo A** copy—not a separate timeline segment.

| Phase | Time (approx.) | Visual | Audio / caption |
|-------|----------------|--------|-----------------|
| **Hook** | 0:00–0:05 | Full-frame hook (stock or AI): face, desk chaos, or tension — **no logo cold open** | **One sharp pain** (optional second sentence for agitation); name optional (`{{Name}}`); caption = VO |
| **Demo A** | ~0:05–~0:12 | Screen recording: **single** flow that addresses that pain | “Here’s what I do now” — **app-forward**, not generic |
| **Demo B** | ~0:12–~0:20 | Second UI beat: mechanism proof (cards, quiz, paste→cards, etc.) | Outcome line + **say “Recall”** clearly once |
| **Outro** | ~0:20–~0:24 if needed | Hold on Demo B visual if audio runs long | Short verbal CTA (search / download Recall) — usually same segment as Demo B, not a third clip |
| **End card** | ~4s | Recall logo, headline, App Store line | **No new story** — CTA only |

### 3.2 Example trace (single pain: notification chaos)

1. **Hook:** “My phone never shut up during exam season—and I still didn’t know what to study first.”  
2. **Demo A:** Calendar / plan screen — “Recall gives me one lane for today.”  
3. **Demo B:** Checkbox or strip — “That’s Recall—finally something that stops the chaos.”  
4. **End card:** Existing “Download Recall today” / App Store subline.

Other `videos.json` rows swap **demo files + copy** but must keep **one pain per row**.

---

## 4. Creative rules (scroll + app)

- **Caption discipline:** Always on; large, high contrast; **same text as VO** where possible.  
- **Music:** `musicMood` matches arc (e.g. stress/chaos for problem-led hooks; hype for POV wins).  
- **Recall naming:** Last **main** clip names the app; end card repeats for CTA.  
- **CTA stack:** VO + end card; optional on-screen “Search Recall” in final seconds if not cluttered.  
- **QC:** Follow `recall-marketing/scripts/nekta-batch/ai-broll/QC-CHECKLIST.md` before paid spend on AI hooks.

---

## 5. Pipeline alignment (no new architecture required)

| Piece | Role |
|-------|------|
| `videos.json` | One row = one **pain angle**; hook text, 2 clips, optional `hookBackgroundFile` / `Url`, `musicMood`, `hook.aiVideoPrompt` |
| `expand-stories.mjs` | Regenerates templates; must stay **short** (hook + 2 clips) for feed pacing |
| `render-batch.mjs` | Resolves hook, TTS+Whisper, music manifest, Remotion render |
| `generate-ai-broll.mjs` | Optional Together job → `ai-broll/hooks/<hookBackgroundFile>` |
| `UgcAvatarHookVideo.tsx` | Duration = **audio-safe**; end card from `ugc-defaults.json` |

---

## 6. Ops cadence

1. For each pain: ship **≥3 hook line variants** on **stock hooks** with the **same** two demo clips.  
2. Pick winner → optionally **add Together hook** for that script only.  
3. Refresh creatives on a **7–14 day** cadence per channel norms; track fatigue separately from this spec.

---

## 7. Spec self-review (2026-05-04)

- **Placeholders:** None.  
- **Consistency:** Hybrid policy matches beats and pipeline table.  
- **Scope:** Single “golden unit” for batch UGC; does not redefine the separate stylized TikTok ad in `2026-04-15-tiktok-ad-design.md`.  
- **Ambiguity:** “First third” for app proof is qualitative; acceptable for creative brief—implementation remains **two body clips** with Demo A early in wall-clock time.

---

## Approval

User confirmed **hybrid** strategy and scroll-to-app goals on 2026-05-04.

**Follow-up:** Implementation plan and doc tasks completed — [`docs/superpowers/plans/2026-05-04-ugc-golden-video.md`](../plans/2026-05-04-ugc-golden-video.md). Operator entrypoints: [`recall-marketing/scripts/nekta-batch/README.md`](../../../recall-marketing/scripts/nekta-batch/README.md), [`recall-marketing/scripts/nekta-batch/ai-broll/README.md`](../../../recall-marketing/scripts/nekta-batch/ai-broll/README.md).
