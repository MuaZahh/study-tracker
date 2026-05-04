# UGC Golden Video (Hybrid Hooks) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Operationalize the approved design spec so every Recall batch UGC row follows the **scroll-stop → app proof → Recall + CTA** pattern, with a **documented hybrid hook workflow** (stock first, Together/custom only for winners).

**Architecture:** No new render pipeline. Changes are **documentation + QC gates** in `recall-marketing/scripts/nekta-batch/`, plus a short **operator README** so a cold engineer can run variants, graduate hooks, and verify output against `docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md`.

**Tech Stack:** Node (batch scripts), Remotion (`recall-marketing`), Together Video API (optional), JSON specs (`videos.json`, `ugc-defaults.json`).

**Design spec:** [docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md](../specs/2026-05-04-ugc-golden-video-design.md)

---

## File map (this plan)

| File | Responsibility |
|------|----------------|
| `docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md` | Source of truth (already committed) |
| `recall-marketing/scripts/nekta-batch/ai-broll/QC-CHECKLIST.md` | Pre-flight QC; extended with golden-video criteria |
| `recall-marketing/scripts/nekta-batch/ai-broll/README.md` | Hook/Together ops; link spec + graduation steps |
| `recall-marketing/scripts/nekta-batch/README.md` | Operator runbook (commands, variants, hybrid policy) |
| `recall-marketing/scripts/nekta-batch/expand-stories.mjs` | Template source; no logic change unless audit finds copy violating “one pain” |

---

### Task 1: Extend QC checklist with golden-video criteria

**Files:**
- Modify: `recall-marketing/scripts/nekta-batch/ai-broll/QC-CHECKLIST.md`

- [x] **Step 1: Append a new section** after the existing numbered list (before EOF). Paste exactly:

```markdown

## Golden video (scroll-to-app)

Aligns with `docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md`.

1. **Thumb-stop** — Hook opens on **motion/tension**, not a logo card; first line is **one sharp pain**.
2. **One pain** — Hook + both body clips address the **same** problem (not a feature tour).
3. **App early** — First screen-recording beat (Demo A) should appear in the **first ~third** of total runtime when you scrub the exported MP4.
4. **Recall** — Verbal **Recall** in the **last main clip**; end card CTA still present.
5. **Hybrid discipline** — If using Together/custom hook: only after the **same** demo pairing was tested on **stock** hooks for that pain angle.
```

- [x] **Step 2: Verify file**

Run: `wc -l recall-marketing/scripts/nekta-batch/ai-broll/QC-CHECKLIST.md`  
Expected: line count increases by ~15.

- [x] **Step 3: Commit**

```bash
git add recall-marketing/scripts/nekta-batch/ai-broll/QC-CHECKLIST.md
git commit -m "docs(nekta-batch): add golden UGC QC criteria"
```

---

### Task 2: Link design spec and graduation workflow in ai-broll README

**Files:**
- Modify: `recall-marketing/scripts/nekta-batch/ai-broll/README.md`

- [x] **Step 1: Insert after the first `#` heading paragraph** (after the opening 2–3 lines, before `## Layout`) this block:

```markdown

**Product spec:** [UGC golden video design](../../../../docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md) — scroll-stop, hybrid hooks, beat map.

### Hybrid hook graduation (stock → AI)

1. Lock **one pain angle** and **two screen-record clips** (`clips[0]`, `clips[1]`) in `videos.json`.
2. Create **≥3 rows** (distinct `id`s) that share the **same** `clips` and `musicMood` but differ only in **`hook.text`** (hook line variants). Leave **`hook.hookBackgroundFile` unset** so batch uses **Nekta stock** hooks.
3. Render variants; pick winner using ad early-retention / CPI (channel dashboards).
4. On the winning row only: set **`hook.hookBackgroundFile`** and run `npm run ugc:generate-ai-broll -- --id <id>` **or** drop an MP4 in `hooks/` — see Together section below.
```

- [x] **Step 2: Commit**

```bash
git add recall-marketing/scripts/nekta-batch/ai-broll/README.md
git commit -m "docs(ai-broll): link golden spec and hybrid graduation"
```

---

### Task 3: Add nekta-batch operator README

**Files:**
- Create: `recall-marketing/scripts/nekta-batch/README.md`

- [x] **Step 1: Create file** with this content:

```markdown
# Nekta-batch UGC (Recall)

Batch composes **hook + 2 screen clips + end card** into 9:16 MP4s. **Design spec:** [Golden UGC video](../../../docs/superpowers/specs/2026-05-04-ugc-golden-video-design.md).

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
```

- [x] **Step 2: Commit**

```bash
git add recall-marketing/scripts/nekta-batch/README.md
git commit -m "docs(nekta-batch): operator README for UGC batch"
```

---

### Task 4: Audit `expand-stories.mjs` vs “one pain / two clips” (content-only)

**Files:**
- Modify: `recall-marketing/scripts/nekta-batch/expand-stories.mjs` (only if audit fails)
- Modify: `recall-marketing/scripts/nekta-batch/videos.json` (regenerated)

- [x] **Step 1: Manual audit** — For each `SPECS` entry, confirm: (a) hook does not introduce a **second** unrelated pain; (b) `c1t` and `c2t` both relate to that hook; (c) `c2t` contains **Recall** or **{{app}}** resolving to Recall in batch.

- [x] **Step 2: If any row fails**, edit the `SPECS` object in `expand-stories.mjs`, then run:

```bash
cd recall-marketing && node scripts/nekta-batch/expand-stories.mjs
```

**Execution:** Audit passed; no SPECS edits, command not required.

- [x] **Step 3: Commit** (if JSON/script changed)

```bash
git add recall-marketing/scripts/nekta-batch/expand-stories.mjs recall-marketing/scripts/nekta-batch/videos.json
git commit -m "fix(ugc): align expand-stories with golden one-pain rule"
```

**Execution:** Skipped — audit passed with no `expand-stories.mjs` / `videos.json` changes.

---

### Task 5: Plan self-review (spec coverage)

| Spec section | Task covering it |
|--------------|------------------|
| §1 North-star goals | Task 1 (QC), Task 3 (operator README context) |
| §2 Hybrid policy | Task 2, Task 3 |
| §3 Golden structure / beats | Task 1, Task 4 |
| §4 Creative rules | Task 1 |
| §5 Pipeline | Task 3 (commands), existing code unchanged |
| §6 Ops (3 variants) | Task 2, Task 3 |

**Placeholder scan:** None in this plan.  
**Type consistency:** N/A (docs-only tasks). Task 4 touches JS/JSON copy only.

---

## Execution handoff

**Status (2026-05-04):** Plan executed **subagent-driven** — Tasks 1–3 committed (QC, ai-broll README, nekta-batch README); Task 4 audit passed with no `expand-stories` changes.

---

_Original options (completed):_

1. ~~Subagent-Driven~~ — Used  
2. ~~Inline Execution~~ — Not used
