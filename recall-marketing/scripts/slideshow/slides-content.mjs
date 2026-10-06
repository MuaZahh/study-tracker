/**
 * slides-content.mjs
 *
 * Pain point: Decision Fatigue
 * Format: 3 slides only — hook → contrast → CTA (Recall as quiet punchline)
 * Voice: first-person, raw, personal. Never "you". Never name specific subjects.
 * Rule: Recall never appears before slide 3. Viewer connects the dots themselves.
 */

export const SLIDESHOWS = [
  {
    id: "five-minute-loop",
    angle: "Five Minute Loop",
    caption:
      "kept saying i'd start in 5 minutes. it was 11pm and i still hadn't opened a book 😭",
    hashtags:
      "#gcse #alevels #studytok #revision #examseason #recallapp #studymotivation",
    slides: [
      {
        text: "it was 11pm.\ni told myself 5 more minutes\nfor 3 hours straight.",
        textSize: "large",
      },
      {
        text: "passed every exam.\nnot because i worked harder.\nbecause i stopped deciding where to start.",
        textSize: "large",
      },
      {
        text: "i use this app called recall.\nit just tells me what to open.\ni stop deciding. i just start.",
        textSize: "large",
        isRecallSlide: true,
      },
    ],
  },
  {
    id: "everything-open-nothing-started",
    angle: "Everything Open Nothing Started",
    caption:
      "had every subject open on my desk. studied for 0 minutes 💀",
    hashtags:
      "#gcse #alevels #studytok #revision #recallapp #examtips #studyhabits",
    slides: [
      {
        text: "6 books open.\n3 tabs open.\nstudied for 0 minutes.",
        textSize: "large",
      },
      {
        text: "the setup wasn't the problem.\nhaving to choose where to start\nwas the problem.",
        textSize: "large",
      },
      {
        text: "recall tells me exactly\nwhat to revise next.\nno setup. no decisions. just open it.",
        textSize: "large",
        isRecallSlide: true,
      },
    ],
  },
  {
    id: "picked-the-wrong-subject",
    angle: "Picked The Wrong Subject",
    caption:
      "knew i was revising the wrong thing the whole time. did it anyway 😬",
    hashtags:
      "#gcse #alevels #studytok #revision #examtips #recallapp #studysmarter",
    slides: [
      {
        text: "i kept revising\nthe stuff i already knew.\nand called it studying.",
        textSize: "large",
      },
      {
        text: "the subject that was failing me\nsat there unopened.\ni just didn't want to look at it.",
        textSize: "large",
      },
      {
        text: "recall shows me\nwhat i'm actually weak on.\ni stopped hiding from it.",
        textSize: "large",
        isRecallSlide: true,
      },
    ],
  },
  {
    id: "made-a-timetable-instead",
    angle: "Made A Timetable Instead",
    caption:
      "spent an hour colour coding my revision plan. still hadn't touched a textbook 😭",
    hashtags:
      "#gcse #alevels #studytok #revision #recallapp #studyaesthetic #examseason",
    slides: [
      {
        text: "spent a full hour\ncolour coding my timetable.\nhadn't opened a single book.",
        textSize: "large",
      },
      {
        text: "the planning felt like progress.\ni knew it wasn't.\nbut it was easier than actually starting.",
        textSize: "large",
      },
      {
        text: "i use recall now.\njust tells me what to do today.\nno timetable needed.",
        textSize: "large",
        isRecallSlide: true,
      },
    ],
  },
  {
    id: "guilt-spiral",
    angle: "The Guilt Spiral",
    caption:
      "didn't start. felt guilty. felt worse. still didn't start 🔁",
    hashtags:
      "#gcse #alevels #studytok #revision #examstress #recallapp #studymotivation",
    slides: [
      {
        text: "didn't start.\nfelt guilty.\nfelt too guilty to start.\nrepeat.",
        textSize: "large",
      },
      {
        text: "it wasn't laziness.\ni just had no idea\nwhat to actually do first.",
        textSize: "large",
      },
      {
        text: "found this app called recall.\ngives me one thing to do next.\nthat's what broke the spiral.",
        textSize: "large",
        isRecallSlide: true,
      },
    ],
  },
];
