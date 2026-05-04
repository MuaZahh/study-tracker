# QC checklist before batch UGC renders

Run through this for any **new** AI hook or B-roll clip (manual or generated).

1. **Specs** — 1080×1920, H.264 MP4, readable in QuickTime/VLC; duration matches hook beat in `videos.json`.
2. **Legal / policy** — Royalty-free or licensed audio if embedded; provider ToS respected; no minors in compromising frames; no real-person impersonation.
3. **Hands & text** — No garbled UI text, extra fingers, or unreadable captions in frame (regenerate or trim).
4. **Brand** — Tone matches `musicMood` / story; last main clip still names **Recall** where scripted.
5. **Path** — When using a **custom** hook (not stock fallback): `hook.hookBackgroundFile` resolves to a file under `ai-broll/hooks/` (or an absolute path that exists).
6. **Smoke** — One `--no-tts` render for the video ID to verify layout before burning TTS credits.

## Golden video (scroll-to-app)

Aligns with `docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md`.

1. **Thumb-stop** — Hook opens on **motion/tension**, not a logo card; first line is **one sharp pain**.
2. **One pain** — Hook + both body clips address the **same** problem (not a feature tour).
3. **App early** — First screen-recording beat (Demo A) should appear in the **first ~third** of total runtime when you scrub the exported MP4.
4. **Recall** — Verbal **Recall** in the **last main clip**; end card CTA still present.
5. **Hybrid discipline** — If using Together/custom hook: only after the **same** demo pairing was tested on **stock** hooks for that pain angle.
