import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Text, View, StyleSheet, ActivityIndicator } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Clock } from 'lucide-react-native';
import { SwipeableCardStack } from '@/src/components/home/SwipeableCardStack';
import { CARD_WIDTH } from '@/src/components/home/SubjectCard';
import { AddSubjectModal } from '@/src/components/home/AddSubjectModal';
import { RenameSubjectModal } from '@/src/components/home/ManageSubjectModal';
import { useFAB } from '@/src/components/common/FABContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { ThemeColors } from '@/src/constants/theme';
import { Subject, StudySession, Chapter } from '@/src/types/database';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheGet, cacheSet, cacheInvalidate, onCacheUpdate } from '@/src/lib/dataCache';
import { ms, sh, SCREEN_WIDTH, SCREEN_HEIGHT } from '@/src/constants/responsive';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { maybeShowAd } from '@/src/services/adService';
import { todayLocal } from '@/src/lib/dates';

const HOME_DATA_STORAGE_KEY = 'homeData_cache';

const CARD_LEFT_MARGIN = (SCREEN_WIDTH - CARD_WIDTH) / 2;

interface HomeData {
  dueMap: [string, number][];
  progressMap: [string, { completed: number; total: number }][];
  dueTodayTotal: number;
}

export default function HomeScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const { setFABAction } = useFAB();
  const { subjects, loading: subjectsLoading, addSubject, deleteSubject, refreshSubjects } = useSubjects();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { isAdFree } = useSubscription();
  const [modalVisible, setModalVisible] = useState(false);
  const [renameSubject, setRenameSubject] = useState<Subject | null>(null);

  // Initialize from in-memory cache synchronously
  const cachedHome = useMemo(() => cacheGet<HomeData>('homeData'), []);
  const [dueCountMap, setDueCountMap] = useState<Map<string, number>>(
    () => cachedHome ? new Map(cachedHome.data.dueMap) : new Map()
  );
  const [dueTodayTotal, setDueTodayTotal] = useState(
    () => cachedHome?.data.dueTodayTotal ?? 0
  );
  const [chapterProgressMap, setChapterProgressMap] = useState<Map<string, { completed: number; total: number }>>(
    () => cachedHome ? new Map(cachedHome.data.progressMap) : new Map()
  );
  const [homeDataReady, setHomeDataReady] = useState(!!cachedHome);

  // Reset local state when subjects are cleared (e.g. sign-out / new user)
  useEffect(() => {
    if (subjects.length === 0 && !subjectsLoading) {
      setDueCountMap(new Map());
      setDueTodayTotal(0);
      setChapterProgressMap(new Map());
      setHomeDataReady(false);
    }
  }, [subjects, subjectsLoading]);

  // Restore homeData from AsyncStorage on cold start
  useEffect(() => {
    if (homeDataReady) return;
    if (!session) return; // Don't fetch data when not signed in
    perf.start('homeData:asyncStorage');
    AsyncStorage.getItem(HOME_DATA_STORAGE_KEY).then((raw) => {
      perf.end('homeData:asyncStorage');
      if (!raw) return;
      try {
        const stored = JSON.parse(raw) as HomeData;
        cacheSet<HomeData>('homeData', stored);
        setDueCountMap(new Map(stored.dueMap));
        setChapterProgressMap(new Map(stored.progressMap));
        setDueTodayTotal(stored.dueTodayTotal);
        setHomeDataReady(true);
      } catch { }
    });
  }, [session]);
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Hide splash once home data is fully loaded (or no subjects exist)
  useEffect(() => {
    if (!subjectsLoading && (homeDataReady || subjects.length === 0)) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [homeDataReady, subjectsLoading, subjects.length]);

  // Keep a ref to subjects so the data loader doesn't depend on it
  const subjectsRef = useRef(subjects);
  useEffect(() => { subjectsRef.current = subjects; }, [subjects]);

  // Listen for optimistic cache updates from the subject detail screen
  useEffect(() => {
    return onCacheUpdate((key) => {
      if (key === 'homeData') {
        const updated = cacheGet<HomeData>('homeData');
        if (updated) {
          setDueCountMap(new Map(updated.data.dueMap));
          setChapterProgressMap(new Map(updated.data.progressMap));
          setDueTodayTotal(updated.data.dueTodayTotal);
        }
      }
    });
  }, []);

  // FAB setup — separate effect, stable deps
  useFocusEffect(
    useCallback(() => {
      perf.end('nav:settings→home');
      perf.end('nav:subject→home');
      setFABAction(() => { setModalVisible(true); });
      return () => setModalVisible(false);
    }, [setFABAction])
  );

  // Fetch from network — only runs on mount and when subjects change
  const fetchSubjectData = useCallback(async () => {
    const currentSubjects = subjectsRef.current;
    if (currentSubjects.length === 0) return;

    // If cache is fresh, skip network entirely
    const cached = cacheGet<HomeData>('homeData');
    if (cached && !cached.isStale) {
      setHomeDataReady(true);
      return;
    }

    perf.start('homeData:network');
    const today = todayLocal();

    const results = await Promise.all(
      currentSubjects.map(async (subject) => {
        const sessionsCache = cacheGet<StudySession[]>(`sessions:${subject.id}`);
        const chaptersCache = cacheGet<Chapter[]>(`chapters:${subject.id}`);

        const [sessions, chapters] = await Promise.all([
          sessionsCache && !sessionsCache.isStale
            ? sessionsCache.data
            : db.fetchStudySessions(subject.id).then((d) => { cacheSet(`sessions:${subject.id}`, d); return d; }),
          chaptersCache && !chaptersCache.isStale
            ? chaptersCache.data
            : db.fetchChapters(subject.id).then((d) => { cacheSet(`chapters:${subject.id}`, d); return d; }),
        ]);

        let subjectDue = 0;
        for (const s of sessions) {
          for (const r of s.revisions) {
            if (!r.completed && r.date === today) subjectDue++;
          }
        }
        return {
          id: subject.id,
          due: subjectDue,
          completed: chapters.filter((ch) => ch.topicals_completed).length,
          total: chapters.length,
        };
      })
    );

    const dueMap = new Map<string, number>();
    const progressMap = new Map<string, { completed: number; total: number }>();
    let totalDueToday = 0;

    for (const r of results) {
      dueMap.set(r.id, r.due);
      totalDueToday += r.due;
      progressMap.set(r.id, { completed: r.completed, total: r.total });
    }

    const homeData: HomeData = {
      dueMap: [...dueMap],
      progressMap: [...progressMap],
      dueTodayTotal: totalDueToday,
    };
    cacheSet<HomeData>('homeData', homeData);
    AsyncStorage.setItem(HOME_DATA_STORAGE_KEY, JSON.stringify(homeData)).catch(() => { });

    perf.end('homeData:network');
    setDueCountMap(dueMap);
    setDueTodayTotal(totalDueToday);
    setChapterProgressMap(progressMap);
    setHomeDataReady(true);
  }, []);

  // Load on mount
  useEffect(() => {
    fetchSubjectData();
  }, [fetchSubjectData]);

  // Reload when subjects list changes (add/delete), not on initial load
  const prevSubjectIds = useRef<string | null>(null);
  useEffect(() => {
    const ids = subjects.map((s) => s.id).join(',');
    if (prevSubjectIds.current === null) {
      // Initial load — just record, don't refetch
      prevSubjectIds.current = ids;
      return;
    }
    if (ids !== prevSubjectIds.current) {
      prevSubjectIds.current = ids;
      cacheInvalidate('homeData');
      fetchSubjectData();
    }
  }, [subjects, fetchSubjectData]);

  const sortedSubjects = useMemo(() => {
    return [...subjects].sort((a, b) => {
      const aDue = dueCountMap.get(a.id) ?? 0;
      const bDue = dueCountMap.get(b.id) ?? 0;
      if (aDue > 0 && bDue === 0) return -1;
      if (aDue === 0 && bDue > 0) return 1;
      return 0;
    });
  }, [subjects, dueCountMap]);

  const lastNavTime = useRef(0);
  const handleSelectSubject = useCallback(async (subject: Subject) => {
    const now = Date.now();
    if (now - lastNavTime.current < 500) return;
    lastNavTime.current = now;
    await maybeShowAd(isAdFree);
    perf.start('nav:home→subject');
    router.push(`/(tabs)/(home)/subject/${subject.id}`);
  }, [router, isAdFree]);

  const handleAddSubject = async (name: string, iconName: string) => {
    try {
      await addSubject(name, iconName);
      setModalVisible(false);
    } catch (error) {
      console.error('Failed to add subject:', error);
    }
  };

  const handleManageSubject = useCallback((subject: Subject) => {
    alert('Manage Subject', undefined, [
      { text: 'Rename Subject', onPress: () => setRenameSubject(subject) },
      {
        text: 'Delete Subject',
        style: 'destructive',
        onPress: () => {
          alert(
            'Delete Subject',
            `Are you sure you want to delete "${subject.name}"? This will also delete all its chapters and past papers.`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await deleteSubject(subject.id);
                  } catch (error) {
                    console.error('Failed to delete subject:', error);
                  }
                },
              },
            ]
          );
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [deleteSubject]);

  const handleRenameSubject = async (id: string, newName: string) => {
    try {
      await db.updateSubject(id, { name: newName });
      await refreshSubjects();
    } catch (error) {
      console.error('Failed to rename subject:', error);
    }
    setRenameSubject(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Text style={styles.header}>Your Subjects</Text>

      {dueTodayTotal > 0 && (
        <View style={styles.banner}>
          <Clock size={ms(15)} color={colors.reminderAmber} strokeWidth={2.5} />
          <Text style={styles.bannerText}>
            {dueTodayTotal} revision{dueTodayTotal === 1 ? '' : 's'} due today
          </Text>
        </View>
      )}

      {(subjectsLoading && subjects.length === 0) || (subjects.length > 0 && !homeDataReady) ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.focusBlue} />
        </View>
      ) : (
        <SwipeableCardStack
          subjects={sortedSubjects}
          dueCountMap={dueCountMap}
          chapterProgressMap={chapterProgressMap}
          onSelectSubject={handleSelectSubject}
          onLongPressSubject={handleManageSubject}
        />
      )}
      <AddSubjectModal
        visible={modalVisible}
        onSubmit={handleAddSubject}
        onClose={() => setModalVisible(false)}
      />
      <RenameSubjectModal
        visible={renameSubject !== null}
        subject={renameSubject}
        onRename={handleRenameSubject}
        onClose={() => setRenameSubject(null)}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      fontSize: ms(28),
      fontWeight: '800',
      color: colors.primaryText,
      paddingLeft: CARD_LEFT_MARGIN,
      paddingRight: CARD_LEFT_MARGIN,
      paddingBottom: sh(12),
      marginTop: sh(20),
    },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ms(8),
      marginHorizontal: CARD_LEFT_MARGIN,
      marginBottom: sh(12),
      paddingHorizontal: 4,
    },
    bannerText: {
      fontSize: ms(14),
      fontWeight: '600',
      color: colors.reminderAmber,
      flexShrink: 1,
    },
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
