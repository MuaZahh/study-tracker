import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { SecureStorage } from '@/src/lib/secureStorage';
import { useSubscription } from '@/src/components/common/SubscriptionContext';

// --- Storage keys ---
const KEY_OPEN_DAYS = 'upsell_open_days';
const KEY_7DAY_SHOWN = 'upsell_7day_shown';
const KEY_10SESSION_SHOWN = 'upsell_10session_shown';
const KEY_SESSIONS_COUNT = 'upsell_sessions_count';
const KEY_BANNER_DISMISSED_AT = 'upsell_banner_dismissed_at';

// --- Thresholds ---
const MILESTONE_DAYS = 7;
const SESSION_MILESTONE = 10;
const HOME_BANNER_DAYS = 14;

// DEBUG: Set to true to force-show all upsell modals regardless of state
const DEBUG_FORCE_SHOW = __DEV__ && false; // flip to true to test
const DEBUG_FORCE_MODAL = __DEV__ && false; // flip to true to test modal only
const BANNER_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface UpsellTriggers {
  shouldShowMilestoneModal: boolean;
  shouldShowStudySummaryBanner: boolean;
  shouldShowHomeBanner: boolean;
  dismissMilestoneModal: () => void;
  dismissStudySummaryBanner: () => void;
  dismissHomeBanner: () => void;
  recordAppOpen: () => void;
  recordStudySessionComplete: () => void;
}

function getTodayString(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseOpenDays(raw: string | null): readonly string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useUpsellTriggers(): UpsellTriggers {
  const { isPro } = useSubscription();

  // Persisted state
  const [openDays, setOpenDays] = useState<readonly string[]>([]);
  const [sevenDayShown, setSevenDayShown] = useState(true); // default true to avoid flash
  const [tenSessionShown, setTenSessionShown] = useState(true);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [bannerDismissedAt, setBannerDismissedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Session-scoped refs to prevent re-showing after dismiss within same session
  const milestoneShownThisSession = useRef(false);
  const homeBannerShownThisSession = useRef(false);

  // Load all persisted values on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [rawDays, raw7Day, raw10Session, rawSessions, rawDismissed] =
        await Promise.all([
          SecureStorage.getItem(KEY_OPEN_DAYS),
          SecureStorage.getItem(KEY_7DAY_SHOWN),
          SecureStorage.getItem(KEY_10SESSION_SHOWN),
          SecureStorage.getItem(KEY_SESSIONS_COUNT),
          SecureStorage.getItem(KEY_BANNER_DISMISSED_AT),
        ]);
      if (cancelled) return;
      setOpenDays(parseOpenDays(rawDays));
      setSevenDayShown(raw7Day === 'true');
      setTenSessionShown(raw10Session === 'true');
      setSessionsCount(rawSessions ? parseInt(rawSessions, 10) || 0 : 0);
      setBannerDismissedAt(rawDismissed);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // --- Computed triggers ---

  const shouldShowMilestoneModal = useMemo(() => {
    if (__DEV__) {
      console.log('[upsell] milestone check:', {
        loaded, isPro, sevenDayShown, openDaysCount: openDays.length,
        threshold: MILESTONE_DAYS, shownThisSession: milestoneShownThisSession.current,
      });
    }
    if (DEBUG_FORCE_SHOW || DEBUG_FORCE_MODAL) return loaded && !milestoneShownThisSession.current;
    if (!loaded || isPro) return false;
    if (sevenDayShown) return false;
    if (milestoneShownThisSession.current) return false;
    return openDays.length >= MILESTONE_DAYS;
  }, [loaded, isPro, sevenDayShown, openDays]);

  const shouldShowStudySummaryBanner = useMemo(() => {
    if (__DEV__) {
      console.log('[upsell] summary banner check:', {
        loaded, isPro, tenSessionShown, sessionsCount, threshold: SESSION_MILESTONE,
      });
    }
    if (DEBUG_FORCE_SHOW) return loaded;
    if (!loaded || isPro) return false;
    if (tenSessionShown) return false;
    return sessionsCount >= SESSION_MILESTONE;
  }, [loaded, isPro, tenSessionShown, sessionsCount]);

  const shouldShowHomeBanner = useMemo(() => {
    if (__DEV__) {
      console.log('[upsell] home banner check:', {
        loaded, isPro, openDaysCount: openDays.length,
        threshold: HOME_BANNER_DAYS, shownThisSession: homeBannerShownThisSession.current,
        bannerDismissedAt,
      });
    }
    if (DEBUG_FORCE_SHOW) return loaded && !homeBannerShownThisSession.current;
    if (!loaded || isPro) return false;
    if (homeBannerShownThisSession.current) return false;
    if (openDays.length < HOME_BANNER_DAYS) return false;
    if (bannerDismissedAt) {
      const dismissedTime = new Date(bannerDismissedAt).getTime();
      if (!isNaN(dismissedTime) && Date.now() - dismissedTime < BANNER_COOLDOWN_MS) {
        return false;
      }
    }
    return true;
  }, [loaded, isPro, openDays, bannerDismissedAt]);

  // --- Actions ---

  const recordAppOpen = useCallback(async () => {
    const today = getTodayString();
    if (openDays.includes(today)) return;
    const updated = [...openDays, today];
    setOpenDays(updated);
    await SecureStorage.setItem(KEY_OPEN_DAYS, JSON.stringify(updated));
  }, [openDays]);

  const recordStudySessionComplete = useCallback(async () => {
    const updated = sessionsCount + 1;
    setSessionsCount(updated);
    await SecureStorage.setItem(KEY_SESSIONS_COUNT, String(updated));
  }, [sessionsCount]);

  const dismissMilestoneModal = useCallback(async () => {
    milestoneShownThisSession.current = true;
    setSevenDayShown(true);
    await SecureStorage.setItem(KEY_7DAY_SHOWN, 'true');
  }, []);

  const dismissStudySummaryBanner = useCallback(async () => {
    setTenSessionShown(true);
    await SecureStorage.setItem(KEY_10SESSION_SHOWN, 'true');
  }, []);

  const dismissHomeBanner = useCallback(async () => {
    homeBannerShownThisSession.current = true;
    const now = new Date().toISOString();
    setBannerDismissedAt(now);
    await SecureStorage.setItem(KEY_BANNER_DISMISSED_AT, now);
  }, []);

  return useMemo(
    () => ({
      shouldShowMilestoneModal,
      shouldShowStudySummaryBanner,
      shouldShowHomeBanner,
      dismissMilestoneModal,
      dismissStudySummaryBanner,
      dismissHomeBanner,
      recordAppOpen,
      recordStudySessionComplete,
    }),
    [
      shouldShowMilestoneModal,
      shouldShowStudySummaryBanner,
      shouldShowHomeBanner,
      dismissMilestoneModal,
      dismissStudySummaryBanner,
      dismissHomeBanner,
      recordAppOpen,
      recordStudySessionComplete,
    ],
  );
}
