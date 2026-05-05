import test from "node:test";
import assert from "node:assert/strict";
import {
  angleSchema,
  assetSchema,
  avatarSchema,
  budgetSchema,
  productProfileSchema,
  variantSchema,
} from "../lib/schemas.mjs";

test("productProfileSchema accepts Recall product defaults", () => {
  const parsed = productProfileSchema.parse({
    productName: "Recall",
    audience: "GCSE and A-level students",
    oneLinePromise: "Know exactly what to revise today.",
    positioning: "A revision app for exam season.",
    tone: ["student"],
    proofPoints: ["today's revision plan"],
    ctas: ["Try Recall"],
    bannedClaims: ["guaranteed grades"],
  });

  assert.equal(parsed.productName, "Recall");
});

test("angleSchema requires an id and proof features", () => {
  assert.throws(
    () =>
      angleSchema.parse({
        name: "Exam Panic",
        pain: "No plan",
        audience: "Students",
        promise: "A plan",
        proofFeatures: [],
        emotionalArc: ["skeptical"],
        objection: "Another app",
        cta: "Try Recall",
      }),
    /id/,
  );
});

test("assetSchema accepts tagged media assets", () => {
  const parsed = assetSchema.parse({
    id: "calendar-strip",
    type: "screenRecording",
    file: "creative/fixtures/calendar-strip-fixture.mp4",
    features: ["today-plan"],
    angles: ["exam-panic"],
    durationMs: 5000,
    firstMeaningfulFrameMs: 400,
    quality: "candidate",
    notes: "test",
  });

  assert.equal(parsed.type, "screenRecording");
});

test("avatarSchema accepts manual avatar definitions", () => {
  const parsed = avatarSchema.parse({
    id: "manual-student-01",
    provider: "manual",
    displayName: "Manual Student Clip",
    style: "student selfie",
    defaultClipAssetId: "manual-creator-fixture",
    allowedUsage: "local-development",
    status: "active",
  });

  assert.equal(parsed.provider, "manual");
});

test("budgetSchema starts as free-only", () => {
  const parsed = budgetSchema.parse({
    dailyUsd: 0,
    monthlyUsd: 0,
    maxCostPerPreviewUsd: 0,
    maxCostPerFinalUsd: 0,
    requireApprovalAboveUsd: 0,
    providers: {
      manual: { enabled: true, dailyUsd: 0 },
      together: { enabled: false, dailyUsd: 0 },
    },
  });

  assert.equal(parsed.providers.manual.enabled, true);
});

test("variantSchema accepts generated creative variant shape", () => {
  const parsed = variantSchema.parse({
    creativeId: "recall_exam-panic_h01_p01_t01_20260505_v01",
    campaignId: "exam-panic-20260505",
    angleId: "exam-panic",
    hookId: "h01",
    personaId: "p01",
    templateId: "t01",
    status: "draft",
    script: {
      hook: "I thought this was just another revision app.",
      reaction: "It actually showed me what to revise today.",
      verdict: "This is worth trying before exams.",
      cta: "Try Recall",
    },
    media: {
      avatarAssetId: "manual-creator-fixture",
      appProofAssetIds: ["calendar-strip"],
    },
    captions: {
      style: "roundedTextbox",
    },
    timestamps: {
      createdAt: "2026-05-05T00:00:00.000Z",
      updatedAt: "2026-05-05T00:00:00.000Z",
    },
  });

  assert.equal(parsed.status, "draft");
});
