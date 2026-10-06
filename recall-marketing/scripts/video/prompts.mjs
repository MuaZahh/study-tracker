/**
 * prompts.mjs
 *
 * Maps each pain-point angle to its Seedance t2v prompt, hook caption,
 * problem beats, and demo workflow. Everything the generator needs per angle.
 *
 * Structure per angle:
 *   seedancePrompt  — exact text sent to Seedance t2v for the hook clip (0–2s)
 *   hookCaption     — text overlay on hook clip (lowercase, max 8 words, pain not app)
 *   mirrorBeat      — 1–2 lines reflecting the feeling back (2–4s)
 *   reframeBeat     — one line naming the real problem (4–6s)
 *   demoCaption     — overlay on screen recording (6–18s)
 *   demoWorkflow    — describes what the screen recording should show
 *   payCaption      — optional soft close caption (18–22s)
 */

export const VIDEO_PROMPTS = [
  {
    id: "decision-fatigue",
    angle: "Decision Fatigue",
    seedancePrompt:
      "student staring at a pile of open textbooks and notebooks on a desk, frozen and overwhelmed, slowly closing one book and leaning back, vertical 9:16, no text in frame, PG, UGC selfie camera style, natural daylight, bedroom study setup",
    hookCaption: "every subject feels urgent so i do nothing",
    mirrorBeat: "you opened your books\nlooked at eight subjects\nand chose none of them",
    reframeBeat: "it's not laziness. you just have no next step.",
    demoCaption: "the chapter i avoided is now the next one",
    demoWorkflow: "open home → today's revisions shows one chapter → tap it",
    payCaption: "one chapter. not everything.",
  },
  {
    id: "forgetting-loop",
    angle: "Forgetting Loop",
    seedancePrompt:
      "student reopening the same textbook chapter with a tired annoyed expression, shaking head slightly, vertical 9:16, no text in frame, PG, UGC bedroom study setup, warm evening light",
    hookCaption: "i revised it yesterday why is it gone already",
    mirrorBeat: "you revised it for an hour.\ncouldn't remember it the next day.",
    reframeBeat: "familiar is not the same as knowing it.",
    demoCaption: "it brings it back before i forget it",
    demoWorkflow: "log study session → confidence rating → future revisions scheduled",
    payCaption: "stops the guessing",
  },
  {
    id: "past-paper-graveyard",
    angle: "Past Paper Graveyard",
    seedancePrompt:
      "student circling a red mark at the top of a past paper with a pen, pausing and staring at it looking defeated, vertical 9:16, no text in frame, PG, UGC selfie style, natural daylight",
    hookCaption: "got 58 percent and still dont know what to fix",
    mirrorBeat: "you do the paper.\nyou write the mark at the top.\nand then you move on.",
    reframeBeat: "the score doesn't tell you what to fix.",
    demoCaption: "the mark becomes a plan",
    demoWorkflow: "add past paper → enter score → tag difficult chapters → weak chapters saved",
    payCaption: "recall just makes the next step obvious",
  },
  {
    id: "fake-confidence",
    angle: "Fake Confidence",
    seedancePrompt:
      "student nodding confidently at colourful revision notes, then face dropping when trying to remember something, looking unsure, vertical 9:16, no text in frame, PG, UGC style, natural light",
    hookCaption: "my notes said ready but my brain disagreed",
    mirrorBeat: "you read it 3 times.\nit felt familiar.\nthen the question came.",
    reframeBeat: "rereading gives you recognition. not memory.",
    demoCaption: "now it tests me instead of showing me",
    demoWorkflow: "open chapter → generate AI flashcards → start reviewing",
    payCaption: "stop rereading. start testing.",
  },
  {
    id: "setup-procrastination",
    angle: "Setup Procrastination",
    seedancePrompt:
      "student colour coding a revision timetable with markers on a desk, surrounded by sticky notes and planners but no open textbooks, looking slightly distracted, vertical 9:16, no text in frame, PG, UGC bedroom style, natural light",
    hookCaption: "spent an hour planning still havent revised anything",
    mirrorBeat: "the setup feels like studying.\nit isn't.",
    reframeBeat: "every minute organising is a minute not revising.",
    demoCaption: "set up in under 3 minutes",
    demoWorkflow: "onboard → add subject → first revision session appears",
    payCaption: "close the planner. open the chapter.",
  },
  {
    id: "easy-topic-trap",
    angle: "Easy Topic Trap",
    seedancePrompt:
      "student choosing one easy notebook from a pile and gently pushing the harder textbooks aside with a slightly guilty look, vertical 9:16, no text in frame, PG, UGC style, natural lighting",
    hookCaption: "3 exams this week and i keep revising the easiest topic",
    mirrorBeat: "you open your books.\npick the easiest subject.\nfeel productive.",
    reframeBeat: "comfort revision feels like studying. it isn't.",
    demoCaption: "the chapter i avoided is now first",
    demoWorkflow: "open home → today's revisions shows hard chapter at top → tap it",
    payCaption: "one chapter. not everything.",
  },
  {
    id: "night-before-panic",
    angle: "Night Before Panic",
    seedancePrompt:
      "student at desk at night surrounded by papers looking panicked at a phone showing a date close to exams, desk lamp the only light, overwhelmed expression, vertical 9:16, no text in frame, PG, UGC selfie style, dark room",
    hookCaption: "3 days before the exam and still no plan",
    mirrorBeat: "you open 6 subjects.\nstart none of them.\nclose the laptop.",
    reframeBeat: "panic is not a plan. it just feels like one.",
    demoCaption: "one chapter. not everything.",
    demoWorkflow: "open home → today's revisions shows one priority → tap it",
    payCaption: "recall just makes the next step obvious",
  },
  {
    id: "pretty-notes-problem",
    angle: "Pretty Notes Problem",
    seedancePrompt:
      "student showing neat colourful revision notes proudly then immediately looking confused when trying to recall something, face falling, vertical 9:16, no text in frame, PG, UGC style, natural light",
    hookCaption: "my notes looked incredible i blanked in the exam",
    mirrorBeat: "spent two hours making the notes perfect.\nblanked on every question.",
    reframeBeat: "you remembered the colour of the highlighter. not the content.",
    demoCaption: "turns my notes into flashcards instantly",
    demoWorkflow: "open chapter → generate AI flashcards → start reviewing",
    payCaption: "stop highlighting. start testing.",
  },
  {
    id: "blind-spots",
    angle: "Blind Spots",
    seedancePrompt:
      "student looking confident scanning through a textbook, then stopping and looking shocked at a specific page they'd never properly read, vertical 9:16, no text in frame, PG, UGC selfie style, natural daylight",
    hookCaption: "thought i knew the subject one chapter destroyed it",
    mirrorBeat: "felt ready for the exam.\none chapter destroyed the whole paper.",
    reframeBeat: "you don't know what you don't know. until the exam shows you.",
    demoCaption: "now i know exactly what's secretly weak",
    demoWorkflow: "open insights → weak chapters listed → tap the weakest",
    payCaption: "find the gap before the exam does.",
  },
  {
    id: "study-time-lies",
    angle: "Study Time Lies",
    seedancePrompt:
      "student at desk looking at phone then checking the clock and looking guilty, books open but untouched, vertical 9:16, no text in frame, PG, UGC selfie camera style, natural lighting",
    hookCaption: "sat at my desk for 3 hours and learned nothing",
    mirrorBeat: "3 hours at the desk.\nphone in hand for two of them.\ncalled it studying.",
    reframeBeat: "being near your books is not the same as revising.",
    demoCaption: "logs where the time actually went",
    demoWorkflow: "open timer → start session → save → session history appears",
    payCaption: "the timer knows the truth.",
  },
];

/** Look up a prompt by angle id. Throws if not found. */
export function getPrompt(id) {
  const prompt = VIDEO_PROMPTS.find((p) => p.id === id);
  if (!prompt) {
    const ids = VIDEO_PROMPTS.map((p) => p.id).join(", ");
    throw new Error(`Unknown angle id "${id}". Available: ${ids}`);
  }
  return prompt;
}
