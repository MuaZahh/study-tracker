import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Text, View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Fire, CheckCircle } from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { CalendarStrip } from '@/src/components/home/CalendarStrip';
import { RevisionCard, RevisionCardHeader, type RevisionItem } from '@/src/components/home/RevisionCard';
import { WeeklyAnalyticsCard } from '@/src/components/home/WeeklyAnalyticsCard';
// TodaysPlanCard + InsightsDashboardCard moved to Settings
import { AddSubjectModal } from '@/src/components/home/AddSubjectModal';
import { EditSubjectModal } from '@/src/components/home/ManageSubjectModal';
import type { EditSubjectUpdates } from '@/src/components/home/ManageSubjectModal';
import { useFAB } from '@/src/components/common/FABContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBoot } from '@/src/lib/BootContext';
import { Typography, ThemeColors, BorderRadius, FontFamily } from '@/src/constants/theme';
import { sw, sh } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import type { Subject, StudySession } from '@/src/types/database';
import { cacheInvalidate, cacheHas, cacheGet, cacheSet, cacheUpdate, onCacheUpdate } from '@/src/lib/dataCache';
import type { HomeData } from '@/src/lib/bootPreloader';
// CrossSubjectInsight type no longer needed on home screen
import type { TimerSession } from '@/src/types/database';
import { todayLocal } from '@/src/lib/dates';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';
import { HomeSkeleton } from '@/src/components/common/Skeleton';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setFABAction } = useFAB();
  const { subjects, loading: subjectsLoading, addSubject, refreshSubjects } = useSubjects();
  const { colors } = useTheme();
  const { bootReady, bootData, reboot } = useBoot();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [revisionsExpanded, setRevisionsExpanded] = useState(false);

  // ── State from boot data ───────────────────────────────────────────────
  const today = todayLocal();
  const [selectedDate, setSelectedDate] = useState(today);
  const [todayRevisions, setTodayRevisions] = useState<RevisionItem[]>([]);
  const [allSessions, setAllSessions] = useState<StudySession[]>([]);
  const [weeklyStats, setWeeklyStats] = useState({ revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0 });
  const [streak, setStreak] = useState(0);
  // activeInsight removed — InsightsDashboardCard replaces InsightCard

  // Build revisions for a given date from allSessions
  const buildRevisionsForDate = useCallback((sessions: StudySession[], date: string): RevisionItem[] => {
    const items: RevisionItem[] = [];
    for (const s of sessions) {
      const subject = subjects.find((sub) => sub.id === s.subject_id);
      if (!subject) continue;
      const colorEntry = resolveSubjectAccent(subject);
      for (const r of s.revisions) {
        if (r.date === date) {
          items.push({
            id: `${s.id}_${r.id}`,
            sessionId: s.id,
            revisionId: r.id,
            subjectId: subject.id,
            title: s.chapter_name,
            subject: subject.name,
            iconColor: colorEntry.accent,
            iconBg: colorEntry.accent + '1A',
            completed: r.completed,
          });
        }
      }
    }
    items.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return a.subject.localeCompare(b.subject);
    });
    return items;
  }, [subjects]);

  // Hydrate state from boot data when it arrives
  useEffect(() => {
    if (!bootData) return;
    setAllSessions(bootData.allSessions);
    setTodayRevisions(bootData.todayRevisions);
    setWeeklyStats(bootData.weeklyStats);
    setStreak(bootData.streak);
    // activeInsight no longer needed — InsightsDashboardCard replaces InsightCard
  }, [bootData]);

  // Revisions for the selected date
  const displayedRevisions = useMemo(() => {
    if (selectedDate === today) return todayRevisions;
    return buildRevisionsForDate(allSessions, selectedDate);
  }, [selectedDate, today, todayRevisions, allSessions, buildRevisionsForDate]);

  // Collapse revisions when switching dates
  useEffect(() => { setRevisionsExpanded(false); }, [selectedDate]);

  // Reset local state when subjects are cleared (e.g. sign-out / new user)
  useEffect(() => {
    if (subjects.length === 0 && !subjectsLoading) {
      setTodayRevisions([]);
      setWeeklyStats({ revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0 });
      setStreak(0);
    }
  }, [subjects, subjectsLoading]);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const scrollRef = useRef<ScrollView>(null);


  // Scroll to top when tab is focused
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  // Keep a ref to subjects so callbacks don't depend on it
  const subjectsRef = useRef(subjects);
  useEffect(() => { subjectsRef.current = subjects; }, [subjects]);

  // Helper: get start of week (Monday) as YYYY-MM-DD
  const getWeekStart = useCallback((todayStr: string) => {
    const d = new Date(todayStr + 'T00:00:00');
    const day = d.getDay();
    const diff = day === 0 ? 6 : day - 1;
    d.setDate(d.getDate() - diff);
    return d.toISOString().slice(0, 10);
  }, []);

  // Synchronously rebuild todayRevisions + weeklyStats from cache when sessions change.
  // This runs immediately when subject detail sets homeDirty, so data is ready
  // before the user navigates back — no visible loading delay.
  useEffect(() => {
    return onCacheUpdate((key) => {
      if (key !== 'homeDirty') return;
      cacheInvalidate('homeDirty');

      const currentSubjects = subjectsRef.current;
      const t = todayLocal();
      const weekStart = getWeekStart(t);

      // Rebuild allSessions + todayRevisions from cached session data
      const newAllSessions: StudySession[] = [];
      for (const s of currentSubjects) {
        const cached = cacheGet<StudySession[]>(`sessions:${s.id}`);
        if (cached) newAllSessions.push(...cached.data);
      }
      setAllSessions(newAllSessions);
      setTodayRevisions(buildRevisionsForDate(newAllSessions, t));

      // Rebuild weeklyStats
      let weekCompleted = 0;
      let weekTotal = 0;
      const activeDays = new Set<string>();
      for (const s of newAllSessions) {
        for (const r of s.revisions) {
          if (r.date >= weekStart && r.date <= t) {
            weekTotal++;
            if (r.completed) {
              weekCompleted++;
              activeDays.add(r.date);
            }
          }
        }
      }
      let weeklyStudyTime = 0;
      for (const s of currentSubjects) {
        const cached = cacheGet<TimerSession[]>(`timerSessions:${s.id}`);
        if (cached) {
          for (const ts of cached.data) {
            const d = ts.created_at.slice(0, 10);
            if (d >= weekStart && d <= t) weeklyStudyTime += ts.duration_seconds;
          }
        }
      }
      setWeeklyStats({
        revisionsCompleted: weekCompleted,
        revisionsTotal: weekTotal,
        daysActive: activeDays.size,
        studyTimeSeconds: weeklyStudyTime,
      });
    });
  }, [buildRevisionsForDate, getWeekStart]);

  // Track whether the home tab has been focused before
  const hasFocusedOnce = useRef(false);

  // FAB setup + reset selected date
  useFocusEffect(
    useCallback(() => {
      perf.end('nav:settings→home');
      perf.end('nav:subject→home');
      setFABAction(() => { setModalVisible(true); });

      // Reset selected date when returning from another tab
      if (hasFocusedOnce.current) {
        setSelectedDate(today);
      }
      hasFocusedOnce.current = true;

      return () => setModalVisible(false);
    }, [setFABAction])
  );

  // Refetch data when home tab regains focus — only if caches were invalidated
  const hasFetchedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (hasFetchedOnce.current) {
        const currentSubjects = subjectsRef.current;
        const needsNetworkFetch = currentSubjects.some(
          (s) => !cacheHas(`sessions:${s.id}`) || !cacheHas(`chapters:${s.id}`)
        );
        if (needsNetworkFetch) {
          // Cache was fully invalidated — need network
          reboot();
        } else if (!cacheHas('homeData')) {
          // homeData was invalidated — need to rebuild
          reboot();
        }
      }
      hasFetchedOnce.current = true;
    }, [reboot])
  );

  // Reload when subjects list changes
  const prevSubjectIds = useRef<string | null>(null);
  useEffect(() => {
    const ids = subjects.map((s) => s.id).join(',');
    if (prevSubjectIds.current === null) {
      prevSubjectIds.current = ids;
      return;
    }
    if (ids !== prevSubjectIds.current) {
      prevSubjectIds.current = ids;
      cacheInvalidate('homeData');
      reboot();
    }
  }, [subjects, reboot]);

  // Toggle revision handler — works for any selected date
  const handleToggleRevision = useCallback(async (compositeId: string) => {
    const item = displayedRevisions.find((r) => r.id === compositeId);
    if (!item) return;

    const newCompleted = !item.completed;
    const sortRevisions = (arr: RevisionItem[]) => {
      arr.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return a.subject.localeCompare(b.subject);
      });
      return arr;
    };

    // Optimistic update on allSessions (drives both today + other date views)
    setAllSessions((prev) =>
      prev.map((s) =>
        s.id === item.sessionId
          ? { ...s, revisions: s.revisions.map((r) => r.id === item.revisionId ? { ...r, completed: newCompleted } : r) }
          : s
      )
    );

    // If viewing today, also update todayRevisions for immediate feedback
    if (selectedDate === today) {
      setTodayRevisions((prev) =>
        sortRevisions(prev.map((r) => r.id === compositeId ? { ...r, completed: newCompleted } : r))
      );
    }

    // Also update weekly stats optimistically
    setWeeklyStats((prev) => ({
      ...prev,
      revisionsCompleted: prev.revisionsCompleted + (newCompleted ? 1 : -1),
    }));

    try {
      await db.toggleRevision(item.sessionId, item.revisionId, newCompleted);
      // Update sessions cache in-place so subject detail reads fresh data
      const cachedSessions = cacheGet<StudySession[]>(`sessions:${item.subjectId}`);
      if (cachedSessions) {
        cacheSet(`sessions:${item.subjectId}`, cachedSessions.data.map((s) =>
          s.id === item.sessionId
            ? { ...s, revisions: s.revisions.map((r) => r.id === item.revisionId ? { ...r, completed: newCompleted } : r) }
            : s
        ));
      }
      cacheUpdate<HomeData>('homeData', (prev) => {
        const dueMap = new Map(prev.dueMap);
        const currentDue = dueMap.get(item.subjectId) ?? 0;
        dueMap.set(item.subjectId, currentDue + (newCompleted ? -1 : 1));
        return {
          ...prev,
          dueMap: [...dueMap],
          dueTodayTotal: prev.dueTodayTotal + (newCompleted ? -1 : 1),
        };
      });
    } catch (e: any) {
      const msg = e?.message ?? e?.code ?? JSON.stringify(e);
      const isStale = msg?.includes('not found') || msg?.includes('Cannot coerce');

      if (isStale) {
        // Session was deleted (e.g. chapter removed) — remove stale revision from UI
        setAllSessions((prev) => prev.filter((s) => s.id !== item.sessionId));
        setTodayRevisions((prev) => prev.filter((r) => r.sessionId !== item.sessionId));
        setWeeklyStats((prev) => ({
          ...prev,
          revisionsCompleted: prev.revisionsCompleted + (newCompleted ? -1 : 1),
        }));
        cacheInvalidate(`sessions:${item.subjectId}`);
        cacheInvalidate('homeData');
      } else {
        // Genuine failure — revert optimistic update
        setAllSessions((prev) =>
          prev.map((s) =>
            s.id === item.sessionId
              ? { ...s, revisions: s.revisions.map((r) => r.id === item.revisionId ? { ...r, completed: !newCompleted } : r) }
              : s
          )
        );
        if (selectedDate === today) {
          setTodayRevisions((prev) =>
            sortRevisions(prev.map((r) => r.id === compositeId ? { ...r, completed: !newCompleted } : r))
          );
        }
        setWeeklyStats((prev) => ({
          ...prev,
          revisionsCompleted: prev.revisionsCompleted + (newCompleted ? -1 : 1),
        }));
        // Revert sessions cache too
        const revertCached = cacheGet<StudySession[]>(`sessions:${item.subjectId}`);
        if (revertCached) {
          cacheSet(`sessions:${item.subjectId}`, revertCached.data.map((s) =>
            s.id === item.sessionId
              ? { ...s, revisions: s.revisions.map((r) => r.id === item.revisionId ? { ...r, completed: !newCompleted } : r) }
              : s
          ));
        }
        // Revert homeData due count
        cacheUpdate<HomeData>('homeData', (prev) => {
          const dueMap = new Map(prev.dueMap);
          const currentDue = dueMap.get(item.subjectId) ?? 0;
          dueMap.set(item.subjectId, currentDue + (newCompleted ? 1 : -1));
          return {
            ...prev,
            dueMap: [...dueMap],
            dueTodayTotal: prev.dueTodayTotal + (newCompleted ? 1 : -1),
          };
        });
      }
      console.error('Failed to toggle revision:', msg);
    }
  }, [displayedRevisions, selectedDate, today]);

  const handleAddSubject = async (name: string, iconName: string, _code?: string, colorIndex?: number, customColor?: string) => {
    try {
      await addSubject(name, iconName, colorIndex, customColor);
      setModalVisible(false);
      reboot();
    } catch (error) {
      console.error('Failed to add subject:', error);
    }
  };

  const handleEditSubject = async (id: string, updates: EditSubjectUpdates) => {
    try {
      await db.updateSubject(id, {
        name: updates.name,
        icon_name: updates.icon_name,
        color_index: updates.color_index ?? null,
        custom_color: updates.custom_color ?? null,
      });
      await refreshSubjects();
      reboot();
    } catch (error) {
      console.error('Failed to update subject:', error);
    }
    setEditingSubject(null);
  };

  const isLoading = !bootReady || subjectsLoading || (subjects.length > 0 && !bootData);

  return (
    <ScreenBackground>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {isLoading ? (
          <HomeSkeleton />
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
          >
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.appTitle}>Recall</Text>
              {streak > 0 && (
                <View style={styles.streakPill}>
                  <Fire size={14} color={colors.orange} weight="fill" />
                  <Text style={styles.streakText}>{streak}</Text>
                </View>
              )}
            </View>

            {/* Calendar */}
            <CalendarStrip selectedDate={selectedDate} onSelectDate={setSelectedDate} />

            {/* Today's Revisions */}
            <View style={styles.revisionSection}>
              <RevisionCardHeader items={displayedRevisions} selectedDate={selectedDate} />
              {displayedRevisions.length === 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }}>
                  <CheckCircle size={20} color={colors.green} weight="fill" />
                  <Text style={{ ...Typography.body, fontFamily: FontFamily.semiBold, color: colors.green }}>No revisions today</Text>
                </View>
              ) : (
                <>
                  <RevisionCard
                    items={displayedRevisions.length > 4 && !revisionsExpanded
                      ? displayedRevisions.slice(0, 4)
                      : displayedRevisions}
                    onToggle={handleToggleRevision}
                    selectedDate={selectedDate}
                  />
                  {displayedRevisions.length > 4 && !revisionsExpanded && (
                    <TouchableOpacity
                      style={styles.seeAllRevisionsBtn}
                      onPress={() => setRevisionsExpanded(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.seeAllRevisionsText}>
                        See all {displayedRevisions.length} revisions
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>

            {/* Weekly Analytics */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Weekly Analytics</Text>
            </View>
            <WeeklyAnalyticsCard
              revisionsCompleted={weeklyStats.revisionsCompleted}
              revisionsTotal={weeklyStats.revisionsTotal}
              daysActive={weeklyStats.daysActive}
              studyTimeSeconds={weeklyStats.studyTimeSeconds}
              isVisible={true}
            />

            {/* Bottom spacer for tab bar */}
            <View style={{ height: sh(120) }} />
          </ScrollView>
        )}

        <AddSubjectModal
          visible={modalVisible}
          onSubmit={handleAddSubject}
          onClose={() => setModalVisible(false)}
        />
        <EditSubjectModal
          visible={editingSubject !== null}
          subject={editingSubject}
          onSave={handleEditSubject}
          onClose={() => setEditingSubject(null)}
        />
      </View>
    </ScreenBackground>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: sw(22),
      paddingTop: sh(16),
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: sh(20),
    },
    appTitle: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    streakPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      paddingVertical: sh(6),
      paddingHorizontal: sw(10),
    },
    streakText: {
      ...Typography.bodySmall,
      color: colors.orange,
    },
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.offWhite,
    },
    sectionHeader: {
      marginBottom: sh(12),
    },
    sectionTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    revisionSection: {
      marginTop: sh(12),
      marginBottom: sh(24),
    },
    seeAllRevisionsBtn: {
      alignItems: 'center',
      paddingVertical: sh(12),
      marginTop: sh(4),
      backgroundColor: colors.card,
      borderBottomLeftRadius: BorderRadius.lg,
      borderBottomRightRadius: BorderRadius.lg,
    },
    seeAllRevisionsText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
  });
