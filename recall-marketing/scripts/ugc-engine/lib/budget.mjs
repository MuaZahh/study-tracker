export function estimateCampaignCost(items) {
  return items.reduce((sum, item) => sum + validateEstimate(item.estimatedUsd), 0);
}

export function assertProviderAllowed(budget, provider, estimatedUsd) {
  const config = budget.providers[provider];
  const estimate = validateEstimate(estimatedUsd);
  if (!config) {
    throw new Error(`Provider ${provider} is not configured in budget.json`);
  }
  if (!config.enabled) {
    throw new Error(`Provider ${provider} is disabled by budget.json`);
  }
  if (estimate > config.dailyUsd) {
    throw new Error(
      `Provider ${provider} estimate ${estimate} exceeds daily cap ${config.dailyUsd}`,
    );
  }
  if (estimate > budget.dailyUsd) {
    throw new Error(
      `Campaign estimate ${estimate} exceeds daily cap ${budget.dailyUsd}`,
    );
  }
}

export function assertCampaignBudget(budget, items) {
  let total = 0;
  const providerTotals = new Map();

  for (const item of items) {
    const provider = item.provider;
    const config = budget.providers[provider];
    const estimate = validateEstimate(item.estimatedUsd);

    if (!config) {
      throw new Error(`Provider ${provider} is not configured in budget.json`);
    }
    if (!config.enabled) {
      throw new Error(`Provider ${provider} is disabled by budget.json`);
    }

    total += estimate;
    providerTotals.set(provider, (providerTotals.get(provider) ?? 0) + estimate);
  }

  if (total > budget.dailyUsd) {
    throw new Error(`Campaign estimate ${total} exceeds daily cap ${budget.dailyUsd}`);
  }

  for (const [provider, providerTotal] of providerTotals.entries()) {
    const providerCap = budget.providers[provider].dailyUsd;
    if (providerTotal > providerCap) {
      throw new Error(
        `Provider ${provider} estimate ${providerTotal} exceeds daily cap ${providerCap}`,
      );
    }
  }

  return total;
}

function validateEstimate(estimatedUsd) {
  if (estimatedUsd == null) {
    throw new Error(`missing estimate ${estimatedUsd}`);
  }

  if (typeof estimatedUsd !== "number") {
    throw new Error(`invalid estimate ${estimatedUsd}`);
  }

  if (!Number.isFinite(estimatedUsd) || estimatedUsd < 0) {
    throw new Error(`invalid estimate ${estimatedUsd}`);
  }
  return estimatedUsd;
}
