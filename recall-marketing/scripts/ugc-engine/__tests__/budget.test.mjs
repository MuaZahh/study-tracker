import test from "node:test";
import assert from "node:assert/strict";
import {
  assertCampaignBudget,
  assertProviderAllowed,
  estimateCampaignCost,
} from "../lib/budget.mjs";

const freeBudget = {
  dailyUsd: 0,
  monthlyUsd: 0,
  maxCostPerPreviewUsd: 0,
  maxCostPerFinalUsd: 0,
  requireApprovalAboveUsd: 0,
  providers: {
    manual: { enabled: true, dailyUsd: 0 },
    together: { enabled: false, dailyUsd: 0 },
  },
};

test("assertProviderAllowed accepts enabled free provider", () => {
  assert.doesNotThrow(() => assertProviderAllowed(freeBudget, "manual", 0));
});

test("assertProviderAllowed rejects disabled paid provider", () => {
  assert.throws(
    () => assertProviderAllowed(freeBudget, "together", 0.2),
    /disabled/,
  );
});

test("estimateCampaignCost totals variant provider costs", () => {
  const total = estimateCampaignCost([
    { provider: "manual", estimatedUsd: 0 },
    { provider: "manual", estimatedUsd: 0 },
  ]);

  assert.equal(total, 0);
});

test("estimateCampaignCost rejects missing estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual" }]),
    /missing estimate/,
  );
});

test("estimateCampaignCost rejects null estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: null }]),
    /missing estimate/,
  );
});

test("estimateCampaignCost accepts explicit zero estimates", () => {
  const total = estimateCampaignCost([{ provider: "manual", estimatedUsd: 0 }]);

  assert.equal(total, 0);
});

test("estimateCampaignCost rejects non-numeric estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: "bad" }]),
    /invalid estimate/,
  );
});

test("estimateCampaignCost rejects string zero estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: "0" }]),
    /invalid estimate/,
  );
});

test("estimateCampaignCost rejects empty string estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: "" }]),
    /invalid estimate/,
  );
});

test("estimateCampaignCost rejects whitespace string estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: "   " }]),
    /invalid estimate/,
  );
});

test("estimateCampaignCost rejects boolean estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: false }]),
    /invalid estimate/,
  );
});

test("estimateCampaignCost rejects negative estimates", () => {
  assert.throws(
    () => estimateCampaignCost([{ provider: "manual", estimatedUsd: -0.1 }]),
    /invalid estimate/,
  );
});

test("assertCampaignBudget rejects provider aggregate above provider cap", () => {
  const budget = {
    ...freeBudget,
    dailyUsd: 10,
    providers: {
      ...freeBudget.providers,
      openai: { enabled: true, dailyUsd: 1 },
    },
  };

  assert.throws(
    () =>
      assertCampaignBudget(budget, [
        { provider: "openai", estimatedUsd: 0.75 },
        { provider: "openai", estimatedUsd: 0.75 },
      ]),
    /Provider openai estimate 1.5 exceeds daily cap 1/,
  );
});

test("assertCampaignBudget accepts provider aggregate within provider cap", () => {
  const budget = {
    ...freeBudget,
    dailyUsd: 10,
    providers: {
      ...freeBudget.providers,
      openai: { enabled: true, dailyUsd: 2 },
    },
  };

  const total = assertCampaignBudget(budget, [
    { provider: "openai", estimatedUsd: 0.75 },
    { provider: "openai", estimatedUsd: 0.75 },
  ]);

  assert.equal(total, 1.5);
});
