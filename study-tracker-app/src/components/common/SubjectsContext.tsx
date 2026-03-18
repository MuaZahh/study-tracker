import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef, ReactNode } from 'react';
import { SecureStorage } from '@/src/lib/secureStorage';
import { Subject } from '@/src/types/database';
import { supabase } from '@/src/lib/supabase';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';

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
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const hasFetchedRef = useRef(false);

  // Restore from SecureStorage on mount (instant, no network)
  useEffect(() => {
    perf.start('subjects:asyncStorage');
    SecureStorage.getItem(STORAGE_KEY).then((raw) => {
      perf.end('subjects:asyncStorage');
      if (raw) {
        try {
          const cached = JSON.parse(raw) as Subject[];
          setSubjects(cached);
        } catch { }
      }
      // Always unblock loading — even with no cache, boot preloader can proceed
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, []);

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
      console.error('Failed to fetch subjects:', error);
    } finally {
      perf.end('subjects:network');
      setLoading(false);
    }
  }, []);

  // Listen for auth state — fetch subjects once on sign-in, clear on sign-out
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && s) {
        if (!hasFetchedRef.current) {
          hasFetchedRef.current = true;
          refreshSubjects();
        }
      } else if (event === 'SIGNED_OUT') {
        hasFetchedRef.current = false;
        setSubjects([]);
        persistSubjects([]);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshSubjects]);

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
      console.error('Failed to create subject:', error);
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
      console.error('Failed to delete subject:', error);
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
