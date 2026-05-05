import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from 'react';
import { SecureStorage } from '@/src/lib/secureStorage';
import { Subject } from '@/src/types/database';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';
import { useAuth } from '@/src/components/common/AuthContext';

const STORAGE_KEY = 'subjects_cache';
const CACHE_UNBLOCK_TIMEOUT_MS = 2_500;

type PersistedSubjectsCache = {
  userId: string;
  subjects: Subject[];
};

interface SubjectsContextType {
  subjects: Subject[];
  loading: boolean;
  addSubject: (name: string, iconName: string, colorIndex?: number, customColor?: string) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  refreshSubjects: () => Promise<void>;
}

const SubjectsContext = createContext<SubjectsContextType>({
  subjects: [],
  loading: true,
  addSubject: async () => { },
  deleteSubject: async () => { },
  refreshSubjects: async () => { },
});

export const useSubjects = () => useContext(SubjectsContext);

function persistSubjects(data: Subject[], userId: string) {
  const payload: PersistedSubjectsCache = { userId, subjects: data };
  SecureStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => { });
}

function parseSubjectsCache(raw: string, userId: string): Subject[] | null {
  try {
    const parsed = JSON.parse(raw) as PersistedSubjectsCache | Subject[];

    // Backwards compatibility for the legacy unscoped array cache. Avoid
    // rendering it because it could belong to a previous account; the next
    // successful fetch will rewrite it with a userId tag.
    if (Array.isArray(parsed)) return null;

    if (parsed.userId !== userId || !Array.isArray(parsed.subjects)) return null;
    return parsed.subjects;
  } catch {
    return null;
  }
}

export function SubjectsProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch subjects only after auth resolves. Fetching before auth is ready can
  // briefly return an empty list, then race the boot preloader into rendering
  // the home skeleton for longer than intended during OAuth/dev launches.
  useEffect(() => {
    if (authLoading) return;
    if (!session) {
      setSubjects([]);
      setLoading(false);
      return;
    }

    const userId = session.user.id;
    let cancelled = false;
    let cacheRestored = false;
    let networkResolved = false;
    let unblockTimer: ReturnType<typeof setTimeout> | null = null;

    setLoading(true);

    // Poor-network launch path: restore the last known subject list before any
    // Supabase call finishes. BootContext can then render cached boot data or
    // an empty offline shell instead of holding the whole app on a request.
    SecureStorage.getItem(STORAGE_KEY).then((raw) => {
      if (cancelled || networkResolved || !raw) return;
      const cachedSubjects = parseSubjectsCache(raw, userId);
      if (!cachedSubjects) return;
      cacheRestored = true;
      setSubjects(cachedSubjects);
      setLoading(false);
    }).catch(() => {
      // Cache is an optimization; ignore read failures and let network decide.
    });

    // If there is no usable cache and the connection is stalling, still unblock
    // navigation quickly. Showing an offline/empty shell is better UX than an
    // app that appears unable to launch in a forest or on a train.
    unblockTimer = setTimeout(() => {
      if (cancelled || cacheRestored || networkResolved) return;
      setLoading(false);
    }, CACHE_UNBLOCK_TIMEOUT_MS);

    perf.start('subjects:network');
    db.fetchSubjects().then((data) => {
      if (cancelled) return;
      networkResolved = true;
      perf.end('subjects:network');
      setSubjects(data);
      persistSubjects(data, userId);
      setLoading(false);
    }).catch((error) => {
      if (cancelled) return;
      networkResolved = true;
      if (__DEV__) console.error('Failed to fetch subjects:', error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      if (unblockTimer) clearTimeout(unblockTimer);
    };
  }, [authLoading, session?.user.id]);

  const refreshSubjects = useCallback(async () => {
    perf.start('subjects:network');
    try {
      const data = await db.fetchSubjects();
      setSubjects((prev) => {
        const isSame =
          prev.length === data.length &&
          prev.every((s, i) =>
            s.id === data[i].id &&
            s.name === data[i].name &&
            s.sort_order === data[i].sort_order &&
            s.icon_name === data[i].icon_name &&
            s.color_index === data[i].color_index &&
            s.custom_color === data[i].custom_color
          );
        if (isSame) return prev;
        if (session?.user.id) persistSubjects(data, session.user.id);
        return data;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to fetch subjects:', error);
    } finally {
      perf.end('subjects:network');
      setLoading(false);
    }
  }, [session?.user.id]);

  const addSubject = useCallback(async (name: string, iconName: string, colorIndex?: number, customColor?: string) => {
    try {
      const sortOrder = subjects.length;
      const newSubject = await db.createSubject(name, iconName, sortOrder, colorIndex, customColor);
      setSubjects((prev) => {
        const next = [...prev, newSubject];
        if (session?.user.id) persistSubjects(next, session.user.id);
        return next;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to create subject:', error);
      throw error;
    }
  }, [subjects.length, session?.user.id]);

  const deleteSubject = useCallback(async (id: string) => {
    try {
      await db.deleteSubject(id);
      setSubjects((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (session?.user.id) persistSubjects(next, session.user.id);
        return next;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to delete subject:', error);
      throw error;
    }
  }, [session?.user.id]);

  const value = useMemo(
    () => ({ subjects, loading, addSubject, deleteSubject, refreshSubjects }),
    [subjects, loading, addSubject, deleteSubject, refreshSubjects]
  );

  return (
    <SubjectsContext.Provider value={value}>
      {children}
    </SubjectsContext.Provider>
  );
}
