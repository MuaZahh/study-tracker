import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Text, View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Fire, CheckCircle, RocketLaunch } from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { CalendarStrip } from '@/src/components/home/CalendarStrip';
import { RevisionCard, RevisionCardHeader, type RevisionItem } from '@/src/components/home/RevisionCard';
import { TodaysFocusCard } from '@/src/components/home/TodaysFocusCard';
import { AIInsightsCard } from '@/src/components/home/AIInsightsCard';
import { useAIInsights } from '@/src/lib/useAIInsights';
import { useUpsellTriggers } from '@/src/lib/useUpsellTriggers';
import { RecallPlusModal } from '@/src/components/common/RecallPlusModal';
import { RecallPlusBanner } from '@/src/components/home/RecallPlusBanner';
// TodaysPlanCard + InsightsDashboardCard moved to Settings
import { AddSubjectModal } from '@/src/components/home/AddSubjectModal';
import { EditSubjectModal } from '@/src/components/home/ManageSubjectModal';
import type { EditSubjectUpdates } from '@/src/components/home/ManageSubjectModal';
import { useFAB } from '@/src/components/common/FABContext';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBoot } from '@/src/lib/BootContext';
import { Typography, ThemeColors, BorderRadius, FontFamily, Spacing } from '@/src/constants/theme';
import { sw, sh, ms, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import type { Subject, StudySession, Flashcard } from '@/src/types/database';
import { cacheInvalidate, cacheHas, cacheGet, cacheSet, cacheUpdate, onCacheUpdate } from '@/src/lib/dataCache';
import type { HomeData } from '@/src/lib/bootPreloader';
// CrossSubjectInsight type no longer needed on home screen
import type { TimerSession } from '@/src/types/database';
import { todayLocal } from '@/src/lib/dates';
import * as db from '@/src/services/supabaseService';
import { perf } from '@/src/lib/perf';
import { HomeSkeleton } from '@/src/components/common/Skeleton';

const GREETINGS = {
  earlyMorning: [
    'Early start today',
    'You\'re up early',
    'Quiet morning',
    'Starting before the sun',
    'Small head start',
    'Getting ahead early',
    'Morning focus',
    'A quiet start',
  ],
  morning: [
    'Good morning',
    'Fresh start',
    'Today\'s looking doable',
    'Let\'s start simple',
    'One thing at a time',
    'Plenty of day left',
    'Start where you are',
    'Morning check-in',
  ],
  afternoon: [
    'Good afternoon',
    'Still time today',
    'Back to it',
    'Afternoon reset',
    'Keep it simple',
    'One topic at a time',
    'A little progress counts',
    'Midday check-in',
  ],
  evening: [
    'Good evening',
    'Evening check-in',
    'One more review',
    'Still time for a little',
    'Finish with something small',
    'A calm review',
    'End the day lighter',
    'Just a quick pass',
  ],
  night: [
    'Late check-in',
    'Keep it light',
    'Almost done for today',
    'One last review',
    'A quick pass, then rest',
    'Small steps still count',
    'Don\'t overdo it',
    'Wrap it up gently',
  ],
} as const;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const { setFABAction } = useFAB();
  const handleScroll = useHideTabBarOnScroll();
  const { subjects, loading: subjectsLoading, addSubject, refreshSubjects } = useSubjects();
  const { colors } = useTheme();
  const { bootReady, bootData, reboot } = useBoot();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [revisionsModalVisible, setRevisionsModalVisible] = useState(false);

  // ── State from boot data ───────────────────────────────────────────────
  const today = todayLocal();
  const [selectedDate, setSelectedDate] = useState(today);
  const [todayRevisions, setTodayRevisions] = useState<RevisionItem[]>([]);
  const [allSessions, setAllSessions] = useState<StudySession[]>([]);
  const [weeklyStats, setWeeklyStats] = useState({ revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0, lastWeekStudyTimeSeconds: 0 });
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(10);
  const [streak, setStreak] = useState(0);
  const aiInsights = useAIInsights();
  const upsell = useUpsellTriggers();

  // Build revisions for a given date from allSessions, enriched with flashcard data
  const buildRevisionsForDate = useCallback((sessions: StudySession[], date: string): RevisionItem[] => {
    const items: RevisionItem[] = [];
    for (const s of sessions) {
      const subject = subjects.find((sub) => sub.id === s.subject_id);
      if (!subject) continue;
      const colorEntry = resolveSubjectAccent(subject);

      // Try to get flashcard data for this chapter from cache
      const cachedFlashcards = cacheGet<Flashcard[]>(`flashcards:${subject.id}`)?.data;
      const chapterCards = cachedFlashcards?.filter((c) => c.chapter_id === s.chapter_id);
      const flashcardTotal = chapterCards?.length ?? 0;
      const flashcardMastered = chapterCards?.filter((c) => c.confidence === 2).length ?? 0;
      const flashcardWeak = chapterCards?.filter((c) => c.confidence === 1).length ?? 0;
      const flashcardUnseen = chapterCards?.filter((c) => c.confidence === 0).length ?? 0;

      // Build revision history for this chapter (oldest → newest)
      // purgedCompletedCount = old completed revisions from prior weeks
      // s.revisions = this week's scheduled revisions (sorted by date)
      const purged = s.purgedCompletedCount ?? 0;
      const sortedRevisions = [...s.revisions].sort((a, b) => a.date.localeCompare(b.date));
      const history: boolean[] = [];
      // Add purged completed revisions as filled squares
      for (let i = 0; i < purged; i++) history.push(true);
      // Add current week's revisions (up to but not including today's one being shown)
      for (const rev of sortedRevisions) {
        if (rev.date < date) history.push(rev.completed);
      }

      const completedRevisions = s.revisions.filter((rev) => rev.completed);
      const totalTimesRevised = purged + completedRevisions.length;

      // Find last revised date
      let lastRevisedDate: string | null = null;
      for (const rev of completedRevisions) {
        if (!lastRevisedDate || rev.date > lastRevisedDate) {
          lastRevisedDate = rev.date;
        }
      }

      for (const r of s.revisions) {
        if (r.date === date) {
          items.push({
            id: `${s.id}_${r.id}`,
            sessionId: s.id,
            revisionId: r.id,
            subjectId: subject.id,
            chapterId: s.chapter_id,
            title: s.chapter_name,
            subject: subject.name,
            iconColor: colorEntry.accent,
            iconBg: colorEntry.accent + '1A',
            completed: r.completed,
            flashcardTotal: flashcardTotal > 0 ? flashcardTotal : undefined,
            flashcardMastered: flashcardTotal > 0 ? flashcardMastered : undefined,
            flashcardWeak: flashcardTotal > 0 ? flashcardWeak : undefined,
            flashcardUnseen: flashcardTotal > 0 ? flashcardUnseen : undefined,
            totalTimesRevised,
            lastRevisedDate,
            revisionHistory: history,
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
    setWeeklyGoalHours(bootData.weeklyGoalHours);
    cacheSet('weeklyGoalHours', bootData.weeklyGoalHours);
    setStreak(bootData.streak);
  }, [bootData]);

  // Listen for weekly goal changes from customization screen
  useEffect(() => {
    return onCacheUpdate((key) => {
      if (key !== 'weeklyGoalHours') return;
      const cached = cacheGet<number>('weeklyGoalHours');
      if (cached) setWeeklyGoalHours(cached.data);
    });
  }, []);

  // Revisions for the selected date
  const displayedRevisions = useMemo(() => {
    if (selectedDate === today) return todayRevisions;
    return buildRevisionsForDate(allSessions, selectedDate);
  }, [selectedDate, today, todayRevisions, allSessions, buildRevisionsForDate]);

  // Collapse revisions when switching dates
  useEffect(() => { setRevisionsModalVisible(false); }, [selectedDate]);

  // Reset local state when subjects are cleared (e.g. sign-out / new user)
  useEffect(() => {
    if (subjects.length === 0 && !subjectsLoading) {
      setTodayRevisions([]);
      setWeeklyStats({ revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0, lastWeekStudyTimeSeconds: 0 });
      setStreak(0);
    }
  }, [subjects, subjectsLoading]);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const scrollRef = useRef<ScrollView>(null);


  // Scroll to top when tab is focused + record app open for upsell triggers
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      upsell.recordAppOpen();
    }, [upsell.recordAppOpen])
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
      // Compute this week + last week study time from cached timer sessions
      let weeklyStudyTime = 0;
      let lastWeekStudyTime = 0;
      const lastWeekStart = (() => {
        const d = new Date(weekStart + 'T00:00:00');
        d.setDate(d.getDate() - 7);
        return d.toISOString().slice(0, 10);
      })();
      const lastWeekEnd = (() => {
        const d = new Date(weekStart + 'T00:00:00');
        d.setDate(d.getDate() - 1);
        return d.toISOString().slice(0, 10);
      })();
      for (const s of currentSubjects) {
        const cached = cacheGet<TimerSession[]>(`timerSessions:${s.id}`);
        if (cached) {
          for (const ts of cached.data) {
            const d = ts.created_at.slice(0, 10);
            if (d >= weekStart && d <= t) weeklyStudyTime += ts.duration_seconds;
            if (d >= lastWeekStart && d <= lastWeekEnd) lastWeekStudyTime += ts.duration_seconds;
          }
        }
      }
      setWeeklyStats({
        revisionsCompleted: weekCompleted,
        revisionsTotal: weekTotal,
        daysActive: activeDays.size,
        studyTimeSeconds: weeklyStudyTime,
        lastWeekStudyTimeSeconds: lastWeekStudyTime,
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
      if (__DEV__) console.error('Failed to toggle revision:', msg);
    }
  }, [displayedRevisions, selectedDate, today]);

  const handleAddSubject = async (name: string, iconName: string, _code?: string, colorIndex?: number, customColor?: string) => {
    try {
      await addSubject(name, iconName, colorIndex, customColor);
      setModalVisible(false);
      reboot();
    } catch (error) {
      if (__DEV__) console.error('Failed to add subject:', error);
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
      if (__DEV__) console.error('Failed to update subject:', error);
    }
    setEditingSubject(null);
  };

  const handleGoToCredits = useCallback(() => {
    router.push('/(tabs)/settings/credits');
  }, [router]);

  const handleSubscribe = useCallback((_plan: 'weekly' | 'monthly') => {
    upsell.dismissMilestoneModal();
    router.push('/(tabs)/settings/credits');
  }, [upsell.dismissMilestoneModal, router]);

  const greetingRef = useRef<string | null>(null);

  if (greetingRef.current === null) {
    const hour = new Date().getHours();
    const pool =
      hour < 5
        ? GREETINGS.earlyMorning
        : hour < 12
        ? GREETINGS.morning
        : hour < 17
        ? GREETINGS.afternoon
        : hour < 21
        ? GREETINGS.evening
        : GREETINGS.night;
    greetingRef.current = pool[Math.floor(Math.random() * pool.length)];
  }

  // Home content is hydrated from BootContext — do not tie the shell skeleton
  // to `subjectsLoading`. Subjects fetch can lag or stall while boot cache / RPC
  // data is already valid, which previously left users on HomeSkeleton forever
  // (`bootReady === true && subjectsLoading === true`).
  const isLoading = !bootReady;

  return (
    <ScreenBackground>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {isLoading ? (
          <HomeSkeleton />
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            onScroll={handleScroll}
            scrollEventThrottle={16}
          >
            {/* Header — personality greeting + streak pill. No name row
                (saves vertical space so the home feed fits without scroll). */}
            <View style={styles.header}>
              <Text style={[styles.greeting, styles.greetingFlex]} numberOfLines={1}>
                {greetingRef.current ?? 'Good morning'}
              </Text>
              <View style={styles.streakPill}>
                <Fire size={14} color={colors.orange} weight="fill" />
                <Text style={styles.streakText}>{streak}</Text>
              </View>
            </View>

            {/* Calendar */}
            <CalendarStrip selectedDate={selectedDate} onSelectDate={setSelectedDate} />

            {/* Today's Focus */}
            <View style={styles.section}>
              <TodaysFocusCard
                revisionsCompleted={todayRevisions.filter((r) => r.completed).length}
                revisionsTotal={todayRevisions.length}
                studyTimeSeconds={weeklyStats.studyTimeSeconds}
                weeklyGoalHours={weeklyGoalHours}
                streak={streak}
              />
            </View>

            {/* Today's Revisions */}
            <View style={styles.section}>
              <RevisionCardHeader
                items={displayedRevisions}
                selectedDate={selectedDate}
                canExpand={displayedRevisions.length > 3}
                onViewAll={() => setRevisionsModalVisible(true)}
              />
              {displayedRevisions.length === 0 ? (
                <View style={styles.emptyStateCard}>
                  <View style={styles.emptyStateIconCircle}>
                    <RocketLaunch size={44} color={colors.accent} weight="duotone" />
                  </View>
                  <View style={styles.emptyStateContent}>
                    <Text style={styles.emptyStateTitle}>No Revisions Today!</Text>
                    <Text style={styles.emptyStateSubtitle}>Ready to start something new?</Text>
                    <TouchableOpacity
                      style={styles.emptyStateCTA}
                      activeOpacity={0.7}
                      onPress={() => router.push('/(tabs)/(subjects)')}
                      testID="home.button.start-learning"
                    >
                      <Text style={styles.emptyStateCTAText}>Start Learning</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <RevisionCard
                  items={displayedRevisions.slice(0, 3)}
                  onToggle={handleToggleRevision}
                  selectedDate={selectedDate}
                />
              )}
            </View>

            {/* Recall+ Home Banner */}
            {upsell.shouldShowHomeBanner && (
              <View style={styles.section}>
                <RecallPlusBanner
                  onPress={handleGoToCredits}
                  onDismiss={upsell.dismissHomeBanner}
                />
              </View>
            )}

            {/* AI Insights */}
            <View style={styles.section}>
              <AIInsightsCard
                insights={aiInsights.insights as any}
                loading={aiInsights.loading}
                error={aiInsights.error}
                generating={aiInsights.generating}
                onGenerate={aiInsights.generate}
                onViewAll={() => router.push('/(tabs)/(home)/ai-insights')}
                onGetRecallPlus={handleGoToCredits}
              />
            </View>

            {/* Bottom spacer — tab bar footprint + breathing room */}
            <View style={{ height: ms(72, 0.3) + Math.max(bottomInset, Spacing.smd) + Spacing.md }} />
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
        <RecallPlusModal
          visible={upsell.shouldShowMilestoneModal}
          onClose={upsell.dismissMilestoneModal}
          onSubscribe={handleSubscribe}
        />

        {/* All Revisions Modal */}
        <BottomSheet
          visible={revisionsModalVisible}
          onClose={() => setRevisionsModalVisible(false)}
        >
          <Text style={styles.modalTitle}>All Revisions</Text>
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            style={styles.revisionsSheetScroll}
          >
            <RevisionCard
              items={displayedRevisions}
              onToggle={handleToggleRevision}
              selectedDate={selectedDate}
              inSheet
            />
          </ScrollView>
        </BottomSheet>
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
      paddingHorizontal: Spacing.lg,
      paddingTop: sh(16),
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: sh(24),
    },
    greeting: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    greetingFlex: {
      flex: 1,
      marginRight: Spacing.sm,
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
    section: {
      marginTop: sh(28),
    },
    sectionTitle: {
      ...Typography.h2,
      color: colors.primaryText,
      marginBottom: sh(12),
    },
    modalTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: sh(16),
    },
    emptyStateCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(16),
      gap: sw(16),
    },
    emptyStateIconCircle: {
      width: sw(80),
      height: sw(80),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyStateContent: {
      flex: 1,
      gap: sh(4),
    },
    emptyStateTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    emptyStateSubtitle: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    emptyStateCTA: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.md,
      alignSelf: 'flex-start',
      marginTop: Spacing.sm,
    },
    emptyStateCTAText: {
      ...Typography.caption,
      color: colors.accentText,
    },
    revisionsSheetScroll: {
      maxHeight: SCREEN_HEIGHT * 0.6,
    },
  });
