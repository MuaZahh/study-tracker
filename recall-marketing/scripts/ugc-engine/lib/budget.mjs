export function estimateCampaignCost(items) {
  return items.reduce((sum, item) => sum + Number(item.estimatedUsd ?? 0), 0);
}

export function assertProviderAllowed(budget, provider, estimatedUsd) {
  const config = budget.providers[provider];
  if (!config) {
    throw new Error(`Provider ${provider} is not configured in budget.json`);
  }
  if (!config.enabled) {
    throw new Error(`Provider ${provider} is disabled by budget.json`);
  }
  if (estimatedUsd > config.dailyUsd) {
    throw new Error(
      `Provider ${provider} estimate ${estimatedUsd} exceeds daily cap ${config.dailyUsd}`,
    );
  }
  if (estimatedUsd > budget.dailyUsd) {
    throw new Error(
      `Campaign estimate ${estimatedUsd} exceeds daily cap ${budget.dailyUsd}`,
    );
  }
}

export function assertCampaignBudget(budget, items) {
  const total = estimateCampaignCost(items);
  if (total > budget.dailyUsd) {
    throw new Error(`Campaign estimate ${total} exceeds daily cap ${budget.dailyUsd}`);
  }
  return total;
}
