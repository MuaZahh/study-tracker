import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { useAuth } from './AuthContext';
import { supabase } from '@/src/lib/supabase';

const FREE_GENERATION_LIMIT = 5;

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

const PRODUCT_IDS = {
  credits50: 'ai_credits_50',
  credits100: 'ai_credits_100',
  insights: 'unlock_insights',
} as const;

type CreditPack = '50' | '100';

interface SubscriptionContextType {
  aiCredits: number;
  hasInsights: boolean;
  freeGenerationsUsed: number;
  freeGenerationsRemaining: number;
  purchaseCredits: (pack: CreditPack) => Promise<void>;
  purchaseInsights: () => Promise<void>;
  restorePurchases: () => Promise<void>;
  refreshCredits: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextType>({
  aiCredits: 0,
  hasInsights: false,
  freeGenerationsUsed: 0,
  freeGenerationsRemaining: FREE_GENERATION_LIMIT,
  purchaseCredits: async () => {},
  purchaseInsights: async () => {},
  restorePurchases: async () => {},
  refreshCredits: async () => {},
});

export const useSubscription = () => useContext(SubscriptionContext);

/**
 * Try to import and configure RevenueCat.
 * Returns null if the SDK is unavailable (e.g. Expo Go).
 */
async function getRevenueCat() {
  try {
    const Purchases = (await import('react-native-purchases')).default;
    return Purchases;
  } catch {
    return null;
  }
}

async function configureRevenueCat(userId: string): Promise<void> {
  // Skip RevenueCat entirely in Expo Go — native store is not available
  const isExpoGo = Constants.appOwnership === 'expo';
  if (isExpoGo) return;

  const Purchases = await getRevenueCat();
  if (!Purchases) return;

  try {
    const apiKey = Platform.OS === 'ios' ? IOS_KEY : ANDROID_KEY;
    if (!apiKey) return;
    Purchases.configure({ apiKey });
    await Purchases.logIn(userId);
  } catch (err) {
    if (__DEV__) console.warn('[Subscription] RevenueCat configure failed:', err);
  }
}

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [aiCredits, setAiCredits] = useState(0);
  const [hasInsights, setHasInsights] = useState(false);
  const [freeGenerationsUsed, setFreeGenerationsUsed] = useState(0);

  const freeGenerationsRemaining = Math.max(
    0,
    FREE_GENERATION_LIMIT - freeGenerationsUsed,
  );

  // Fetch profile credits & insights from Supabase
  const fetchProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('ai_credits, has_insights')
        .eq('id', user.id)
        .single();
      if (error) {
        if (__DEV__) console.warn('[Subscription] fetchProfile error:', error.message);
        return;
      }
      if (data) {
        setAiCredits(data.ai_credits ?? 0);
        setHasInsights(data.has_insights ?? false);
      }
    } catch (err) {
      if (__DEV__) console.warn('[Subscription] fetchProfile failed:', err);
    }
  }, [user]);

  // Count free generations this month
  const fetchFreeGenerations = useCallback(async () => {
    if (!user) return;
    try {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const { count, error } = await supabase
        .from('ai_generations')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', monthStart);
      if (error) {
        if (__DEV__) console.warn('[Subscription] fetchFreeGenerations error:', error.message);
        return;
      }
      setFreeGenerationsUsed(count ?? 0);
    } catch (err) {
      if (__DEV__) console.warn('[Subscription] fetchFreeGenerations failed:', err);
    }
  }, [user]);

  // Initialize RevenueCat + fetch data on mount
  useEffect(() => {
    if (!user) return;
    configureRevenueCat(user.id);
    fetchProfile();
    fetchFreeGenerations();
  }, [user, fetchProfile, fetchFreeGenerations]);

  const refreshCredits = useCallback(async () => {
    await Promise.all([fetchProfile(), fetchFreeGenerations()]);
  }, [fetchProfile, fetchFreeGenerations]);

  const purchaseCredits = useCallback(
    async (pack: CreditPack) => {
      const Purchases = await getRevenueCat();
      if (!Purchases) {
        throw new Error('Purchases unavailable in Expo Go');
      }
      const productId =
        pack === '50' ? PRODUCT_IDS.credits50 : PRODUCT_IDS.credits100;
      try {
        await Purchases.purchaseProduct(productId);
        const creditAmount = pack === '50' ? 50 : 100;
        // Update Supabase profile after successful purchase
        if (user) {
          const { error } = await supabase
            .from('profiles')
            .update({ ai_credits: aiCredits + creditAmount })
            .eq('id', user.id);
          if (error) {
            if (__DEV__) console.warn('[Subscription] update credits error:', error.message);
          }
        }
        setAiCredits((prev) => prev + creditAmount);
      } catch (err: any) {
        // User cancelled — not an error
        if (err?.userCancelled) return;
        throw err;
      }
    },
    [user, aiCredits],
  );

  const purchaseInsights = useCallback(async () => {
    const Purchases = await getRevenueCat();
    if (!Purchases) {
      throw new Error('Purchases unavailable in Expo Go');
    }
    try {
      await Purchases.purchaseProduct(PRODUCT_IDS.insights);
      if (user) {
        const { error } = await supabase
          .from('profiles')
          .update({ has_insights: true })
          .eq('id', user.id);
        if (error) {
          if (__DEV__) console.warn('[Subscription] update insights error:', error.message);
        }
      }
      setHasInsights(true);
    } catch (err: any) {
      if (err?.userCancelled) return;
      throw err;
    }
  }, [user]);

  const restorePurchases = useCallback(async () => {
    const Purchases = await getRevenueCat();
    if (!Purchases) {
      throw new Error('Purchases unavailable in Expo Go');
    }
    try {
      const customerInfo = await Purchases.restorePurchases();
      const entitlements = customerInfo?.entitlements?.active ?? {};
      // Sync any restored entitlements back to Supabase
      if (user) {
        const updates: Record<string, unknown> = {};
        if (entitlements['insights']) {
          updates['has_insights'] = true;
          setHasInsights(true);
        }
        if (Object.keys(updates).length > 0) {
          await supabase.from('profiles').update(updates).eq('id', user.id);
        }
      }
      // Refresh credits from server to pick up any credit packs
      await fetchProfile();
    } catch (err: any) {
      if (err?.userCancelled) return;
      throw err;
    }
  }, [user, fetchProfile]);

  const value = useMemo(
    () => ({
      aiCredits,
      hasInsights,
      freeGenerationsUsed,
      freeGenerationsRemaining,
      purchaseCredits,
      purchaseInsights,
      restorePurchases,
      refreshCredits,
    }),
    [
      aiCredits,
      hasInsights,
      freeGenerationsUsed,
      freeGenerationsRemaining,
      purchaseCredits,
      purchaseInsights,
      restorePurchases,
      refreshCredits,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}
