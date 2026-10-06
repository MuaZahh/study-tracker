import type { PlatformOSType } from 'react-native';

export const REVENUECAT_ENTITLEMENT_ID = 'recall_plus';
export const REVENUECAT_LEGACY_ENTITLEMENT_IDS = ['Recall+'] as const;

export const REVENUECAT_PRODUCTS = {
  weekly: 'recall_plus_weekly',
  monthly: 'recall_plus_monthly',
  credits50: 'recall_50_credits',
  credits100: 'recall_100_credits',
} as const;

export const REVENUECAT_PACKAGE_IDS = {
  weekly: '$rc_weekly',
  monthly: '$rc_monthly',
  credits50: '$rc_custom_credits_50',
  credits100: '$rc_custom_credits_100',
} as const;

export type CreditPack = '50' | '100';
export type SubscriptionPlan = 'weekly' | 'monthly';

export interface RevenueCatPrices {
  weekly: string | null;
  monthly: string | null;
  credits50: string | null;
  credits100: string | null;
}

type EntitlementLike = {
  expirationDate?: string | null;
  willRenew?: boolean;
};

type PackageLike = {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    priceString?: string | null;
  };
};
type OfferingLike<TPackage extends PackageLike = PackageLike> = {
  availablePackages: readonly TPackage[];
} | null | undefined;

export function getRevenueCatApiKey(platform: PlatformOSType): string {
  const apiKey = platform === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? ''
    : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

  if (!apiKey || apiKey.includes('XXXXX')) return '';

  return apiKey;
}

function matchesStoreProductId(identifier: string, productId: string): boolean {
  return identifier === productId || identifier.startsWith(`${productId}:`);
}

export function findWeeklyPackage<TPackage extends PackageLike>(
  offering: OfferingLike<TPackage>,
): TPackage | null {
  if (!offering) return null;

  return (
    offering.availablePackages.find((p) => p.packageType === 'WEEKLY') ??
    offering.availablePackages.find((p) =>
      matchesStoreProductId(p.product.identifier, REVENUECAT_PRODUCTS.weekly),
    ) ??
    offering.availablePackages.find((p) => p.identifier === REVENUECAT_PACKAGE_IDS.weekly) ??
    null
  );
}

export function findMonthlyPackage<TPackage extends PackageLike>(
  offering: OfferingLike<TPackage>,
): TPackage | null {
  if (!offering) return null;

  return (
    offering.availablePackages.find((p) => p.packageType === 'MONTHLY') ??
    offering.availablePackages.find((p) =>
      matchesStoreProductId(p.product.identifier, REVENUECAT_PRODUCTS.monthly),
    ) ??
    null
  );
}

export function findSubscriptionPackage<TPackage extends PackageLike>(
  offering: OfferingLike<TPackage>,
  plan: SubscriptionPlan,
): TPackage | null {
  return plan === 'weekly' ? findWeeklyPackage(offering) : findMonthlyPackage(offering);
}

export function findCreditPackage<TPackage extends PackageLike>(
  offering: OfferingLike<TPackage>,
  pack: CreditPack,
): TPackage | null {
  if (!offering) return null;

  const productId = pack === '50'
    ? REVENUECAT_PRODUCTS.credits50
    : REVENUECAT_PRODUCTS.credits100;
  const packageId = pack === '50'
    ? REVENUECAT_PACKAGE_IDS.credits50
    : REVENUECAT_PACKAGE_IDS.credits100;

  return (
    offering.availablePackages.find((p) =>
      matchesStoreProductId(p.product.identifier, productId),
    ) ??
    offering.availablePackages.find((p) => p.identifier === packageId) ??
    null
  );
}

export function getOfferingPrices(offering: OfferingLike): RevenueCatPrices {
  const weeklyPackage = findWeeklyPackage(offering);
  const monthlyPackage = findMonthlyPackage(offering);
  const credits50Package = findCreditPackage(offering, '50');
  const credits100Package = findCreditPackage(offering, '100');

  return {
    weekly: weeklyPackage?.product.priceString ?? null,
    monthly: monthlyPackage?.product.priceString ?? null,
    credits50: credits50Package?.product.priceString ?? null,
    credits100: credits100Package?.product.priceString ?? null,
  };
}

export function getRecallPlusEntitlement<TEntitlement extends EntitlementLike>(
  activeEntitlements: Record<string, TEntitlement | undefined>,
): TEntitlement | undefined {
  return (
    activeEntitlements[REVENUECAT_ENTITLEMENT_ID] ??
    REVENUECAT_LEGACY_ENTITLEMENT_IDS
      .map((id) => activeEntitlements[id])
      .find(Boolean)
  );
}
