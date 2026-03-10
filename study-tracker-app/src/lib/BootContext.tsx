import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { preloadAllSubjectData, type BootResult, type HomeData } from '@/src/lib/bootPreloader';
import { perf } from '@/src/lib/perf';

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

export function BootProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { subjects, loading: subjectsLoading } = useSubjects();
  const [bootReady, setBootReady] = useState(false);
  const [bootData, setBootData] = useState<BootResult | null>(null);
  const bootVersion = useRef(0);
  const hasBooted = useRef(false);

  // Try to restore homeData from AsyncStorage for instant first paint
  useEffect(() => {
    if (bootReady || !session) return;
    AsyncStorage.getItem(HOME_DATA_STORAGE_KEY).then((raw) => {
      if (!raw || bootReady) return;
      try {
        const stored = JSON.parse(raw) as HomeData;
        setBootData({
          homeData: stored,
          todayRevisions: [],
          allSessions: [],
          weeklyStats: { revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0 },
          streak: 0,
          insights: [],
          activeInsight: null,
        });
      } catch (err) {
        console.warn('[BootContext] corrupted homeData cache — clearing:', err);
        AsyncStorage.removeItem(HOME_DATA_STORAGE_KEY).catch(() => {});
      }
    });
  }, [session]);

  // Run preloader once subjects are available — only once per session
  useEffect(() => {
    if (subjectsLoading) return;
    if (!session) {
      hasBooted.current = false;
      setBootReady(true);
      SplashScreen.hideAsync().catch(() => {});
      return;
    }
    if (subjects.length === 0) {
      setBootReady(true);
      setBootData(null);
      SplashScreen.hideAsync().catch(() => {});
      return;
    }
    // Only run initial boot once
    if (hasBooted.current) return;
    hasBooted.current = true;

    const version = ++bootVersion.current;
    perf.start('boot:initial');
    preloadAllSubjectData(subjects, true)
      .then((result) => {
        if (bootVersion.current !== version) return;
        perf.end('boot:initial');
        setBootData(result);
        setBootReady(true);
        SplashScreen.hideAsync().catch(() => {});
      })
      .catch((err) => {
        console.error('[BootProvider] preload failed:', err);
        if (bootVersion.current !== version) return;
        setBootReady(true);
        SplashScreen.hideAsync().catch(() => {});
      });
  }, [subjectsLoading, session, subjects]);

  const reboot = useMemo(() => {
    return () => {
      if (subjects.length === 0) return;
      const version = ++bootVersion.current;
      preloadAllSubjectData(subjects)
        .then((result) => {
          if (bootVersion.current !== version) return;
          setBootData(result);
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
