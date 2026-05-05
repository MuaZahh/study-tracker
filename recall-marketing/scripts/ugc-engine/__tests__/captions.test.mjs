import test from "node:test";
import assert from "node:assert/strict";
import { groupWordsIntoCaptions, transcriptToWords } from "../lib/captions.mjs";

test("transcriptToWords creates simple estimated word timings", () => {
  const words = transcriptToWords("Recall shows me what to revise today.", {
    startMs: 0,
    durationMs: 1800,
  });

  assert.equal(words.length, 7);
  assert.deepEqual(words[0], { word: "Recall", startMs: 0, endMs: 257 });
});

test("groupWordsIntoCaptions groups words into readable chunks", () => {
  const words = transcriptToWords(
    "Recall shows me what to revise today before I waste another hour.",
    { startMs: 0, durationMs: 3000 },
  );
  const groups = groupWordsIntoCaptions(words, { maxWords: 5 });

  assert.equal(groups.length, 3);
  assert.equal(groups[0].text, "Recall shows me what to");
  assert.equal(groups[1].text, "revise today before I waste");
  assert.equal(groups[2].text, "another hour.");
});
