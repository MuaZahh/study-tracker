import test from "node:test";
import assert from "node:assert/strict";
import { findAssetsForAngle, pickAppProofAssets } from "../lib/assets.mjs";

const assets = [
  {
    id: "calendar-strip",
    type: "screenRecording",
    features: ["today-plan"],
    angles: ["exam-panic"],
    durationMs: 5000,
    firstMeaningfulFrameMs: 400,
    quality: "candidate",
  },
  {
    id: "flashcards-run",
    type: "screenRecording",
    features: ["flashcard-review"],
    angles: ["flashcard-overload"],
    durationMs: 18000,
    firstMeaningfulFrameMs: 500,
    quality: "candidate",
  },
];

test("findAssetsForAngle filters by angle and type", () => {
  const result = findAssetsForAngle(assets, {
    angleId: "exam-panic",
    type: "screenRecording",
  });

  assert.deepEqual(result.map((asset) => asset.id), ["calendar-strip"]);
});

test("pickAppProofAssets returns assets matching requested features", () => {
  const result = pickAppProofAssets(assets, {
    angleId: "exam-panic",
    proofFeatures: ["today-plan"],
    count: 1,
  });

  assert.deepEqual(result.map((asset) => asset.id), ["calendar-strip"]);
});

test("pickAppProofAssets throws when no proof matches", () => {
  assert.throws(
    () =>
      pickAppProofAssets(assets, {
        angleId: "exam-panic",
        proofFeatures: ["past-paper"],
        count: 1,
      }),
    /No matching app proof assets/,
  );
});
