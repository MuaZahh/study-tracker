#!/usr/bin/env node
/**
 * UGC script templates: one sharp pain in the hook, then 2 app-demo beats (last names Recall).
 * Keeps total VO short (platform guidance: strong hook in ~3s, one message, app on screen fast).
 *
 * Run: npm run ugc:expand-stories
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "videos.json");

/** Omit durationMs when using TTS — batch uses Whisper length; manual caps caused mid-sentence cutoff. */
const clip = (file, text) => ({
  file,
  text,
  voice: "alloy",
  captionsType: "roundedTextbox",
  captionsAlign: "bottom",
  highlightColor: "#ffff00",
});

const hookTop = (text) => ({
  text,
  voice: "alloy",
  captionsType: "roundedTextbox",
  captionsAlign: "top",
  highlightColor: "#ffff00",
});

/** Optional AI / custom hook MP4 relative to ai-broll/hooks (see ai-broll/README.md). */
const hookTopWithBackground = (text, hookBackgroundFile) => {
  const h = hookTop(text);
  if (hookBackgroundFile) h.hookBackgroundFile = hookBackgroundFile;
  return h;
};

/**
 * One pain in the hook → demo → Recall. Two body clips only (~15–30s total + end card).
 * Story rules: STORY-BIBLE.md
 */
const SPECS = [
  // ─── Hero stories (IDs 1–10) ─────────────────────────────────────────────
  // Curated first-person pains + clip pairs (STORY-BIBLE.md). Custom hook MP4s
  // only where noted; graduate winners via ai-broll/README.md + generate-ai-broll.
  {
    id: 1,
    title: "The 2am Cycle",
    category: "Problem-Solution",
    mood: "stress",
    tone: "cram",
    bg: "hook-the-2am-cycle.mp4",
    aiPrompt:
      "Vertical phone selfie UGC. A relatable stressed student at a desk at night, tired but honest, natural bedroom lighting, subtle motion, no readable text, no logos. The feeling is cramming late and still going blank the next morning.",
    // Pain: grind at night, blank in the exam. → Solution: spaced reps beat cramming.
    hook: "I revised the same chapter three times after midnight and still went blank the next morning.",
    c1f: "sess_flashcards-5card-run_18s.mov",
    c1t: "Five minutes of daily reps in {{app}} stuck more than any all-nighter.",
    c2f: "int_chapter-confidence-check_4s.mov",
    c2t: "Then Recall shows me which chapters still need another rep.",
  },
  {
    id: 2,
    title: "Notes Graveyard",
    category: "Problem-Solution",
    mood: "frustrated",
    tone: "shame",
    // Pain: beautiful notes, never used. → Solution: paste → instant quiz deck.
    hook: "I spent an hour colour-coding notes I never opened again.",
    c1f: "aha_ai-paste-text-generate_10s.mov",
    c1t: "Paste once—{{app}} turns it into a quiz deck in seconds.",
    c2f: "int_flashcard-flip-answer_3s.mov",
    c2t: "Now I'm actually testing myself. That's Recall.",
  },
  {
    id: 3,
    title: "PDF Panic",
    category: "Problem-Solution",
    mood: "frustrated",
    tone: "absurd",
    // Pain: 60-page PDF lands two days before exam. → Solution: upload → questions appear.
    hook: "Group chat drops a 60-page PDF two days before the exam. I wanted to cry.",
    c1f: "aha_ai-pdf-upload-cards-appear_10s.mov",
    c1t: "Upload the PDF once—{{app}} pulls out every key question.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Now I'm drilling, not drowning. That's Recall.",
  },
  {
    id: 4,
    title: "Eight Subjects",
    category: "Problem-Solution",
    mood: "stress",
    tone: "overwhelm",
    // Pain: too many subjects, paralysed, can't pick where to start. → Solution: one view + daily plan.
    hook: "Eight subjects, one week left. I opened my revision folder and just closed it.",
    c1f: "int_subject-tabs-switch_6s.mov",
    c1t: "{{app}} shows every subject in one place—one tap to see what needs work.",
    c2f: "int_calendar-strip-tap-days_5s.mov",
    c2t: "It tells me exactly what to revise today. That's Recall.",
  },
  {
    id: 5,
    title: "Forgetting by Morning",
    category: "Problem-Solution",
    mood: "stress",
    tone: "doubt",
    // Force hook index 0 — hook index 4 (584b...) crashes the compositor; skip it here.
    bg: "/Users/zaheemnazoordeen/Library/Application Support/Nekta AI Marketing Studio/content/video/0383dbe424702cd8.mp4",
    // Pain: memory doesn't stick overnight. → Solution: daily spaced reps beat a cram that evaporates.
    hook: "I could recite the whole chapter at 11pm and draw a blank by 9am.",
    c1f: "sess_flashcards-5card-run_18s.mov",
    c1t: "{{app}} spaces tiny reps so my brain stores it overnight—not just in the moment.",
    c2f: "int_chapter-confidence-check_4s.mov",
    c2t: "It even shows which chapters need more reps. That's Recall.",
  },
  {
    id: 6,
    title: "Wrong Answer Spiral",
    category: "Problem-Solution",
    mood: "stress",
    tone: "fear",
    // Pain: shame after one miss → quit. → Solution: wrong-as-data + short honest rounds.
    hook: "One wrong MCQ and I'd close the whole quiz out of pure shame.",
    c1f: "int_learn-mcq-wrong_4s.mov",
    c1t: "{{app}} turns a miss into feedback—not a verdict on my brain.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Short rounds keep me in the game. That's Recall.",
  },
  {
    id: 7,
    title: "No Plan, Just Guilt",
    category: "Problem-Solution",
    mood: "frustrated",
    tone: "intervention",
    // Pain: calendar empty / vague guilt. → Solution: day strip + tickable progress.
    hook: "I had a revision calendar full of vibes and zero actual tasks.",
    c1f: "int_calendar-strip-tap-days_5s.mov",
    c1t: "{{app}} shows what's due today—tap a day, no guessing.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "Checking something off finally felt real. That's Recall.",
  },
  {
    id: 8,
    title: "Bored by Page Three",
    category: "Problem-Solution",
    mood: "frustrated",
    tone: "relief",
    // Pain: passive reading, attention dies. → Solution: match game + still flags weak.
    hook: "I'd read three lines and my brain was already back on the group chat.",
    c1f: "sess_match-full-8card-game_20s.mov",
    c1t: "Match mode in {{app}} keeps my hands and brain on the same task.",
    c2f: "int_flashcard-swipe-left-learning_3s.mov",
    c2t: "It still shows what I'm shaky on. That's Recall.",
  },
  {
    id: 9,
    title: "Felt Smart, Still Failed",
    category: "Problem-Solution",
    mood: "stress",
    tone: "truth",
    // Pain: false confidence. → Solution: chapter signal + subject map.
    hook: "I swore I knew the whole unit until the mock paper humiliated me.",
    c1f: "int_chapter-confidence-check_4s.mov",
    c1t: "{{app}} shows which chapters only felt strong on paper.",
    c2f: "int_subject-tabs-switch_6s.mov",
    c2t: "I can jump subjects without losing the thread. That's Recall.",
  },
  {
    id: 10,
    title: "App Graveyard",
    category: "Problem-Solution",
    mood: "frustrated",
    tone: "simplify",
    // Pain: tool overload, still opens TikTok. → Solution: one onboarding spine + progress.
    hook: "Five revision apps on my phone—and I still opened TikTok first.",
    c1f: "int_full-onboarding-flow_10s.mov",
    c1t: "{{app}} sets up cards, calendar, and streaks in one place—minutes, not lectures.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "One spine for the chaos. That's Recall.",
  },
  {
    id: 11,
    mood: "hype",
    tone: "gentle",
    hook: "POV: you get one wrong—and {{app}} handles it without the spiral.",
    c1f: "int_learn-mcq-wrong_4s.mov",
    c1t: "Wrong answers become data, not drama.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Recall keeps the quiz loop kind but honest.",
  },
  {
    id: 12,
    mood: "frustrated",
    tone: "intervention",
    hook: "Highlighting isn't studying—it's comfort food.",
    c1f: "int_flashcard-stack-swipe-3cards_7s.mov",
    c1t: "{{app}} forces me to produce answers, not nod along.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Recall is my anti-highlighter intervention.",
  },
  {
    id: 13,
    mood: "frustrated",
    tone: "time",
    hook: "Hand-typing flashcards was my procrastination in disguise.",
    c1f: "aha_ai-paste-text-generate_10s.mov",
    c1t: "Paste once—{{app}} builds the deck so I study, not format.",
    c2f: "sess_flashcards-5card-run_18s.mov",
    c2t: "Recall gave my evenings back.",
  },
  {
    id: 14,
    mood: "frustrated",
    tone: "truth",
    hook: "Sitting with no plan isn't discipline—it's hope.",
    c1f: "int_calendar-strip-tap-days_5s.mov",
    c1t: "{{app}} hands me one lane per day.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "Recall is the plan I'd never hold in my head alone.",
  },
  {
    id: 15,
    mood: "frustrated",
    tone: "clarity",
    hook: "My gut lied about what I actually knew.",
    c1f: "int_chapter-confidence-check_4s.mov",
    c1t: "{{app}} shows me the weak chapters—cold, honest signal.",
    c2f: "int_subject-tabs-switch_6s.mov",
    c2t: "Recall is the mirror, not the motivational poster.",
  },
  {
    id: 16,
    mood: "frustrated",
    tone: "simplify",
    hook: "I had five apps and zero clarity.",
    c1f: "int_full-onboarding-flow_10s.mov",
    c1t: "{{app}} onboards in minutes—cards, calendar, streaks in one place.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "One spine: Recall.",
  },
  {
    id: 17,
    mood: "relief",
    tone: "arc",
    hook: "I stopped lying to myself about what I revised.",
    c1f: "int_subject-tabs-switch_6s.mov",
    c1t: "{{app}} maps every chapter so I see the whole mess clearly.",
    c2f: "int_flashcard-stack-swipe-3cards_7s.mov",
    c2t: "Recall is boring—and that's why my grade moved.",
  },
  {
    id: 18,
    mood: "relief",
    tone: "leverage",
    hook: "I stopped worshipping hours logged and started worshipping reps.",
    c1f: "sess_learn-mcq-3question-run_15s.mov",
    c1t: "Ten honest MCQs beat three hours of rereading—{{app}} keeps it short.",
    c2f: "int_flashcard-swipe-left-learning_3s.mov",
    c2t: "Recall is brutally efficient.",
  },
  {
    id: 19,
    mood: "relief",
    tone: "glow",
    hook: "My revision looked aesthetic and felt hollow.",
    c1f: "aha_ai-pdf-upload-cards-appear_10s.mov",
    c1t: "PDF to questions in {{app}}—I stop hoarding pages.",
    c2f: "sess_match-full-8card-game_20s.mov",
    c2t: "Recall made review feel less like punishment.",
  },
  {
    id: 20,
    mood: "relief",
    tone: "habit",
    hook: "The hardest part was showing up again tomorrow.",
    c1f: "int_calendar-strip-tap-days_5s.mov",
    c1t: "{{app}} makes the next day obvious—I stop restarting from zero.",
    c2f: "sess_flashcards-5card-run_18s.mov",
    c2t: "Recall made consistency smaller and doable.",
  },
  {
    id: 21,
    mood: "relief",
    tone: "turningPoint",
    hook: "One app turned 'frazzled' into 'I actually study.'",
    c1f: "int_full-onboarding-flow_10s.mov",
    c1t: "Setup was fast—{{app}} didn't need a TED talk.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "Recall was the switch.",
  },
  {
    id: 22,
    mood: "hype",
    tone: "tip",
    hook: "Flip the card before your brain negotiates you out of it.",
    c1f: "int_flashcard-flip-answer_3s.mov",
    c1t: "Speed kills overthinking—{{app}} holds me to it.",
    c2f: "int_flashcard-swipe-right-know_3s.mov",
    c2t: "Recall is my three-second rule.",
  },
  {
    id: 23,
    mood: "hype",
    tone: "shortcut",
    hook: "Massive PDF lands—don't spiral. Upload.",
    c1f: "aha_ai-pdf-upload-cards-appear_10s.mov",
    c1t: "{{app}} turns panic pages into prompts for me.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Recall forces the quiz while shame is still honest.",
  },
  {
    id: 24,
    mood: "hype",
    tone: "micro",
    hook: "If five minutes feels impossible, {{app}} makes five minutes count.",
    c1f: "sess_flashcards-5card-run_18s.mov",
    c1t: "Five cards, close the app—that's a win I can repeat.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "Recall is proof micro beats zero.",
  },
  {
    id: 25,
    mood: "hype",
    tone: "paste",
    hook: "Stop romanticising busywork—paste your notes.",
    c1f: "aha_ai-paste-text-generate_10s.mov",
    c1t: "{{app}} kills formatting—I study the questions.",
    c2f: "sess_learn-mcq-3question-run_15s.mov",
    c2t: "Recall rewards paste over pride.",
  },
  {
    id: 26,
    mood: "hype",
    tone: "game",
    hook: "Yes—game mode can still be study.",
    c1f: "sess_match-full-8card-game_20s.mov",
    c1t: "Timers and pairs hide spaced repetition—{{app}} keeps me honest.",
    c2f: "int_flashcard-swipe-left-learning_3s.mov",
    c2t: "Recall match mode is my guilty pleasure that works.",
  },
  {
    id: 27,
    mood: "hype",
    tone: "listicle",
    hook: "Three exam-season truths—last one is {{app}}.",
    c1f: "aha_ai-paste-text-generate_10s.mov",
    c1t: "Paste beats typing cards—I save hours.",
    c2f: "int_calendar-strip-tap-days_5s.mov",
    c2t: "Schedules beat motivation—Recall does both.",
  },
  {
    id: 28,
    mood: "hype",
    tone: "flex",
    hook: "When mates ask how I passed—it's not magic, it's {{app}} reps.",
    c1f: "sess_learn-mcq-3question-run_15s.mov",
    c1t: "Five honest minutes most days—not a heroic cram.",
    c2f: "int_revision-checkbox-complete_4s.mov",
    c2t: "Recall is the boring answer nobody wants to hear.",
  },
  {
    id: 29,
    mood: "hype",
    tone: "exam",
    hook: "Exam season needs one app that respects your time.",
    c1f: "int_subject-tabs-switch_6s.mov",
    c1t: "{{app}} sorts subjects so I stop bouncing tabs.",
    c2f: "aha_ai-pdf-upload-cards-appear_10s.mov",
    c2t: "Recall is what I recommend before results day.",
  },
  {
    id: 30,
    mood: "hype",
    tone: "chaotic",
    hook: "If teachers knew how fast {{app}} turns notes into cards… I'd still use Recall.",
    c1f: "aha_ai-paste-text-generate_10s.mov",
    c1t: "Paste, generate, argue with the deck—done.",
    c2f: "sess_match-full-8card-game_20s.mov",
    c2t: "Recall is my chaos-friendly study hack.",
  },
];

const EXPANSIONS = Object.fromEntries(
  SPECS.map((s) => [
    s.id,
    {
      title: s.title,
      category: s.category,
      musicMood: s.mood,
      storyTone: s.tone,
      hook: {
        ...(s.bg ? hookTopWithBackground(s.hook, s.bg) : hookTop(s.hook)),
        ...(s.aiPrompt ? { aiVideoPrompt: s.aiPrompt } : {}),
      },
      clips: [clip(s.c1f, s.c1t), clip(s.c2f, s.c2t)],
    },
  ]),
);
const base = JSON.parse(fs.readFileSync(outPath, "utf8"));
for (const v of base) {
  const ex = EXPANSIONS[v.id];
  if (ex) {
    if (ex.title) v.title = ex.title;
    if (ex.category) v.category = ex.category;
    v.musicMood = ex.musicMood;
    v.storyTone = ex.storyTone;
    v.hook = ex.hook;
    v.clips = ex.clips;
  }
}
fs.writeFileSync(outPath, JSON.stringify(base, null, 2) + "\n");
console.log(
  "Patched",
  Object.keys(EXPANSIONS).length,
  "stories in",
  path.relative(process.cwd(), outPath),
);
