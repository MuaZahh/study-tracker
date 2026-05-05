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

test("transcriptToWords validates durationMs", () => {
  assert.throws(() => transcriptToWords("Recall", { durationMs: -1 }), /durationMs/);
  assert.throws(
    () => transcriptToWords("Recall", { durationMs: Number.NaN }),
    /durationMs/,
  );
  assert.throws(() => transcriptToWords("Recall", {}), /durationMs/);
});

test("transcriptToWords handles empty and zero duration transcripts", () => {
  assert.deepEqual(transcriptToWords("", { durationMs: 0 }), []);
  assert.deepEqual(transcriptToWords("Recall", { durationMs: 0 }), [
    { word: "Recall", startMs: 0, endMs: 0 },
  ]);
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

test("groupWordsIntoCaptions validates maxWords", () => {
  const words = transcriptToWords("Recall shows progress", {
    startMs: 0,
    durationMs: 300,
  });

  assert.throws(() => groupWordsIntoCaptions(words, { maxWords: 0 }), /maxWords/);
  assert.throws(() => groupWordsIntoCaptions(words, { maxWords: -1 }), /maxWords/);
  assert.throws(() => groupWordsIntoCaptions(words, { maxWords: 1.5 }), /maxWords/);
});
