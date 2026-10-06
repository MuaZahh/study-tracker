import {
  findCreditPackage,
  findMonthlyPackage,
  findSubscriptionPackage,
  findWeeklyPackage,
  getRecallPlusEntitlement,
  getRevenueCatApiKey,
  getOfferingPrices,
} from '../revenueCatConfig';

type MockPackage = {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    priceString: string;
  };
};

function pkg(
  identifier: string,
  packageType: string,
  productIdentifier: string,
  priceString = '$1.99',
): MockPackage {
  return {
    identifier,
    packageType,
    product: { identifier: productIdentifier, priceString },
  };
}

function offering(availablePackages: MockPackage[]) {
  return { availablePackages };
}

describe('revenueCatConfig', () => {
  it('finds the monthly package by package type', () => {
    const monthly = pkg('$rc_monthly', 'MONTHLY', 'some_store_id');
    const result = findMonthlyPackage(offering([
      pkg('$rc_custom_credits_50', 'CUSTOM', 'recall_50_credits'),
      monthly,
    ]));

    expect(result).toBe(monthly);
  });

  it('finds the monthly package when Google Play appends the base plan ID', () => {
    const monthly = pkg('$rc_custom_monthly', 'CUSTOM', 'recall_plus_monthly:monthly');
    const result = findMonthlyPackage(offering([monthly]));

    expect(result).toBe(monthly);
  });

  it('finds the weekly package by package type', () => {
    const weekly = pkg('$rc_weekly', 'WEEKLY', 'some_store_id');
    const result = findWeeklyPackage(offering([
      pkg('$rc_monthly', 'MONTHLY', 'recall_plus_monthly:monthly'),
      weekly,
    ]));

    expect(result).toBe(weekly);
  });

  it('finds the weekly package when Google Play appends the base plan ID', () => {
    const weekly = pkg('$rc_custom_weekly', 'CUSTOM', 'recall_plus_weekly:weekly');
    const result = findWeeklyPackage(offering([weekly]));

    expect(result).toBe(weekly);
  });

  it('finds the weekly package by package identifier fallback', () => {
    const weekly = pkg('$rc_weekly', 'CUSTOM', 'store_weekly');
    const result = findWeeklyPackage(offering([weekly]));

    expect(result).toBe(weekly);
  });

  it('routes findSubscriptionPackage to weekly or monthly based on plan', () => {
    const weekly = pkg('$rc_weekly', 'WEEKLY', 'recall_plus_weekly:weekly');
    const monthly = pkg('$rc_monthly', 'MONTHLY', 'recall_plus_monthly:monthly');
    const currentOffering = offering([weekly, monthly]);

    expect(findSubscriptionPackage(currentOffering, 'weekly')).toBe(weekly);
    expect(findSubscriptionPackage(currentOffering, 'monthly')).toBe(monthly);
  });

  it('finds credit packages by exact product ID', () => {
    const credits50 = pkg('$rc_custom_other_50', 'CUSTOM', 'recall_50_credits');
    const credits100 = pkg('$rc_custom_other_100', 'CUSTOM', 'recall_100_credits');
    const currentOffering = offering([credits50, credits100]);

    expect(findCreditPackage(currentOffering, '50')).toBe(credits50);
    expect(findCreditPackage(currentOffering, '100')).toBe(credits100);
  });

  it('finds credit packages by RevenueCat custom package ID fallback', () => {
    const credits50 = pkg('$rc_custom_credits_50', 'CUSTOM', 'store_50');
    const credits100 = pkg('$rc_custom_credits_100', 'CUSTOM', 'store_100');
    const currentOffering = offering([credits50, credits100]);

    expect(findCreditPackage(currentOffering, '50')).toBe(credits50);
    expect(findCreditPackage(currentOffering, '100')).toBe(credits100);
  });

  it('returns price strings for all configured packages', () => {
    const prices = getOfferingPrices(offering([
      pkg('$rc_weekly', 'WEEKLY', 'recall_plus_weekly:weekly', '£2.49'),
      pkg('$rc_monthly', 'MONTHLY', 'recall_plus_monthly:monthly', '£7.99'),
      pkg('$rc_custom_credits_50', 'CUSTOM', 'recall_50_credits', '$1.99'),
      pkg('$rc_custom_credits_100', 'CUSTOM', 'recall_100_credits', '$2.99'),
    ]));

    expect(prices).toEqual({
      weekly: '£2.49',
      monthly: '£7.99',
      credits50: '$1.99',
      credits100: '$2.99',
    });
  });

  it('treats placeholder API keys as missing', () => {
    const originalIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_XXXXX';

    expect(getRevenueCatApiKey('ios')).toBe('');

    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = originalIosKey;
  });

  it('finds the current and temporary legacy entitlement identifiers', () => {
    expect(getRecallPlusEntitlement({ recall_plus: { willRenew: true } })).toEqual({ willRenew: true });
    expect(getRecallPlusEntitlement({ 'Recall+': { willRenew: false } })).toEqual({ willRenew: false });
  });
});
