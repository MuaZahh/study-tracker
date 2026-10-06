import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from 'react';
import { SecureStorage } from '@/src/lib/secureStorage';
import { Subject } from '@/src/types/database';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';
import { useAuth } from '@/src/components/common/AuthContext';

const STORAGE_KEY = 'subjects_cache';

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

function persistSubjects(data: Subject[]) {
  SecureStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => { });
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

    let cancelled = false;
    /** Once the network fetch has applied authoritative data, late cache hydration must not clobber it. */
    let networkSubjectsApplied = false;
    setLoading(true);

    // Fast path: hydrate from disk so boot + tabs see the last-known list while
    // the network refresh runs — avoids indefinite home skeleton when fetch hangs.
    SecureStorage.getItem(STORAGE_KEY).then((raw) => {
      if (cancelled || raw == null || networkSubjectsApplied) return;
      try {
        const parsed = JSON.parse(raw) as Subject[];
        if (!Array.isArray(parsed) || parsed.length === 0) return;
        setSubjects(parsed);
        setLoading(false);
      } catch {
        /* ignore corrupt cache */
      }
    }).catch(() => { /* ignore */ });

    perf.start('subjects:network');
    db.fetchSubjects().then((data) => {
      if (cancelled) return;
      networkSubjectsApplied = true;
      perf.end('subjects:network');
      setSubjects(data);
      persistSubjects(data);
      setLoading(false);
    }).catch((error) => {
      if (cancelled) return;
      if (__DEV__) console.error('Failed to fetch subjects:', error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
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
        persistSubjects(data);
        return data;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to fetch subjects:', error);
    } finally {
      perf.end('subjects:network');
      setLoading(false);
    }
  }, []);

  const addSubject = useCallback(async (name: string, iconName: string, colorIndex?: number, customColor?: string) => {
    try {
      const sortOrder = subjects.length;
      const newSubject = await db.createSubject(name, iconName, sortOrder, colorIndex, customColor);
      setSubjects((prev) => {
        const next = [...prev, newSubject];
        persistSubjects(next);
        return next;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to create subject:', error);
      throw error;
    }
  }, []);

  const deleteSubject = useCallback(async (id: string) => {
    try {
      await db.deleteSubject(id);
      setSubjects((prev) => {
        const next = prev.filter((s) => s.id !== id);
        persistSubjects(next);
        return next;
      });
    } catch (error) {
      if (__DEV__) console.error('Failed to delete subject:', error);
      throw error;
    }
  }, []);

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
