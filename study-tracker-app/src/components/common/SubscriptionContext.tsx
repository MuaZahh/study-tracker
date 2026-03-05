import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';
import { supabase } from '@/src/lib/supabase';
import { useAuth } from './AuthContext';

// TODO: Replace with your real RevenueCat API keys
const REVENUECAT_IOS_KEY = 'appl_XXXXX';
const REVENUECAT_ANDROID_KEY = 'test_sRkLHblfqwWPYjTlgDouONxIhoo';

const AD_FREE_STORAGE_KEY = 'subscription:adFree';
const ENTITLEMENT_ID = 'ad_free';

// Skip RevenueCat if keys are placeholders or test keys (avoids native crashes in release builds)
const RC_API_KEY = Platform.OS === 'ios' ? REVENUECAT_IOS_KEY : REVENUECAT_ANDROID_KEY;
const RC_ENABLED = !RC_API_KEY.includes('XXXXX') && !RC_API_KEY.startsWith('test_');

interface SubscriptionContextType {
  isAdFree: boolean;
  purchaseRemoveAds: () => Promise<void>;
  restorePurchases: () => Promise<boolean>;
  devToggleAdFree?: () => void;
}

const SubscriptionContext = createContext<SubscriptionContextType>({
  isAdFree: false,
  purchaseRemoveAds: async () => {},
  restorePurchases: async () => false,
});

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isAdFree, setIsAdFree] = useState(false);
  const configuredRef = useRef(false);

  // Check if user has the ad_free entitlement and return the result
  const checkEntitlements = useCallback(async (): Promise<boolean> => {
    if (!RC_ENABLED) return false;
    try {
      const customerInfo = await Purchases.getCustomerInfo();
      const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
      const hasEntitlement = !!entitlement;
      setIsAdFree(hasEntitlement);
      AsyncStorage.setItem(AD_FREE_STORAGE_KEY, JSON.stringify(hasEntitlement)).catch(() => {});

      // Sync to Supabase if user has the entitlement
      if (hasEntitlement && user) {
        supabase.from('profiles').update({ is_ad_free: true }).eq('id', user.id).then();
      }
      return hasEntitlement;
    } catch {
      return false;
    }
  }, [user]);

  // On mount: restore from AsyncStorage (instant), then configure RevenueCat once
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // 1. Restore from local cache
      try {
        const cached = await AsyncStorage.getItem(AD_FREE_STORAGE_KEY);
        if (cached !== null && !cancelled) {
          setIsAdFree(JSON.parse(cached));
        }
      } catch {}

      // 2. Initialize RevenueCat — configure only once, then use logIn for user changes
      if (RC_ENABLED) {
        try {
          if (!configuredRef.current) {
            await Purchases.configure({ apiKey: RC_API_KEY, appUserID: user?.id });
            configuredRef.current = true;
          } else if (user?.id) {
            await Purchases.logIn(user.id);
          }
        } catch {}
      }

      // 3. Check entitlements from RevenueCat, fall back to Supabase
      if (!cancelled) {
        const hasEntitlement = await checkEntitlements();

        // If RevenueCat says no (e.g. different Google account), check Supabase
        if (!hasEntitlement && user) {
          try {
            const { data } = await supabase
              .from('profiles')
              .select('is_ad_free')
              .eq('id', user.id)
              .single();
            if (data?.is_ad_free && !cancelled) {
              setIsAdFree(true);
              AsyncStorage.setItem(AD_FREE_STORAGE_KEY, JSON.stringify(true)).catch(() => {});
            }
          } catch {}
        }
      }
    };

    if (user) {
      init();
    } else {
      setIsAdFree(false);
      AsyncStorage.removeItem(AD_FREE_STORAGE_KEY).catch(() => {});
      // Log out from RevenueCat so the next user starts fresh
      if (RC_ENABLED && configuredRef.current) {
        Purchases.logOut().catch(() => {});
      }
    }

    return () => { cancelled = true; };
  }, [user, checkEntitlements]);

  const purchaseRemoveAds = useCallback(async () => {
    if (!RC_ENABLED) throw new Error('Purchases not configured');
    const offerings = await Purchases.getOfferings();
    const pkg = offerings.current?.availablePackages[0];
    if (!pkg) throw new Error('No package available');

    await Purchases.purchasePackage(pkg);

    // Verify the entitlement is actually active after purchase
    await checkEntitlements();

    // Sync to Supabase
    if (user) {
      supabase.from('profiles').update({ is_ad_free: true }).eq('id', user.id).then();
    }
  }, [user, checkEntitlements]);

  const restorePurchases = useCallback(async (): Promise<boolean> => {
    if (!RC_ENABLED) return false;
    await Purchases.restorePurchases();
    const result = await checkEntitlements();
    return result;
  }, [checkEntitlements]);

  // Dev-only toggle to simulate ad-free state without a real purchase
  const devToggleAdFree = useCallback(() => {
    setIsAdFree((prev) => {
      const next = !prev;
      AsyncStorage.setItem(AD_FREE_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      isAdFree,
      purchaseRemoveAds,
      restorePurchases,
      ...(__DEV__ ? { devToggleAdFree } : {}),
    }),
    [isAdFree, purchaseRemoveAds, restorePurchases, devToggleAdFree]
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  return useContext(SubscriptionContext);
}
