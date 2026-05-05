import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed, estimateCampaignCost } from "../lib/budget.mjs";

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
