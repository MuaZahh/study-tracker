import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import Purchases, {
  LOG_LEVEL,
  PACKAGE_TYPE,
  CustomerInfo,
  PurchasesOffering,
  PurchasesPackage,
} from 'react-native-purchases';
import * as Sentry from '@sentry/react-native';
import { useAuth } from './AuthContext';
import { supabase } from '@/src/lib/supabase';

// ── Constants ────────────────────────────────────────────────────────────────

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

const ENTITLEMENT_ID = 'recall_plus';
type CreditPack = '50' | '100';
type SubscriptionPlan = 'monthly';

// ── Context type ─────────────────────────────────────────────────────────────

interface SubscriptionContextType {
  // Credit pools (from Supabase)
  aiCredits: number;
  purchasedCredits: number;
  totalCredits: number;

  // Profile name (fetched once at auth, updated on edit)
  profileName: string;
  setProfileName: (name: string) => void;

  // Subscription status
  isPro: boolean;
  proExpiresAt: string | null;
  willRenew: boolean;
  hasInsights: boolean;

  // Derived
  canGenerate: boolean;
  loading: boolean;

  // RevenueCat state
  offering: PurchasesOffering | null;
  isRevenueCatReady: boolean;

  // Actions
  purchasePackage: (pkg: PurchasesPackage) => Promise<void>;
  purchaseCredits: (pack: CreditPack) => Promise<void>;
  subscribe: (plan: SubscriptionPlan) => Promise<void>;
  restorePurchases: () => Promise<void>;
  refreshCredits: () => Promise<void>;
  refreshOfferings: () => Promise<void>;
  presentPaywall: () => Promise<boolean>;

}

const SubscriptionContext = createContext<SubscriptionContextType>({
  aiCredits: 0,
  purchasedCredits: 0,
  totalCredits: 0,
  profileName: '',
  setProfileName: () => {},
  isPro: false,
  proExpiresAt: null,
  willRenew: false,
  hasInsights: false,
  canGenerate: false,
  loading: true,
  offering: null,
  isRevenueCatReady: false,
  purchasePackage: async () => {},
  purchaseCredits: async () => {},
  subscribe: async () => {},
  restorePurchases: async () => {},
  refreshCredits: async () => {},
  refreshOfferings: async () => {},
  presentPaywall: async () => false,
});

export const useSubscription = () => useContext(SubscriptionContext);

// ── Helpers ──────────────────────────────────────────────────────────────────

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

// Note: is_pro and pro_expires_at are now synced exclusively via the RevenueCat
// webhook (service_role). The RLS trigger prevents client-side writes to these
// columns. The client only reads pro status from the Supabase profile.

// ── Provider ─────────────────────────────────────────────────────────────────

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  // Supabase profile state
  const [aiCredits, setAiCredits] = useState(0);
  const [purchasedCredits, setPurchasedCredits] = useState(0);
  const [profileName, setProfileName] = useState('');
  const [isPro, setIsPro] = useState(false);
  const [proExpiresAt, setProExpiresAt] = useState<string | null>(null);
  const [willRenew, setWillRenew] = useState(false);
  const [hasInsights, setHasInsights] = useState(false);
  const [loading, setLoading] = useState(true);

  // RevenueCat state
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [isRevenueCatReady, setIsRevenueCatReady] = useState(false);

  // Tracks whether RevenueCat has been configured in this process.
  // `Purchases.configure` must be called exactly once per app lifecycle;
  // identity changes after that go through `logIn` / `logOut`.
  const rcConfiguredRef = useRef<boolean>(false);
  const rcCurrentUserIdRef = useRef<string | null>(null);

  const totalCredits = aiCredits + purchasedCredits;
  const canGenerate = isPro || totalCredits > 0;

  // ── Fetch profile from Supabase ──────────────────────────────────────

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, ai_credits, purchased_credits, is_pro, pro_expires_at, credits_reset_at, has_insights')
        .eq('id', user.id)
        .single();
      if (error) {
        if (__DEV__) console.warn('[Subscription] fetchProfile error:', error.message);
        Sentry.captureException(new Error(`fetchProfile failed: ${error.message}`));
        return;
      }
      if (data) {
        const proActive =
          (data.is_pro ?? false) &&
          (data.pro_expires_at == null || new Date(data.pro_expires_at) > new Date());

        setProfileName(data.full_name ?? '');

        // Server-side monthly credit reset — atomic and tamper-proof.
        // The RPC checks if a reset is needed and performs it in one transaction.
        const dbAiCredits = data.ai_credits ?? 0;
        try {
          const { data: resetResult, error: resetErr } = await supabase.rpc('reset_monthly_credits_if_needed');
          if (resetErr) {
            Sentry.captureException(new Error(`Monthly credit reset RPC failed: ${resetErr.message}`));
            if (__DEV__) console.warn('[Subscription] Monthly credit reset RPC failed:', resetErr.message);
            setAiCredits(dbAiCredits);
          } else {
            const effectiveAiCredits = resetResult?.[0]?.ai_credits ?? dbAiCredits;
            setAiCredits(effectiveAiCredits);
          }
        } catch (resetRpcErr) {
          Sentry.captureException(resetRpcErr);
          if (__DEV__) console.warn('[Subscription] Monthly credit reset RPC threw:', resetRpcErr);
          setAiCredits(dbAiCredits);
        }

        // Never overwrite with a lower value — protects optimistic updates
        // until the webhook catches up in the DB
        setPurchasedCredits((prev) => Math.max(prev, data.purchased_credits ?? 0));
        setIsPro(proActive);
        setProExpiresAt(data.pro_expires_at ?? null);
        setHasInsights(data.has_insights ?? false);
      }
    } catch (err) {
      if (__DEV__) console.warn('[Subscription] fetchProfile failed:', err);
      Sentry.captureException(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // ── Configure RevenueCat + fetch offerings ───────────────────────────

  useEffect(() => {
    // User signed out: anonymize RevenueCat identity, clear local pro state.
    if (!user) {
      setLoading(false);
      setHasInsights(false);

      if (rcConfiguredRef.current && !isExpoGo()) {
        (async () => {
          try {
            await Purchases.logOut();
            Sentry.addBreadcrumb({
              category: 'revenuecat',
              message: 'Purchases.logOut on sign-out',
              level: 'info',
            });
          } catch (err) {
            if (__DEV__) console.warn('[Subscription] Purchases.logOut() failed:', err);
            Sentry.captureException(err);
          }
        })();
      }
      rcCurrentUserIdRef.current = null;
      return;
    }

    let cancelled = false;

    // Named listener reference — hoisted so cleanup can remove it
    const customerInfoListener = (info: CustomerInfo) => {
      if (cancelled) return;
      const entitlement = info.entitlements.active[ENTITLEMENT_ID];
      const active = !!entitlement;
      setIsPro(active);
      setProExpiresAt(entitlement?.expirationDate ?? null);
      setWillRenew(entitlement?.willRenew ?? true);

      // Pro status is synced via webhook (service_role) — no client-side write needed
    };

    (async () => {
      // Always fetch Supabase profile
      await fetchProfile();

      // Skip RevenueCat in Expo Go — native store not available
      if (isExpoGo()) {
        return;
      }

      const apiKey = Platform.OS === 'ios' ? IOS_KEY : ANDROID_KEY;
      if (!apiKey) {
        return;
      }

      // RevenueCat identity management:
      //   - First time this process: call Purchases.configure exactly once.
      //   - Subsequent user change (sign-out → sign-in, or account switch):
      //     logOut the previous identity, then logIn the new one.
      // `Purchases.configure` must NOT be called more than once.
      let configureOk = false;
      try {
        if (!rcConfiguredRef.current) {
          // Reduce RevenueCat log noise in dev — change to VERBOSE for purchase debugging
          if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.WARN);
          Purchases.configure({ apiKey, appUserID: user.id });
          rcConfiguredRef.current = true;
          rcCurrentUserIdRef.current = user.id;
          Sentry.addBreadcrumb({
            category: 'revenuecat',
            message: 'Purchases.configure on first mount',
            level: 'info',
          });
          configureOk = true;
        } else if (rcCurrentUserIdRef.current !== user.id) {
          // Identity change — swap RC user via logOut + logIn.
          try {
            await Purchases.logOut();
          } catch (logoutErr) {
            // logOut throws if already anonymous — safe to ignore but breadcrumb it.
            if (__DEV__) console.warn('[Subscription] Purchases.logOut() failed (continuing):', logoutErr);
            Sentry.addBreadcrumb({
              category: 'revenuecat',
              message: 'Purchases.logOut before logIn failed',
              level: 'warning',
            });
          }
          await Purchases.logIn(user.id);
          rcCurrentUserIdRef.current = user.id;
          Sentry.addBreadcrumb({
            category: 'revenuecat',
            message: 'Purchases.logIn on identity change',
            level: 'info',
          });
          configureOk = true;
        } else {
          // Same user, re-run of the effect (e.g. hot reload) — nothing to do.
          configureOk = true;
        }
      } catch (err) {
        if (__DEV__) console.warn('[Subscription] RevenueCat identity setup failed:', err);
        Sentry.captureException(err);
      }

      if (!configureOk) return;

      try {
        // Listen for customer info changes (subscription renewals, cancellations)
        Purchases.addCustomerInfoUpdateListener(customerInfoListener);

        // Fetch offerings with retry logic — transient network issues or cold-start
        // delays can cause the first call to fail.
        let offerings;
        try {
          offerings = await Purchases.getOfferings();
        } catch (firstErr) {
          if (__DEV__)
            console.warn('[Subscription] getOfferings() first attempt failed, retrying in 3s:', firstErr);
          // Retry once after 3s
          await new Promise((r) => setTimeout(r, 3000));
          try {
            offerings = await Purchases.getOfferings();
          } catch (retryErr) {
            Sentry.captureException(retryErr);
            if (__DEV__) console.warn('[Subscription] getOfferings retry failed:', retryErr);
            Sentry.addBreadcrumb({
              category: 'revenuecat',
              message: 'getOfferings failed after retry',
              level: 'warning',
            });
          }
        }

        // Process offerings result and log to Sentry
        if (offerings && !cancelled) {
          if (offerings.current) {
            setOffering(offerings.current);

            // Diagnostic breadcrumb — visible in Sentry for debugging purchase issues
            const pkgSummary = offerings.current.availablePackages.map((p) => ({
              id: p.identifier,
              productId: p.product.identifier,
              type: p.packageType,
              // priceString omitted from Sentry to avoid PII/region fingerprinting
            }));
            if (__DEV__) console.log('[Subscription] Offerings loaded:', JSON.stringify(pkgSummary));
            Sentry.addBreadcrumb({
              category: 'revenuecat',
              message: `Offerings loaded: ${offerings.current.availablePackages.length} packages`,
              data: { offeringId: offerings.current.identifier, packages: pkgSummary },
              level: 'info',
            });
          } else {
            if (__DEV__) console.warn('[Subscription] getOfferings() returned no current offering');
            Sentry.addBreadcrumb({
              category: 'revenuecat',
              message: `No current offering. All offerings: ${Object.keys(offerings.all).join(', ')}`,
              level: 'warning',
            });
          }
        }

        // Get initial customer info
        try {
          const info = await Purchases.getCustomerInfo();
          if (!cancelled) {
            const entitlement = info.entitlements.active[ENTITLEMENT_ID];
            setIsPro(!!entitlement);
            setProExpiresAt(entitlement?.expirationDate ?? null);
            setWillRenew(entitlement?.willRenew ?? true);

            // Pro status synced via webhook — no client-side write needed
          }
        } catch (err) {
          if (__DEV__) console.warn('[Subscription] getCustomerInfo failed:', err);
          Sentry.addBreadcrumb({ category: 'revenuecat', message: 'getCustomerInfo failed', level: 'warning' });
        }
        if (!cancelled) setIsRevenueCatReady(true);
      } catch (err) {
        if (__DEV__) console.warn('[Subscription] RevenueCat init failed:', err);
        Sentry.captureException(err);
      }
    })();

    return () => {
      cancelled = true;
      Purchases.removeCustomerInfoUpdateListener(customerInfoListener);
    };
  }, [user]);

  // ── Actions ──────────────────────────────────────────────────────────

  const refreshCredits = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  const refreshOfferings = useCallback(async () => {
    if (isExpoGo()) return;
    try {
      const offerings = await Purchases.getOfferings();
      if (offerings.current) {
        setOffering(offerings.current);
      }
    } catch (err) {
      if (__DEV__) console.warn('[Subscription] refreshOfferings failed:', err);
      Sentry.captureException(err);
    }
  }, []);

  const purchasePackageAction = useCallback(
    async (pkg: PurchasesPackage) => {
      if (isExpoGo()) throw new Error('Purchases unavailable in Expo Go');

      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        // Pro status synced via webhook — no client-side write needed

        const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
        setIsPro(!!entitlement);
        setProExpiresAt(entitlement?.expirationDate ?? null);
        setWillRenew(entitlement?.willRenew ?? true);

        // If this was a consumable (credit pack), update Supabase credits
        // RevenueCat webhooks should handle this, but we refresh as a fallback
        await fetchProfile();
      } catch (err: any) {
        if (err?.userCancelled) return;
        if (err?.code === 'OperationAlreadyInProgressError') return;
        Sentry.captureException(err, {
          extra: {
            action: 'purchasePackage',
            pkgId: pkg.identifier,
            productId: pkg.product.identifier,
          },
        });
        throw err;
      }
    },
    [user, fetchProfile],
  );

  const purchaseCreditsAction = useCallback(
    async (pack: CreditPack) => {
      if (isExpoGo()) throw new Error('Purchases unavailable in Expo Go');

      // Find the credit pack in the current offering
      if (!offering) throw new Error('No offerings available');

      const productId = pack === '50' ? 'recall_50_credits' : 'recall_100_credits';
      const packageLookupKey = pack === '50' ? '$rc_custom_credits_50' : '$rc_custom_credits_100';

      if (__DEV__) {
        console.log('[purchaseCredits] Looking for product:', productId, 'or package:', packageLookupKey);
        console.log('[purchaseCredits] Available packages:', offering.availablePackages.map((p) => ({
          id: p.identifier,
          productId: p.product.identifier,
          type: p.packageType,
        })));
      }

      // Search by product identifier first (exact, then prefix),
      // then fall back to package identifier (lookup key).
      const pkg =
        offering.availablePackages.find(
          (p) => p.product.identifier === productId,
        ) ??
        offering.availablePackages.find(
          (p) => p.product.identifier.startsWith(productId),
        ) ??
        offering.availablePackages.find(
          (p) => p.identifier === packageLookupKey,
        );

      if (!pkg) {
        const available = offering.availablePackages.map((p) => ({
          id: p.identifier,
          productId: p.product.identifier,
          type: p.packageType,
        }));
        Sentry.captureMessage(`Package ${productId} not found in offering`, {
          level: 'error',
          extra: { availablePackages: available, packageLookupKey },
        });
        throw new Error(`Package ${productId} not found in offering`);
      }

      try {
        await Purchases.purchasePackage(pkg);
        const creditAmount = pack === '50' ? 50 : 100;

        // Optimistically update local state — webhook handles the DB increment
        // Do NOT call increment RPC from client to avoid double-crediting
        setPurchasedCredits((prev) => prev + creditAmount);

        // Refresh from DB after a short delay to pick up webhook changes
        setTimeout(async () => {
          try { await fetchProfile(); } catch (err) {
            Sentry.captureException(err, { extra: { action: 'postPurchaseRefresh' } });
          }
        }, 3000);
      } catch (err: any) {
        if (err?.userCancelled) return;
        if (err?.code === 'OperationAlreadyInProgressError') return;
        if (__DEV__) console.error('[purchaseCredits] Error:', err?.message, err?.code, JSON.stringify(err));
        Sentry.captureException(err, {
          extra: {
            action: 'purchaseCredits',
            pack,
            pkgId: pkg.identifier,
            productId: pkg.product.identifier,
          },
        });
        throw err;
      }
    },
    [user, fetchProfile, offering],
  );

  const subscribeAction = useCallback(
    async (plan: SubscriptionPlan) => {
      if (isExpoGo()) throw new Error('Purchases unavailable in Expo Go');
      if (!offering) throw new Error('No offerings available');

      // Try by package type first, then fall back to product identifier prefix.
      // On Google Play, product.identifier may be "recall_plus_monthly:monthly"
      // (product ID + base plan ID), so we check with startsWith.
      const pkg =
        offering.availablePackages.find(
          (p) => p.packageType === PACKAGE_TYPE.MONTHLY,
        ) ??
        offering.availablePackages.find(
          (p) => p.product.identifier.startsWith('recall_plus_monthly'),
        );

      if (!pkg) {
        const available = offering.availablePackages.map((p) => ({
          id: p.identifier,
          productId: p.product.identifier,
          type: p.packageType,
        }));
        Sentry.captureMessage('Monthly package not found in offering', {
          level: 'error',
          extra: { availablePackages: available },
        });
        throw new Error('Monthly package not found in offering');
      }

      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        // Pro status synced via webhook — no client-side write needed

        const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
        setIsPro(!!entitlement);
        setProExpiresAt(entitlement?.expirationDate ?? null);
        setWillRenew(entitlement?.willRenew ?? true);
      } catch (err: any) {
        if (err?.userCancelled) return;
        if (err?.code === 'OperationAlreadyInProgressError') return;
        Sentry.captureException(err, {
          extra: {
            action: 'subscribe',
            plan,
            pkgId: pkg.identifier,
            productId: pkg.product.identifier,
          },
        });
        throw err;
      }
    },
    [user, offering],
  );

  const restorePurchasesAction = useCallback(async () => {
    if (isExpoGo()) throw new Error('Purchases unavailable in Expo Go');

    try {
      const info = await Purchases.restorePurchases();
      // Pro status synced via webhook — no client-side write needed

      const entitlement = info.entitlements.active[ENTITLEMENT_ID];
      setIsPro(!!entitlement);
      setProExpiresAt(entitlement?.expirationDate ?? null);
      setWillRenew(entitlement?.willRenew ?? true);

      // Refresh credits from server
      await fetchProfile();
    } catch (err: any) {
      if (err?.userCancelled) return;
      Sentry.captureException(err, { extra: { action: 'restorePurchases' } });
      throw err;
    }
  }, [user, fetchProfile]);

  const presentPaywallAction = useCallback(async (): Promise<boolean> => {
    if (isExpoGo()) {
      if (__DEV__) console.warn('[Subscription] Paywall unavailable in Expo Go');
      return false;
    }

    try {
      const RevenueCatUI = require('react-native-purchases-ui').default;
      const { PAYWALL_RESULT } = require('react-native-purchases-ui');

      const result = await RevenueCatUI.presentPaywallIfNeeded({
        requiredEntitlementIdentifier: ENTITLEMENT_ID,
      });

      switch (result) {
        case PAYWALL_RESULT.PURCHASED:
        case PAYWALL_RESULT.RESTORED:
          // Refresh state after successful purchase/restore
          const info = await Purchases.getCustomerInfo();
          // Pro status synced via webhook — no client-side write needed
          const entitlement = info.entitlements.active[ENTITLEMENT_ID];
          setIsPro(!!entitlement);
          setProExpiresAt(entitlement?.expirationDate ?? null);
          setWillRenew(entitlement?.willRenew ?? true);
          await fetchProfile();
          return true;
        default:
          return false;
      }
    } catch (err) {
      if (__DEV__) console.warn('[Subscription] presentPaywall failed:', err);
      Sentry.captureException(err as Error);
      return false;
    }
  }, [user, fetchProfile]);

  // ── Value ────────────────────────────────────────────────────────────

  const value = useMemo(
    () => ({
      aiCredits,
      purchasedCredits,
      totalCredits,
      profileName,
      setProfileName,
      isPro,
      proExpiresAt,
      willRenew,
      hasInsights,
      canGenerate,
      loading,
      offering,
      isRevenueCatReady,
      purchasePackage: purchasePackageAction,
      purchaseCredits: purchaseCreditsAction,
      subscribe: subscribeAction,
      restorePurchases: restorePurchasesAction,
      refreshCredits,
      refreshOfferings,
      presentPaywall: presentPaywallAction,
    }),
    [
      aiCredits, purchasedCredits, totalCredits, profileName, isPro, proExpiresAt, willRenew,
      hasInsights, canGenerate, loading, offering, isRevenueCatReady,
      purchasePackageAction, purchaseCreditsAction, subscribeAction,
      restorePurchasesAction, refreshCredits, refreshOfferings, presentPaywallAction,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}
