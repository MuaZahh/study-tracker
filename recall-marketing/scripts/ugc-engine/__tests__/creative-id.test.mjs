import test from "node:test";
import assert from "node:assert/strict";
import { buildCreativeId, padVariant } from "../lib/creative-id.mjs";

test("padVariant creates two-digit IDs", () => {
  assert.equal(padVariant(1), "01");
  assert.equal(padVariant(12), "12");
});

test("buildCreativeId joins normalized creative fields", () => {
  const id = buildCreativeId({
    angleId: "Exam Panic",
    hookIndex: 3,
    personaIndex: 2,
    templateIndex: 1,
    date: "2026-05-05",
    variantIndex: 7,
  });

  assert.equal(id, "recall_exam-panic_h03_p02_t01_20260505_v07");
});
