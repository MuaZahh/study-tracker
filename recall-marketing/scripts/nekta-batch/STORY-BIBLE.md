# Recall UGC Story Bible

> **Reference doc for AI and humans writing `videos.json` stories.**  
> Every row in `videos.json` must honour these rules before anything goes to render.

---

## 1. Who we're talking to

**Primary:** GCSE and A-Level students in the UK (age 15–19), crunch season (Jan–June).  
**Secondary:** Uni students (age 18–22) in coursework or exam prep.  
**Voice they trust:** A peer who figured something out — not a tutor, not a brand.

Their inner monologue sounds like:
- "I've been at this for hours and I don't feel like I've learned anything."
- "I know I should revise but I don't know where to start."
- "Why do I keep forgetting this right before the exam?"
- "My notes look amazing and I have no idea if they're working."

---

## 2. What Recall actually does (keep stories honest)

| Feature | What it looks like on screen | File prefix |
|---------|------------------------------|-------------|
| **AI flashcard generation** | Paste text → cards appear instantly | `aha_ai-paste-text-*` |
| **PDF → questions** | Upload PDF → quiz cards appear | `aha_ai-pdf-*` |
| **Spaced flashcard session** | Stack of cards, swipe left/right | `sess_flashcards-*`, `int_flashcard-*` |
| **MCQ quiz session** | Multiple choice, correct/wrong feedback | `sess_learn-mcq-*`, `int_learn-mcq-*` |
| **Match game** | Drag-and-match pairs, timed | `sess_match-*` |
| **Calendar / revision plan** | Day strip, what's due today | `int_calendar-*` |
| **Subject overview** | Tab per subject, chapter list | `int_subject-tabs-*` |
| **Confidence check** | Chapter-level weak/strong signal | `int_chapter-confidence-*` |
| **Revision progress** | Checkbox completion | `int_revision-checkbox-*` |
| **Onboarding** | First-time setup flow | `int_full-onboarding-*` |

---

## 3. Available screen recordings

All files live in `~/Documents/` (or `$DOCUMENTS_MOV_DIR`).

| File | Duration | What you see | Best used for |
|------|----------|--------------|---------------|
| `aha_ai-paste-text-generate_10s.mov` | 10s | Paste notes → cards pop out | "I stopped making cards by hand" |
| `aha_ai-pdf-upload-cards-appear_10s.mov` | 10s | Upload PDF → question cards | "60-page PDF? Done in seconds" |
| `int_calendar-strip-tap-days_5s.mov` | 5s | Day-by-day revision strip | "It tells me exactly what to do" |
| `int_chapter-confidence-check_4s.mov` | 4s | Chapter strength signal | "Shows where I'm actually weak" |
| `int_flashcard-flip-answer_3s.mov` | 3s | Single card flip reveal | "Testing myself, not re-reading" |
| `int_flashcard-stack-swipe-3cards_7s.mov` | 7s | Swipe through card stack | "Active recall in under a minute" |
| `int_flashcard-swipe-left-learning_3s.mov` | 3s | Swipe left = still learning | "Flags what needs more reps" |
| `int_flashcard-swipe-right-know_3s.mov` | 3s | Swipe right = know it | "Quick win, feels good" |
| `int_full-onboarding-flow_10s.mov` | 10s | Full onboarding sequence | "Setup in minutes" |
| `int_learn-mcq-correct_4s.mov` | 4s | Correct MCQ tap | "Got it right, move on" |
| `int_learn-mcq-wrong_4s.mov` | 4s | Wrong MCQ tap + feedback | "Wrong answer = useful, not crushing" |
| `int_revision-checkbox-complete_4s.mov` | 4s | Tick off revision item | "Progress feels real" |
| `int_subject-tabs-switch_6s.mov` | 6s | Switch between subject tabs | "Every subject in one view" |
| `sess_flashcards-5card-run_18s.mov` | 18s | 5-card flashcard session | "Daily rep habit" |
| `sess_learn-mcq-3question-run_15s.mov` | 15s | 3-question MCQ session | "Short quiz, honest signal" |
| `sess_match-full-8card-game_20s.mov` | 20s | Full 8-card match game | "Gameified revision" |

### Pairing guide (which clips tell a story together)

| Pain angle | Clip 1 (Demo A — app proof) | Clip 2 (Demo B — outcome + Recall) |
|-----------|----------------------------|--------------------------------------|
| Cramming / forgetting | `sess_flashcards-5card-run_18s.mov` | `int_flashcard-swipe-right-know_3s.mov` |
| Notes nobody uses | `aha_ai-paste-text-generate_10s.mov` | `int_flashcard-flip-answer_3s.mov` |
| Big PDF overwhelm | `aha_ai-pdf-upload-cards-appear_10s.mov` | `sess_learn-mcq-3question-run_15s.mov` |
| Too many subjects | `int_subject-tabs-switch_6s.mov` | `int_calendar-strip-tap-days_5s.mov` |
| Memory not sticking | `int_flashcard-stack-swipe-3cards_7s.mov` | `int_chapter-confidence-check_4s.mov` |
| No plan / drift | `int_calendar-strip-tap-days_5s.mov` | `int_revision-checkbox-complete_4s.mov` |
| Hand-typing cards | `aha_ai-paste-text-generate_10s.mov` | `sess_flashcards-5card-run_18s.mov` |
| Boredom / game | `sess_match-full-8card-game_20s.mov` | `int_flashcard-swipe-left-learning_3s.mov` |
| Wrong answers / fear | `int_learn-mcq-wrong_4s.mov` | `sess_learn-mcq-3question-run_15s.mov` |
| Five app overload | `int_full-onboarding-flow_10s.mov` | `int_revision-checkbox-complete_4s.mov` |

---

## 4. The golden structure (every video must follow this)

```
Hook (0–5s)    → one sharp pain. Motion first. No logo cold open.
Demo A (5–12s) → app on screen fast. Show the aha feature for that pain.
Demo B (12–20s)→ outcome or mechanism. Say "Recall" clearly once.
End card (~4s) → CTA only. No new story.
```

**One pain per video.** Hook + both clips must orbit the **same** problem.  
**App early.** Demo A should be visible in the first ~third of total runtime.

### Learned production recipe

Use this shape for the Recall UGC batch:

1. **Hook = struggle, first person.** Start with "I..." and one specific pain: late-night cramming, PDF panic, pretty notes that do nothing, too many subjects, or forgetting by morning.
2. **Demo A = app content fast.** Show the main app mechanism that fixes that pain: flashcards, PDF-to-questions, paste-to-cards, calendar plan, subject map, or match mode.
3. **Demo B = different visual proof.** Do not reuse the same-looking clip with a second line of text. Pair a session clip with a confidence/planning/progress clip where possible.
4. **Last main line names Recall.** Say Recall clearly before the end card, not only on the promo card.
5. **End card stays on.** The final render should include the Recall logo, download/search CTA, and app-store line.
6. **Voice and music stay on for final renders.** `--no-tts --no-music --no-end-card` is only for cheap visual smoke tests.

For story copy, prefer:

```
Hook: "I [specific study struggle]."
Demo A: "[Action in Recall] [specific benefit]."
Demo B: "Then Recall [outcome / signal / next step]."
```

For rendering:

```bash
# Cheap visual smoke test only
npm run nekta-recall-ugc -- --ids 1 --no-db --no-tts --no-music --no-end-card

# Final ad render: voiceover + music + end card
npm run nekta-recall-ugc -- --ids 1 --no-db
```

If `OPENAI_API_KEY` is set, final renders use OpenAI TTS and Whisper timings. If it is missing, the batch falls back to local macOS voiceover so renders still have audio, but the voice is less natural.

### Pipeline (scripts, in order)

From `recall-marketing/`:

1. **`npm run bundle:ugc`** — build the Remotion bundle (re-run after changing `src/UgcAvatarHookVideo.tsx` or related compositions).
2. **`npm run ugc:expand-stories`** — patch `videos.json` from `expand-stories.mjs` templates (keeps higher IDs that are not in `SPECS` unchanged).
3. **`npm run nekta-recall-ugc -- --start 1 --end 10`** — render a range of story IDs to `out/nekta-recall-ugc/`. **`--ids N`** renders one ID. **`--ids 2,7`** sets `--start`/`--end` to the min and max of the list (here 2–7 inclusive), not cherry-pick.

Optional: **`npm run ugc:generate-ai-broll -- --id N`** — Together AI hook MP4 when a spec sets `bg` / `aiPrompt` (see `ai-broll/README.md`).

**Hero bank:** IDs **1–10** in `expand-stories.mjs` are the curated first-pass set (one sharp pain each, two distinct clips, last line names Recall). IDs **11–30** are extra angles for volume and A/B testing.

---

## 5. Copy rules

### Template variables
| Token | Replaces with |
|-------|---------------|
| `{{name}}` | legacy token; avoid in new copy |
| `{{Name}}` | legacy token; avoid in new copy |
| `{{app}}` | "Recall" |

### Word limits (per segment)
| Segment | Max words | Why |
|---------|-----------|-----|
| Hook VO | 20 | Read in under 4s at natural pace |
| Demo A VO | 18 | Matches clip duration; one clear benefit |
| Demo B VO | 14 | Short closer; app name + outcome |

### Tone rules
- Speak as **a peer**, not a brand. "I" and "you" over "we" and "students".
- **Specific beats generic.** "60-page PDF" not "a lot of material". "2am" not "late at night".
- The **pain must land before the solution**. Never explain Recall first.
- Last clip **always names the app**: ends with "That's Recall" or "Recall [verb]…" or "use Recall for [X]".
- Avoid hollow words: "amazing", "incredible", "game-changer", "productivity".

### Copy formula

**Hook patterns (pick one):**
```
"[Specific relatable moment they've lived]."
"[Vivid failure scenario] and I still [bad outcome]."
"POV: [moment of dread]. Then I found Recall."
"[Thing student does] isn't [what they think] — it's [honest reframe]."
```

**Demo A VO formula:**
```
"[Action in Recall] → [benefit vs old behaviour]."
"[What you see on screen] so you [what it lets you do]."
```

**Demo B VO formula (closing):**
```
"[Outcome in 1 sentence]. That's Recall."
"[short truth]. That's why I use Recall."
```

---

## 6. Story categories

| Category | Mood | Music | Tone |
|----------|------|-------|------|
| **Problem-Solution** | stress / frustrated | stress bed | chaos, doubt, shame, overwhelm |
| **POV** | hype | hype bed | confidence, flow, shock, play |
| **Advice** | frustrated | frustrated bed | intervention, truth, clarity |
| **Transformation** | relief | relief bed | arc, leverage, glow, habit |
| **Quick Tips** | hype | hype bed | tip, shortcut, micro |
| **Trending** | hype | hype bed | listicle, flex, exam |

---

## 7. Anti-patterns (never do these)

| Anti-pattern | Why it fails |
|--------------|--------------|
| Hook opens with Recall logo or name | Telegraphs the ad, kills thumb-stop |
| Two different pains in one video | Confuses message, viewer doesn't follow |
| Generic hook: "studying is hard" | No specificity = no resonance |
| Demo A clip doesn't relate to hook pain | Breaks the one-pain logic |
| Recall not named in last main clip | Misses the attribution moment |
| VO longer than clip duration | Gets cut off mid-sentence |
| "Check it out" or "link in bio" CTAs | Platform flags these; end card does the CTA |
| Clip 2 is longer than Clip 1 by a lot | Pacing feels slow |

---

## 8. Story quality checklist (before adding to videos.json)

- [ ] Hook is **one sharp pain**, ≤20 words, opens with tension not a brand name
- [ ] Demo A clip is the most **visually dramatic** feature for that pain
- [ ] Demo A VO is ≤18 words and maps to what the clip shows
- [ ] Demo B VO ends with **"Recall"** clearly spoken
- [ ] Demo B VO is ≤14 words
- [ ] Both clips orbit the **same** pain (not a feature tour)
- [ ] `musicMood` matches the emotional arc
- [ ] No `hookBackgroundFile` unless that pain angle already won on stock

---

## 9. Music moods

| Mood | When to use | Tracks available |
|------|-------------|-----------------|
| `stress` | Problem-led hooks, overwhelm, cramming | `bed_lobby_time.mp3` |
| `frustrated` | Advice, notes-wasted, bad habits | `bed_lobby_time.mp3` |
| `hype` | POV wins, quick tips, trending angles | `bed_local_forecast.mp3` |
| `relief` | Transformation, after-the-fix arcs | `bed_local_forecast.mp3` |

---

## 10. Writing a new story (step by step)

1. **Pick one pain** from the student inner monologue (§1). Write it as a hook in ≤20 words.
2. **Choose Demo A** from the clip pairing guide (§3) — the feature that directly answers that pain.
3. **Write Demo A VO** in ≤18 words. Show what the clip does and why it beats the old way.
4. **Choose Demo B** — mechanism proof or outcome. Must include "Recall".
5. **Write Demo B VO** in ≤14 words. Close with "That's Recall" or "use Recall".
6. **Set `musicMood`** to match the emotion (§9).
7. **Set `category`** (§6).
8. **Run the quality checklist** (§8).
9. Add to `SPECS` in `expand-stories.mjs`, give it a unique `id`.
10. Run `npm run ugc:expand-stories` to patch `videos.json`.

---

*Last updated: 2026-05-04. Source of truth for all Recall UGC copy.*
