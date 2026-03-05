import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, BookOpen, FileText, Calendar, Lightbulb, Clock } from 'lucide-react-native';
import { ChapterList } from '@/src/components/subject/ChapterList';
import { AddChapterModal } from '@/src/components/subject/AddChapterModal';
import { PastPapersTab } from '@/src/components/subject/PastPapersTab';
import { AddPastPaperModal } from '@/src/components/subject/AddPastPaperModal';
import { PastPaperNoteModal } from '@/src/components/subject/PastPaperNoteModal';
import { PastPaperNotesListModal } from '@/src/components/subject/PastPaperNotesListModal';
import { EventsTab } from '@/src/components/subject/EventsTab';
import { AddStudySessionModal } from '@/src/components/subject/AddStudySessionModal';
import { ManageSessionsModal } from '@/src/components/subject/ManageSessionsModal';
import { InsightsTab } from '@/src/components/subject/InsightsTab';
import { TimerTab, TimerTabHandle } from '@/src/components/subject/TimerTab';
import { useFAB } from '@/src/components/common/FABContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Chapter, PastPaper, PastPaperNote, StudySession, TimerSession } from '@/src/types/database';
import { Typography, Spacing, Shadows, ThemeColors } from '@/src/constants/theme';
import { cacheGet, cacheSet, cacheInvalidate, cacheUpdate } from '@/src/lib/dataCache';
import * as db from '@/src/services/supabaseService';
import { setGoHomeCallback } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { maybeShowAd } from '@/src/services/adService';
import { todayLocal } from '@/src/lib/dates';

type Tab = 'chapters' | 'pastPapers' | 'events' | 'insights' | 'timer';

const TABS: { key: Tab; label: string; icon: any }[] = [
  { key: 'chapters', label: 'Chapters', icon: BookOpen },
  { key: 'pastPapers', label: 'Papers', icon: FileText },
  { key: 'events', label: 'Events', icon: Calendar },
  { key: 'insights', label: 'Insights', icon: Lightbulb },
  { key: 'timer', label: 'Timer', icon: Clock },
];

interface HomeData {
  dueMap: [string, number][];
  progressMap: [string, { completed: number; total: number }][];
  dueTodayTotal: number;
}

// Optimistically update the home screen's cached progress for this subject
function updateHomeProgress(subjectId: string, delta: number) {
  cacheUpdate<HomeData>('homeData', (prev) => {
    const progressMap = new Map(prev.progressMap);
    const current = progressMap.get(subjectId);
    if (current) {
      progressMap.set(subjectId, { ...current, completed: current.completed + delta });
    }
    return { ...prev, progressMap: [...progressMap] };
  });
}

function updateHomeDueCount(subjectId: string, delta: number) {
  cacheUpdate<HomeData>('homeData', (prev) => {
    const dueMap = new Map(prev.dueMap);
    dueMap.set(subjectId, (dueMap.get(subjectId) ?? 0) + delta);
    return {
      ...prev,
      dueMap: [...dueMap],
      dueTodayTotal: prev.dueTodayTotal + delta,
    };
  });
}

export default function SubjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { isAdFree } = useSubscription();
  const [activeTab, setActiveTab] = useState<Tab>('chapters');
  const styles = useMemo(() => createStyles(colors), [colors]);

  // End nav timing from home screen + start mount timer
  useEffect(() => {
    perf.end('nav:home→subject');
    perf.start('subject:mount→ready');
  }, []);

  // Shared back-navigation handler (shows ad then goes back)
  const handleGoBack = useCallback(async () => {
    await maybeShowAd(isAdFree);
    perf.start('nav:subject→home');
    router.back();
  }, [router, isAdFree]);

  // Register native back for TabBar's "go home" action
  useEffect(() => {
    setGoHomeCallback(() => {
      handleGoBack();
    });
    return () => setGoHomeCallback(null);
  }, [handleGoBack]);

  const { subjects } = useSubjects();
  const subject = subjects.find((s) => s.id === id);
  const { setFABAction } = useFAB();

  // ── Initialize from cache synchronously (skip spinner if data exists) ───
  const cachedChapters = useMemo(() => cacheGet<Chapter[]>(`chapters:${id}`), [id]);
  const cachedPapers = useMemo(() => cacheGet<PastPaper[]>(`pastPapers:${id}`), [id]);
  const cachedSessions = useMemo(() => cacheGet<StudySession[]>(`sessions:${id}`), [id]);

  // ── Loading state ────────────────────────────────────────────────────────
  const [loadingChapters, setLoadingChapters] = useState(!cachedChapters);
  const [loadingPapers, setLoadingPapers] = useState(!cachedPapers);

  // ── Chapter state ────────────────────────────────────────────────────────
  const [chapters, setChapters] = useState<Chapter[]>(cachedChapters?.data ?? []);
  const [chapterModalVisible, setChapterModalVisible] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);

  // ── Past Paper state ─────────────────────────────────────────────────────
  const [pastPapers, setPastPapers] = useState<PastPaper[]>(cachedPapers?.data ?? []);
  const [paperModalVisible, setPaperModalVisible] = useState(false);
  const [editingPaper, setEditingPaper] = useState<PastPaper | null>(null);
  const [notesListPaper, setNotesListPaper] = useState<PastPaper | null>(null);
  const [addNotePaper, setAddNotePaper] = useState<PastPaper | null>(null);
  const [viewNotePaper, setViewNotePaper] = useState<PastPaper | null>(null);
  const [viewNote, setViewNote] = useState<PastPaperNote | null>(null);
  const [noteReadOnly, setNoteReadOnly] = useState(true);

  // Keep notesListPaper in sync with pastPapers (e.g. after note delete)
  useEffect(() => {
    if (notesListPaper) {
      const updated = pastPapers.find((p) => p.id === notesListPaper.id);
      if (updated) setNotesListPaper(updated);
    }
  }, [pastPapers]);

  // ── Study Session state ─────────────────────────────────────────────────
  const [studySessions, setStudySessions] = useState<StudySession[]>(cachedSessions?.data ?? []);
  const [loadingEvents, setLoadingEvents] = useState(!cachedSessions);
  const [sessionModalVisible, setSessionModalVisible] = useState(false);
  const [manageModalVisible, setManageModalVisible] = useState(false);

  // ── Timer Session state ────────────────────────────────────────────────
  const cachedTimerSessions = useMemo(() => cacheGet<TimerSession[]>(`timerSessions:${id}`), [id]);
  const [timerSessions, setTimerSessions] = useState<TimerSession[]>(cachedTimerSessions?.data ?? []);
  const [loadingTimer, setLoadingTimer] = useState(!cachedTimerSessions);
  const timerSetupRef = useRef<TimerTabHandle>(null);

  // ── Fetch data with cache ─────────────────────────────────────────────
  const loadChapters = useCallback(async () => {
    if (!id) return;
    perf.start('load:chapters');
    const cached = cacheGet<Chapter[]>(`chapters:${id}`);
    if (cached) {
      setChapters(cached.data);
      setLoadingChapters(false);
      if (!cached.isStale) { perf.end('load:chapters'); perf.end('subject:mount→ready'); return; }
    }
    try {
      const data = await db.fetchChapters(id);
      cacheSet(`chapters:${id}`, data);
      setChapters(data);
    } catch (error) {
      console.error('Failed to fetch chapters:', error);
    } finally {
      setLoadingChapters(false);
      perf.end('load:chapters');
      perf.end('subject:mount→ready');
    }
  }, [id]);

  const loadPastPapers = useCallback(async () => {
    if (!id) return;
    perf.start('load:pastPapers');
    const cached = cacheGet<PastPaper[]>(`pastPapers:${id}`);
    if (cached) {
      setPastPapers(cached.data);
      setLoadingPapers(false);
      if (!cached.isStale) { perf.end('load:pastPapers'); return; }
    }
    try {
      const data = await db.fetchPastPapers(id);
      cacheSet(`pastPapers:${id}`, data);
      setPastPapers(data);
    } catch (error) {
      console.error('Failed to fetch past papers:', error);
    } finally {
      setLoadingPapers(false);
      perf.end('load:pastPapers');
    }
  }, [id]);

  const loadStudySessions = useCallback(async () => {
    if (!id) return;
    perf.start('load:sessions');
    const cached = cacheGet<StudySession[]>(`sessions:${id}`);
    if (cached) {
      setStudySessions(cached.data);
      setLoadingEvents(false);
      if (!cached.isStale) { perf.end('load:sessions'); return; }
    }
    try {
      const data = await db.fetchStudySessions(id);
      cacheSet(`sessions:${id}`, data);
      setStudySessions(data);
    } catch (error) {
      console.error('Failed to fetch study sessions:', error);
    } finally {
      setLoadingEvents(false);
      perf.end('load:sessions');
    }
  }, [id]);

  const loadTimerSessions = useCallback(async () => {
    if (!id) return;
    perf.start('load:timerSessions');
    const cached = cacheGet<TimerSession[]>(`timerSessions:${id}`);
    if (cached) {
      setTimerSessions(cached.data);
      setLoadingTimer(false);
      if (!cached.isStale) { perf.end('load:timerSessions'); return; }
    }
    try {
      const data = await db.fetchTimerSessions(id);
      cacheSet(`timerSessions:${id}`, data);
      setTimerSessions(data);
    } catch (error) {
      console.error('Failed to fetch timer sessions:', error);
    } finally {
      setLoadingTimer(false);
      perf.end('load:timerSessions');
    }
  }, [id]);


  // Load chapters immediately, then background-load everything else
  useFocusEffect(
    useCallback(() => {
      loadChapters();
      loadPastPapers();
      loadStudySessions();
      loadTimerSessions();
    }, [loadChapters, loadPastPapers, loadStudySessions, loadTimerSessions])
  );

  const handleTabPress = useCallback((tab: Tab) => {
    console.log(`[perf] tab:switch → ${tab}`);
    setActiveTab(tab);
  }, []);

  // ── Chapter handlers ─────────────────────────────────────────────────────

  const handleToggleChapter = useCallback(async (chapterId: string) => {
    const chapter = chapters.find((ch) => ch.id === chapterId);
    if (!chapter) return;
    const wasCompleted = chapter.topicals_completed;
    // Optimistic update — local state + cache
    setChapters((prev) =>
      prev.map((ch) =>
        ch.id === chapterId ? { ...ch, topicals_completed: !wasCompleted } : ch
      )
    );
    cacheInvalidate(`chapters:${id}`);
    updateHomeProgress(id!, wasCompleted ? -1 : 1);
    try {
      await db.updateChapter(chapterId, { topicals_completed: !wasCompleted });
    } catch (error) {
      console.error('Failed to toggle chapter:', error);
      // Revert on failure
      setChapters((prev) =>
        prev.map((ch) =>
          ch.id === chapterId ? { ...ch, topicals_completed: wasCompleted } : ch
        )
      );
      updateHomeProgress(id!, wasCompleted ? 1 : -1);
    }
  }, [chapters, id]);

  const handleAddChapter = useCallback(async (name: string) => {
    if (!id) return;
    try {
      if (editingChapter) {
        await db.updateChapter(editingChapter.id, { name });
        setChapters((prev) =>
          prev.map((ch) => (ch.id === editingChapter.id ? { ...ch, name } : ch))
        );
      } else {
        const newChapter = await db.createChapter(id, name);
        setChapters((prev) => [...prev, newChapter]);
        cacheUpdate<HomeData>('homeData', (prev) => {
          const progressMap = new Map(prev.progressMap);
          const current = progressMap.get(id!);
          if (current) {
            progressMap.set(id!, { ...current, total: current.total + 1 });
          }
          return { ...prev, progressMap: [...progressMap] };
        });
      }
      cacheInvalidate(`chapters:${id}`);
    } catch (error) {
      console.error('Failed to save chapter:', error);
    }
    setEditingChapter(null);
    setChapterModalVisible(false);
  }, [id, editingChapter]);

  const handleEditChapter = useCallback((chapter: Chapter) => {
    setEditingChapter(chapter);
    setChapterModalVisible(true);
  }, []);

  const handleDeleteChapter = useCallback(async (chapterId: string) => {
    const chapter = chapters.find((ch) => ch.id === chapterId);
    try {
      await db.deleteChapter(chapterId);
      setChapters((prev) => prev.filter((ch) => ch.id !== chapterId));
      cacheInvalidate(`chapters:${id}`);
      cacheUpdate<HomeData>('homeData', (prev) => {
        const progressMap = new Map(prev.progressMap);
        const current = progressMap.get(id!);
        if (current) {
          progressMap.set(id!, {
            completed: current.completed - (chapter?.topicals_completed ? 1 : 0),
            total: current.total - 1,
          });
        }
        return { ...prev, progressMap: [...progressMap] };
      });
    } catch (error) {
      console.error('Failed to delete chapter:', error);
    }
  }, [chapters, id]);

  // ── Past Paper handlers ──────────────────────────────────────────────────

  const handleAddPastPaper = useCallback(async (
    data: { session: PastPaper['session']; year: number; paperNumber: string; score: number },
    chapterIds: string[]
  ) => {
    if (!id) return;
    try {
      if (editingPaper) {
        await db.updatePastPaper(editingPaper.id, data, chapterIds);
        cacheInvalidate(`pastPapers:${id}`);
        await loadPastPapers();
      } else {
        const newPaper = await db.createPastPaper(id, data, chapterIds);
        setPastPapers((prev) => [newPaper, ...prev]);
        cacheInvalidate(`pastPapers:${id}`);
      }
    } catch (error) {
      console.error('Failed to save past paper:', error);
    }
    setEditingPaper(null);
    setPaperModalVisible(false);
  }, [id, editingPaper, loadPastPapers]);

  const handleEditPastPaper = useCallback((paper: PastPaper) => {
    setEditingPaper(paper);
    setPaperModalVisible(true);
  }, []);

  const handleDeletePastPaper = useCallback(async (paperId: string) => {
    try {
      await db.deletePastPaper(paperId);
      setPastPapers((prev) => prev.filter((p) => p.id !== paperId));
      cacheInvalidate(`pastPapers:${id}`);
    } catch (error) {
      console.error('Failed to delete past paper:', error);
    }
  }, [id]);

  // ── Past Paper Note handlers ────────────────────────────────────────────

  const handleOpenNote = useCallback((paper: PastPaper) => {
    setAddNotePaper(paper);
  }, []);

  const handleViewNotes = useCallback((paper: PastPaper) => {
    setNotesListPaper(paper);
  }, []);

  const handleSelectNote = useCallback((note: PastPaperNote) => {
    // Find the paper that owns this note so we can pass it to the view modal
    const paper = pastPapers.find((p) => p.id === note.past_paper_id);
    setNotesListPaper(null);
    setViewNote(note);
    setViewNotePaper(paper ?? null);
    setNoteReadOnly(true);
  }, [pastPapers]);

  const handleEditNoteFromView = useCallback((note: PastPaperNote) => {
    setNoteReadOnly(false);
  }, []);

  const handleSaveNote = useCallback(async (paperId: string, title: string, body: string, noteId?: string) => {
    try {
      if (noteId) {
        await db.updatePastPaperNote(noteId, title, body);
        const updatedAt = new Date().toISOString();
        setPastPapers((prev) =>
          prev.map((p) =>
            p.id === paperId
              ? { ...p, notes: p.notes.map((n) => n.id === noteId ? { ...n, title, body, updated_at: updatedAt } : n) }
              : p
          )
        );
      } else {
        const newNote = await db.createPastPaperNote(paperId, title, body);
        setPastPapers((prev) =>
          prev.map((p) => (p.id === paperId ? { ...p, notes: [...p.notes, newNote] } : p))
        );
      }
      cacheInvalidate(`pastPapers:${id}`);
      setAddNotePaper(null);
      setViewNotePaper(null);
      setViewNote(null);
    } catch (error) {
      console.error('Failed to save note:', error);
    }
  }, [id]);

  const handleDeleteNote = useCallback(async (paperId: string, noteId: string) => {
    try {
      await db.deletePastPaperNote(noteId);
      setPastPapers((prev) =>
        prev.map((p) =>
          p.id === paperId ? { ...p, notes: p.notes.filter((n) => n.id !== noteId) } : p
        )
      );
      cacheInvalidate(`pastPapers:${id}`);
      setViewNotePaper(null);
      setViewNote(null);
    } catch (error) {
      console.error('Failed to delete note:', error);
    }
  }, [id]);

  // ── Study Session handlers ──────────────────────────────────────────────

  const handleAddStudySession = useCallback(async (chapterId: string, chapterName: string, studyDate: string) => {
    if (!id) return;
    try {
      const newSession = await db.createStudySession(id, chapterId, chapterName, studyDate);
      setStudySessions((prev) => [newSession, ...prev]);
      cacheInvalidate(`sessions:${id}`);
      const today = todayLocal();
      const newDue = newSession.revisions.filter((r) => !r.completed && r.date === today).length;
      if (newDue > 0) updateHomeDueCount(id, newDue);
    } catch (error) {
      console.error('Failed to create study session:', error);
    }
    setSessionModalVisible(false);
  }, [id]);

  const handleToggleRevision = useCallback(async (sessionId: string, revisionId: string, completed: boolean) => {
    const session = studySessions.find((s) => s.id === sessionId);
    const revision = session?.revisions.find((r) => r.id === revisionId);
    const today = todayLocal();
    const isDueToday = revision?.date === today;

    setStudySessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? { ...s, revisions: s.revisions.map((r) => (r.id === revisionId ? { ...r, completed } : r)) }
          : s
      )
    );
    cacheInvalidate(`sessions:${id}`);
    if (isDueToday) updateHomeDueCount(id!, completed ? -1 : 1);

    try {
      await db.toggleRevision(sessionId, revisionId, completed);
    } catch (error) {
      console.error('Failed to toggle revision:', error);
      setStudySessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? { ...s, revisions: s.revisions.map((r) => (r.id === revisionId ? { ...r, completed: !completed } : r)) }
            : s
        )
      );
      if (isDueToday) updateHomeDueCount(id!, completed ? 1 : -1);
    }
  }, [studySessions, id]);

  const handleDeleteStudySession = useCallback(async (sessionId: string) => {
    const session = studySessions.find((s) => s.id === sessionId);
    const today = todayLocal();
    const lostDue = session?.revisions.filter((r) => !r.completed && r.date === today).length ?? 0;
    try {
      await db.deleteStudySession(sessionId);
      setStudySessions((prev) => prev.filter((s) => s.id !== sessionId));
      cacheInvalidate(`sessions:${id}`);
      if (lostDue > 0) updateHomeDueCount(id!, -lostDue);
    } catch (error) {
      console.error('Failed to delete study session:', error);
    }
  }, [studySessions, id]);

  // ── Timer handlers ─────────────────────────────────────────────────────
  const handleSaveTimerSession = useCallback(async (name: string, durationSeconds: number, mode: TimerSession['mode'], startedAt: string) => {
    if (!id) return;
    try {
      const newSession = await db.createTimerSession(id, name, durationSeconds, mode, startedAt);
      setTimerSessions((prev) => [newSession, ...prev]);
      cacheInvalidate(`timerSessions:${id}`);
    } catch (error) {
      console.error('Failed to save timer session:', error);
    }
  }, [id]);

  const handleDeleteTimerSession = useCallback(async (sessionId: string) => {
    try {
      await db.deleteTimerSession(sessionId);
      setTimerSessions((prev) => prev.filter((s) => s.id !== sessionId));
      cacheInvalidate(`timerSessions:${id}`);
    } catch (error) {
      console.error('Failed to delete timer session:', error);
    }
  }, [id]);

  // ── FAB action per tab ──────────────────────────────────────────────────
  const updateFAB = useCallback(() => {
    if (activeTab === 'chapters') {
      setFABAction(() => {
        setEditingChapter(null);
        setChapterModalVisible(true);
      });
    } else if (activeTab === 'pastPapers') {
      setFABAction(() => {
        setEditingPaper(null);
        setPaperModalVisible(true);
      });
    } else if (activeTab === 'events') {
      setFABAction(() => {
        setSessionModalVisible(true);
      });
    } else if (activeTab === 'timer') {
      setFABAction(() => {
        timerSetupRef.current?.open();
      });
    } else {
      setFABAction(null);
    }
  }, [activeTab, setFABAction]);

  // Set FAB when screen gains focus or when activeTab changes
  // (updateFAB depends on activeTab, so useFocusEffect re-runs on tab switch too)
  useFocusEffect(
    useCallback(() => {
      updateFAB();
    }, [updateFAB])
  );

  // ── Render ─────────────────────────────────────────────────────────────

  if (!subject) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <Text style={styles.errorText}>Subject not found</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <ChevronLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{subject.name}</Text>
        <View style={styles.backButton} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBarWrapper}>
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, isActive && styles.tabActive]}
                onPress={() => handleTabPress(tab.key)}
              >
                <IconComponent
                  size={20}
                  color={isActive ? colors.focusBlue : colors.secondaryText}
                  style={styles.tabIcon}
                  strokeWidth={isActive ? 2.5 : 2}
                />
                <Text
                  style={[
                    styles.tabText,
                    isActive && styles.tabTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Tab Content */}
      <View style={styles.content}>
        {activeTab === 'chapters' && (
          loadingChapters ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.focusBlue} />
            </View>
          ) : (
            <ChapterList
              chapters={chapters}
              onToggle={handleToggleChapter}
              onEdit={handleEditChapter}
              onDelete={handleDeleteChapter}
            />
          )
        )}
        {activeTab === 'pastPapers' && (
          loadingPapers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.focusBlue} />
            </View>
          ) : (
            <PastPapersTab
              pastPapers={pastPapers}
              onEdit={handleEditPastPaper}
              onDelete={handleDeletePastPaper}
              onAddNote={handleOpenNote}
              onViewNotes={handleViewNotes}
            />
          )
        )}
        {activeTab === 'events' && (
          loadingEvents ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.focusBlue} />
            </View>
          ) : (
            <EventsTab
              studySessions={studySessions}
              onToggleRevision={handleToggleRevision}
              onManage={() => setManageModalVisible(true)}
            />
          )
        )}
        {activeTab === 'insights' && (
          loadingPapers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.focusBlue} />
            </View>
          ) : (
            <InsightsTab pastPapers={pastPapers} studySessions={studySessions} chapters={chapters} timerSessions={timerSessions} />
          )
        )}
        {activeTab === 'timer' && (
          loadingTimer ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.focusBlue} />
            </View>
          ) : (
            <TimerTab
              ref={timerSetupRef}
              subjectId={id!}
              subjectName={subject.name}
              timerSessions={timerSessions}
              onSaveSession={handleSaveTimerSession}
              onDeleteSession={handleDeleteTimerSession}
            />
          )
        )}
      </View>

      {/* Modals — conditionally mounted to avoid unnecessary component trees */}
      {chapterModalVisible && (
        <AddChapterModal
          visible={chapterModalVisible}
          editingChapter={editingChapter}
          onSubmit={handleAddChapter}
          onClose={() => {
            setEditingChapter(null);
            setChapterModalVisible(false);
          }}
        />
      )}

      {paperModalVisible && (
        <AddPastPaperModal
          visible={paperModalVisible}
          chapters={chapters}
          editingPaper={editingPaper}
          onSubmit={handleAddPastPaper}
          onClose={() => {
            setEditingPaper(null);
            setPaperModalVisible(false);
          }}
        />
      )}

      {sessionModalVisible && (
        <AddStudySessionModal
          visible={sessionModalVisible}
          chapters={chapters}
          onSubmit={handleAddStudySession}
          onClose={() => setSessionModalVisible(false)}
        />
      )}

      {manageModalVisible && (
        <ManageSessionsModal
          visible={manageModalVisible}
          studySessions={studySessions}
          onDelete={handleDeleteStudySession}
          onClose={() => setManageModalVisible(false)}
        />
      )}

      {notesListPaper !== null && (
        <PastPaperNotesListModal
          visible={notesListPaper !== null}
          paper={notesListPaper}
          onSelectNote={handleSelectNote}
          onClose={() => setNotesListPaper(null)}
        />
      )}

      {addNotePaper !== null && (
        <PastPaperNoteModal
          visible={addNotePaper !== null}
          paper={addNotePaper}
          onSave={handleSaveNote}
          onDelete={handleDeleteNote}
          onClose={() => setAddNotePaper(null)}
        />
      )}

      {viewNotePaper !== null && (
        <PastPaperNoteModal
          visible={viewNotePaper !== null}
          paper={viewNotePaper}
          note={viewNote}
          readOnly={noteReadOnly}
          onSave={handleSaveNote}
          onDelete={handleDeleteNote}
          onEdit={handleEditNoteFromView}
          onClose={() => { setViewNotePaper(null); setViewNote(null); }}
        />
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
    },
    backButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    tabBarWrapper: {
      backgroundColor: colors.offWhite,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tabBar: {
      flexDirection: 'row',
      justifyContent: 'space-between', // Distribute evenly across screen
      paddingHorizontal: Spacing.sm,
    },
    tab: {
      flex: 1, // Let tabs flex to fill the space
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.sm,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabActive: {
      borderBottomColor: colors.focusBlue,
    },
    tabIcon: {
      marginBottom: 2,
    },
    tabText: {
      ...Typography.caption,
      color: colors.secondaryText,
      fontWeight: '600',
    },
    tabTextActive: {
      color: colors.focusBlue,
    },
    content: {
      flex: 1,
    },
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.xxl,
    },
  });
