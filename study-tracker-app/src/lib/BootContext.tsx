import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import { SecureStorage } from '@/src/lib/secureStorage';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { preloadAllSubjectData, type BootResult, type HomeData } from '@/src/lib/bootPreloader';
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

/** Persist the display-ready boot result to SecureStorage. */
function persistBootResult(result: BootResult) {
  try {
    const serializable = {
      homeData: result.homeData,
      todayRevisions: result.todayRevisions,
      allSessions: result.allSessions,
      weeklyStats: result.weeklyStats,
      streak: result.streak,
      // insights/activeInsight are recomputed each boot — not cached
    };
    SecureStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(serializable)).catch(() => {});
    // Also persist homeData separately for backwards compat
    SecureStorage.setItem(HOME_DATA_STORAGE_KEY, JSON.stringify(result.homeData)).catch(() => {});
  } catch { /* ignore serialization errors */ }
}

export function BootProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { subjects, loading: subjectsLoading } = useSubjects();
  const [bootReady, setBootReady] = useState(false);
  const [bootData, setBootData] = useState<BootResult | null>(null);
  const bootVersion = useRef(0);
  const hasBooted = useRef(false);

  // ── Phase 1: Restore from cache for instant first paint ─────────────────
  // Reads the full cached BootResult so the home screen shows real stale data
  // (revisions, weekly stats, streak) while the network preload refreshes.
  useEffect(() => {
    if (bootReady || !session) return;
    SecureStorage.getItem(BOOT_CACHE_KEY).then((raw) => {
      if (!raw || bootReady) return;
      try {
        const cached = JSON.parse(raw);
        setBootData({
          homeData: cached.homeData,
          todayRevisions: cached.todayRevisions ?? [],
          allSessions: cached.allSessions ?? [],
          weeklyStats: cached.weeklyStats ?? { revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0 },
          streak: cached.streak ?? 0,
          insights: [],
          activeInsight: null,
        });
        setBootReady(true);
      } catch {
        SecureStorage.removeItem(BOOT_CACHE_KEY).catch(() => {});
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
      // Don't mark ready until subjects have had a chance to load from network.
      // SubjectsProvider loads from cache first (may be empty), then fetches.
      // If subjects arrived once and are now 0, user genuinely has none.
      if (!hasBooted.current && bootReady) {
        // Cache already unblocked UI — nothing more to do
        return;
      }
      // If no cache unblocked us, wait for subjects to arrive
      if (!bootReady) return;
      return;
    }
    if (hasBooted.current) return;
    hasBooted.current = true;

    const version = ++bootVersion.current;
    perf.start('boot:network');
    preloadAllSubjectData(subjects, true)
      .then((result) => {
        if (bootVersion.current !== version) return;
        perf.end('boot:network');
        setBootData(result);
        setBootReady(true); // no-op if cache already set this
        persistBootResult(result);
      })
      .catch((err) => {
        console.error('[BootProvider] preload failed:', err);
        if (bootVersion.current !== version) return;
        setBootReady(true); // unblock even on failure
      });
  }, [subjectsLoading, session, subjects, bootReady]);

  const reboot = useMemo(() => {
    return () => {
      if (subjects.length === 0) return;
      const version = ++bootVersion.current;
      preloadAllSubjectData(subjects)
        .then((result) => {
          if (bootVersion.current !== version) return;
          setBootData(result);
          persistBootResult(result);
        })
        .catch((err) => {
          console.error('[BootContext] reboot failed:', err);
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
