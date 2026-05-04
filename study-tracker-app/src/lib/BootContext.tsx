import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import * as Sentry from '@sentry/react-native';
import { SecureStorage } from '@/src/lib/secureStorage';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { preloadAllSubjectData, type BootResult, type HomeData } from '@/src/lib/bootPreloader';
import { cacheClearAll } from '@/src/lib/dataCache';
import { perf } from '@/src/lib/perf';

// Cache the full display-ready boot result so the home screen can render
// immediately on next launch with real (stale) data while network refreshes.
const BOOT_CACHE_KEY = 'boot_result_cache';
// Legacy key — kept for migration/cleanup
const HOME_DATA_STORAGE_KEY = 'homeData_cache';

interface BootContextType {
  bootReady: boolean;
  bootData: BootResult | null;
  reboot: () => void;
}

const BootContext = createContext<BootContextType>({
  bootReady: false,
  bootData: null,
  reboot: () => {},
});

export const useBoot = () => useContext(BootContext);

/** Persist the display-ready boot result to SecureStorage, tagged with user ID. */
function persistBootResult(result: BootResult, userId: string) {
  try {
    const serializable = {
      userId,
      homeData: result.homeData,
      todayRevisions: result.todayRevisions,
      allSessions: result.allSessions,
      weeklyStats: result.weeklyStats,
      weeklyGoalHours: result.weeklyGoalHours,
      streak: result.streak,
      // insights/activeInsight are recomputed each boot — not cached
    };
    SecureStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(serializable)).catch((err) => {
      Sentry.captureException(err, { tags: { location: 'BootContext.persistBootResult' } });
    });
    // Also persist homeData separately for backwards compat
    SecureStorage.setItem(HOME_DATA_STORAGE_KEY, JSON.stringify(result.homeData)).catch((err) => {
      Sentry.captureException(err, { tags: { location: 'BootContext.persistHomeData' } });
    });
  } catch (err) {
    if (__DEV__) console.warn('[BootContext] persist failed:', err);
  }
}

export function BootProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { subjects, loading: subjectsLoading } = useSubjects();
  const [bootReady, setBootReady] = useState(false);
  const [bootData, setBootData] = useState<BootResult | null>(null);
  const bootVersion = useRef(0);
  const hasBooted = useRef(false);

  // ── Reset on sign-out / account deletion ──────────────────────────────
  useEffect(() => {
    if (!session) {
      bootVersion.current += 1;
      setBootData(null);
      setBootReady(false);
      hasBooted.current = false;
      cacheClearAll();
    }
  }, [session]);

  // ── Phase 1: Restore from cache for instant first paint ─────────────────
  // Reads the full cached BootResult so the home screen shows real stale data
  // (revisions, weekly stats, streak) while the network preload refreshes.
  // Cache is tagged with userId — discard if it belongs to a different user.
  useEffect(() => {
    if (bootReady || !session) return;
    SecureStorage.getItem(BOOT_CACHE_KEY).then((raw) => {
      if (!raw || bootReady) return;
      try {
        const cached = JSON.parse(raw);
        // Discard stale cache from a different user (prevents cross-account data flash)
        if (cached.userId && cached.userId !== session.user.id) {
          if (__DEV__) console.log('[BootContext] cache belongs to different user, discarding');
          SecureStorage.removeItem(BOOT_CACHE_KEY).catch((err) => {
            Sentry.captureException(err, { tags: { location: 'BootContext.cacheRemoval' } });
          });
          return;
        }
        setBootData({
          homeData: cached.homeData,
          todayRevisions: cached.todayRevisions ?? [],
          allSessions: cached.allSessions ?? [],
          weeklyStats: cached.weeklyStats ?? { revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0, lastWeekStudyTimeSeconds: 0 },
          weeklyGoalHours: cached.weeklyGoalHours ?? 10,
          streak: cached.streak ?? 0,
          insights: [],
          activeInsight: null,
        });
        setBootReady(true);
      } catch (err) {
        if (__DEV__) console.warn('[BootContext] cache parse failed, clearing:', err);
        SecureStorage.removeItem(BOOT_CACHE_KEY).catch((err2) => {
          Sentry.captureException(err2, { tags: { location: 'BootContext.cacheRemoval' } });
        });
      }
    });
  }, [session]);

  // ── Phase 2: Network preload (runs in background) ───────────────────────
  // Once subjects are available, fetch fresh data from Supabase.
  // If cache already unblocked the UI, this silently updates bootData.
  // If no cache existed, this sets bootReady=true when done.
  useEffect(() => {
    if (subjectsLoading) return;
    if (!session) {
      hasBooted.current = false;
      setBootReady(true);
      return;
    }
    if (subjects.length === 0) {
      const version = ++bootVersion.current;
      hasBooted.current = false;
      preloadAllSubjectData([], true)
        .then((result) => {
          if (bootVersion.current !== version) return;
          setBootData(result);
          persistBootResult(result, session.user.id);
          setBootReady(true);
        })
        .catch((err) => {
          console.error('[BootProvider] empty-subject preload failed:', err);
          Sentry.captureException(err, { tags: { location: 'BootProvider.emptySubjects' } });
          if (bootVersion.current !== version) return;
          setBootReady(true);
        });
      return;
    }
    if (hasBooted.current) return;
    hasBooted.current = true;

    const version = ++bootVersion.current;
    if (!bootData) {
      setBootReady(false);
    }
    perf.start('boot:network');
    preloadAllSubjectData(subjects, true)
      .then((result) => {
        if (bootVersion.current !== version) return;
        perf.end('boot:network');
        setBootData(result);
        setBootReady(true); // no-op if cache already set this
        persistBootResult(result, session?.user.id ?? '');
      })
      .catch((err) => {
        console.error('[BootProvider] preload failed:', err);
        Sentry.captureException(err, { tags: { location: 'BootProvider.preload' } });
        if (bootVersion.current !== version) return;
        setBootReady(true); // unblock even on failure
      });
  }, [subjectsLoading, session, subjects, bootReady, bootData]);

  const reboot = useMemo(() => {
    return () => {
      if (subjects.length === 0) return;
      const version = ++bootVersion.current;
      preloadAllSubjectData(subjects, true)
        .then((result) => {
          if (bootVersion.current !== version) return;
          setBootData(result);
          persistBootResult(result, session?.user.id ?? '');
        })
        .catch((err) => {
          console.error('[BootContext] reboot failed:', err);
          Sentry.captureException(err, { tags: { location: 'BootContext.reboot' } });
        });
    };
  }, [subjects]);

  const value = useMemo(
    () => ({ bootReady, bootData, reboot }),
    [bootReady, bootData, reboot]
  );

  return (
    <BootContext.Provider value={value}>
      {children}
    </BootContext.Provider>
  );
}
