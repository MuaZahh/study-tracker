import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {CaretLeft, BookOpen, FileText, Lightbulb, Cards, Plus} from 'phosphor-react-native';
import { ChapterList } from '@/src/components/subject/ChapterList';
import { AddChapterModal } from '@/src/components/subject/AddChapterModal';
import { PastPapersTab } from '@/src/components/subject/PastPapersTab';
import { AddPastPaperModal } from '@/src/components/subject/AddPastPaperModal';
import { PastPaperNoteModal } from '@/src/components/subject/PastPaperNoteModal';
import { PastPaperNotesListModal } from '@/src/components/subject/PastPaperNotesListModal';
import { AddStudySessionModal } from '@/src/components/subject/AddStudySessionModal';
import { InsightsTab } from '@/src/components/subject/InsightsTab';
import { FlashcardList } from '@/src/components/subject/FlashcardList';
import { AddFlashcardModal } from '@/src/components/subject/AddFlashcardModal';
import { ImportFlashcardsModal } from '@/src/components/subject/ImportFlashcardsModal';
import { GenerateFlashcardsModal } from '@/src/components/subject/GenerateFlashcardsModal';
import { useFAB } from '@/src/components/common/FABContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Chapter, PastPaper, PastPaperNote, StudySession, Flashcard } from '@/src/types/database';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { cacheGet, cacheSet, cacheHas, cacheUpdate, cacheInvalidate } from '@/src/lib/dataCache';
import * as db from '@/src/services/supabaseService';
import { setGoHomeCallback } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import { todayLocal } from '@/src/lib/dates';
import { useThrottledPress } from '@/src/lib/useThrottledPress';
import { SubjectDetailSkeleton } from '@/src/components/common/Skeleton';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  if (msg.includes('row-level security')) return 'Something went wrong. Please try again.';
  return 'Something went wrong. Please try again.';
}

type Tab = 'chapters' | 'pastPapers' | 'insights';

const TABS: { key: Tab; label: string; icon: any }[] = [
  { key: 'chapters', label: 'Chapters', icon: BookOpen },
  { key: 'pastPapers', label: 'Papers', icon: FileText },
  { key: 'insights', label: 'Insights', icon: Lightbulb },
];

interface HomeData {
  dueMap: [string, number][];
  progressMap: [string, { completed: number; total: number }][];
  dueTodayTotal: number;
}

function updateHomeProgress(subjectId: string, delta: number) {
  cacheUpdate<HomeData>('homeData', (prev) => {
    const progressMap = new Map(prev.progressMap);
    const current = progressMap.get(subjectId) ?? { completed: 0, total: 0 };
    const updated = { ...current, completed: current.completed + delta };
    progressMap.set(subjectId, updated);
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
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const [activeTab, setActiveTab] = useState<Tab>('chapters');
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    perf.end('nav:home→subject');
    perf.start('subject:mount→ready');
  }, []);

  const goingBackRef = React.useRef(false);
  const handleGoBack = useCallback(async () => {
    if (goingBackRef.current) return;
    goingBackRef.current = true;
    setSelectedChapterForFlashcards(null);
    perf.start('nav:subject→home');
    router.back();
    setTimeout(() => { goingBackRef.current = false; }, 1000);
  }, [router]);

  useEffect(() => {
    setGoHomeCallback(() => { handleGoBack(); });
    return () => setGoHomeCallback(null);
  }, [handleGoBack]);

  const { subjects } = useSubjects();
  const subject = subjects.find((s) => s.id === id);
  const { setFABAction, setTabBarHidden } = useFAB();

  // ── Initialize from cache ─────────────────────────────────────────────
  const cachedChapters = useMemo(() => cacheGet<Chapter[]>(`chapters:${id}`), [id]);
  const cachedPapers = useMemo(() => cacheGet<PastPaper[]>(`pastPapers:${id}`), [id]);
  const cachedSessions = useMemo(() => cacheGet<StudySession[]>(`sessions:${id}`), [id]);

  const [loadingChapters, setLoadingChapters] = useState(!cachedChapters);
  const [loadingPapers, setLoadingPapers] = useState(!cachedPapers);

  // ── Chapter state ──────────────────────────────────────────────────────
  const [chapters, setChapters] = useState<Chapter[]>(cachedChapters?.data ?? []);
  const chaptersRef = useRef(chapters);
  useEffect(() => { chaptersRef.current = chapters; }, [chapters]);
  const [chapterModalVisible, setChapterModalVisible] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);

  // ── Past Paper state ───────────────────────────────────────────────────
  const [pastPapers, setPastPapers] = useState<PastPaper[]>(cachedPapers?.data ?? []);
  const [paperModalVisible, setPaperModalVisible] = useState(false);
  const [editingPaper, setEditingPaper] = useState<PastPaper | null>(null);
  const [notesListPaper, setNotesListPaper] = useState<PastPaper | null>(null);
  const [addNotePaper, setAddNotePaper] = useState<PastPaper | null>(null);
  const [viewNotePaper, setViewNotePaper] = useState<PastPaper | null>(null);
  const [viewNote, setViewNote] = useState<PastPaperNote | null>(null);
  const [noteReadOnly, setNoteReadOnly] = useState(true);

  useEffect(() => {
    if (notesListPaper) {
      const updated = pastPapers.find((p) => p.id === notesListPaper.id);
      if (updated) setNotesListPaper(updated);
    }
  }, [pastPapers, notesListPaper]);

  // ── Study Session state ────────────────────────────────────────────────
  const [studySessions, setStudySessions] = useState<StudySession[]>(cachedSessions?.data ?? []);
  const [sessionModalVisible, setSessionModalVisible] = useState(false);
  const [logChapter, setLogChapter] = useState<Chapter | null>(null);

  const todayLoggedChapterIds = useMemo(() => {
    const today = todayLocal();
    const ids = new Set<string>();
    for (const session of studySessions) {
      if (session.study_date === today) {
        ids.add(session.chapter_id);
      }
    }
    return ids;
  }, [studySessions]);

  // ── Flashcard state ───────────────────────────────────────────────────
  // Always reset flashcard drill-in when subject changes
  const [selectedChapterForFlashcards, setSelectedChapterForFlashcards] = useState<Chapter | null>(null);
  useEffect(() => { setSelectedChapterForFlashcards(null); }, [id]);

  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [loadingFlashcards, setLoadingFlashcards] = useState(false);
  const [showAddFlashcard, setShowAddFlashcard] = useState(false);
  const [editingFlashcard, setEditingFlashcard] = useState<Flashcard | null>(null);
  const [showImportFlashcards, setShowImportFlashcards] = useState(false);
  const [showGenerateFlashcards, setShowGenerateFlashcards] = useState(false);
  // Read flashcard count from boot cache — available instantly, no API call needed
  const cachedCount = cacheGet<number>(`flashcardCount:${id}`);
  const [flashcardCount, setFlashcardCount] = useState(cachedCount?.data ?? 0);
  const [chapterFlashcardCounts, setChapterFlashcardCounts] = useState<Map<string, number>>(new Map());

  // ── Confidence + Insights flashcards ────────────────────────────────────
  const [confidenceMap, setConfidenceMap] = useState<Map<string, number>>(new Map());
  const [insightsFlashcards, setInsightsFlashcards] = useState<Flashcard[] | undefined>(undefined);

  // Fetch confidence data when insights tab is active and chapters are loaded
  useEffect(() => {
    if (activeTab !== 'insights' || !id || chapters.length === 0) return;
    const chapterIds = chapters.map((ch) => ch.id);
    db.fetchChapterConfidence(chapterIds)
      .then(setConfidenceMap)
      .catch(() => {});
    db.fetchFlashcardsBySubject(id)
      .then(setInsightsFlashcards)
      .catch(() => {});
  }, [activeTab, id, chapters]);

  // ── Flashcard count for Study Flashcards button ─────────────────────────
  const refreshFlashcardCount = useCallback(() => {
    if (!id) return;
    db.countFlashcardsBySubject(id).then((count) => {
      setFlashcardCount(count);
      cacheSet(`flashcardCount:${id}`, count);
    }).catch((err) =>
      console.warn('[subject] flashcard count failed:', err)
    );
    // Also fetch per-chapter counts
    db.fetchFlashcardsBySubject(id).then((cards) => {
      const counts = new Map<string, number>();
      for (const c of cards) {
        counts.set(c.chapter_id, (counts.get(c.chapter_id) ?? 0) + 1);
      }
      setChapterFlashcardCounts(counts);
    }).catch(() => {});
  }, [id]);

  // ── Fetch data ─────────────────────────────────────────────────────────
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
      if (!cached.isStale) { perf.end('load:sessions'); return; }
    }
    try {
      const data = await db.fetchStudySessions(id);
      cacheSet(`sessions:${id}`, data);
      setStudySessions(data);
    } catch (error) {
      console.error('Failed to fetch study sessions:', error);
    } finally {
      perf.end('load:sessions');
    }
  }, [id]);

  // Smart focus-refetch: only reload data whose cache was invalidated
  const hasMounted = React.useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!hasMounted.current) {
        // First mount: chapters are cached from boot, lazy-load papers + sessions
        loadChapters();
        loadPastPapers();
        loadStudySessions();
        refreshFlashcardCount();
        hasMounted.current = true;
      } else {
        // Subsequent focuses: only refetch what was invalidated
        if (!cacheHas(`chapters:${id}`)) loadChapters();
        if (!cacheHas(`pastPapers:${id}`)) loadPastPapers();
        if (!cacheHas(`sessions:${id}`)) loadStudySessions();
        refreshFlashcardCount();
      }
    }, [id, loadChapters, loadPastPapers, loadStudySessions, refreshFlashcardCount])
  );

  // Reset to chapter list whenever this screen regains focus.
  // useFocusEffect fires on every focus (including re-navigation to the same id),
  // unlike navigation.addListener in useEffect which can miss events on reused screens.
  useFocusEffect(
    useCallback(() => {
      setSelectedChapterForFlashcards(null);
    }, [])
  );

  const tabSwitchTimestamp = useRef(0);

  const handleTabPress = useCallback((tab: Tab) => {
    tabSwitchTimestamp.current = Date.now();
    setActiveTab(tab);
    setSelectedChapterForFlashcards(null);
    setTabBarHidden(false);
  }, [setTabBarHidden]);

  // Hide tab bar when scrolling down in tab content
  // Ignore scroll events for 300ms after tab switch to prevent stale scroll from re-hiding
  const handleContentScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Date.now() - tabSwitchTimestamp.current < 300) return;
    setTabBarHidden(e.nativeEvent.contentOffset.y > 10);
  }, [setTabBarHidden]);

  // Reset tab bar visibility when leaving the screen
  useFocusEffect(
    useCallback(() => {
      return () => { setTabBarHidden(false); };
    }, [setTabBarHidden])
  );

  // ── Chapter handlers ───────────────────────────────────────────────────

  const handleToggleChapter = useThrottledPress(useCallback(async (chapterId: string) => {
    const current = chaptersRef.current;
    const chapter = current.find((ch) => ch.id === chapterId);
    if (!chapter) return;
    const wasCompleted = chapter.topicals_completed;
    const updatedChapters = current.map((ch) =>
      ch.id === chapterId ? { ...ch, topicals_completed: !wasCompleted } : ch
    );
    setChapters(updatedChapters);
    cacheSet(`chapters:${id}`, updatedChapters);
    updateHomeProgress(id!, wasCompleted ? -1 : 1);
    cacheSet('homeDirty', true, { notify: true });
    try {
      await db.updateChapter(chapterId, { topicals_completed: !wasCompleted });
    } catch (error) {
      console.error('Failed to toggle chapter:', error);
      const revertedChapters = chaptersRef.current.map((ch) =>
        ch.id === chapterId ? { ...ch, topicals_completed: wasCompleted } : ch
      );
      setChapters(revertedChapters);
      cacheSet(`chapters:${id}`, revertedChapters);
      updateHomeProgress(id!, wasCompleted ? 1 : -1);
      cacheSet('homeDirty', true, { notify: true });
    }
  }, [id]));

  const handleAddChapter = useThrottledPress(useCallback(async (name: string) => {
    if (!id) return;
    try {
      if (editingChapter) {
        await db.updateChapter(editingChapter.id, { name });
        const updatedChapters = chapters.map((ch) => (ch.id === editingChapter.id ? { ...ch, name } : ch));
        setChapters(updatedChapters);
        cacheSet(`chapters:${id}`, updatedChapters);
      } else {
        const newChapter = await db.createChapter(id, name, chapters.length);
        const updatedChapters = [...chapters, newChapter];
        setChapters(updatedChapters);
        cacheSet(`chapters:${id}`, updatedChapters);
        cacheUpdate<HomeData>('homeData', (prev) => {
          const progressMap = new Map(prev.progressMap);
          const current = progressMap.get(id!) ?? { completed: 0, total: 0 };
          const updated = { ...current, total: current.total + 1 };
          progressMap.set(id!, updated);
          return { ...prev, progressMap: [...progressMap] };
        });
      }
      cacheSet('homeDirty', true, { notify: true });
    } catch (error) {
      console.error('Failed to save chapter:', error);
    }
    setEditingChapter(null);
    setChapterModalVisible(false);
  }, [id, editingChapter, chapters]));

  const handleEditChapter = useCallback((chapter: Chapter) => {
    setEditingChapter(chapter);
    setChapterModalVisible(true);
  }, []);

  const handleDeleteChapter = useThrottledPress(useCallback(async (chapterId: string) => {
    const current = chaptersRef.current;
    const chapter = current.find((ch) => ch.id === chapterId);
    try {
      await db.deleteChapter(chapterId);
      cacheInvalidate(`flashcards:${chapterId}`);
      const updatedChapters = current.filter((ch) => ch.id !== chapterId);
      setChapters(updatedChapters);
      // Remove sessions for the deleted chapter from local state + cache
      const updatedSessions = studySessions.filter((s) => s.chapter_id !== chapterId);
      setStudySessions(updatedSessions);
      cacheSet(`sessions:${id}`, updatedSessions);
      cacheSet(`chapters:${id}`, updatedChapters);
      // Sync past papers — DB cascade already removed the junction row,
      // so strip the deleted chapter from local difficultChapters arrays.
      const updatedPapers = pastPapers.map((p) => ({
        ...p,
        difficultChapters: p.difficultChapters.filter((ch) => ch.id !== chapterId),
      }));
      setPastPapers(updatedPapers);
      cacheSet(`pastPapers:${id}`, updatedPapers);
      cacheUpdate<HomeData>('homeData', (prev) => {
        const progressMap = new Map(prev.progressMap);
        const current = progressMap.get(id!) ?? { completed: 0, total: 0 };
        progressMap.set(id!, {
          completed: Math.max(0, current.completed - (chapter?.topicals_completed ? 1 : 0)),
          total: Math.max(0, current.total - 1),
        });
        return { ...prev, progressMap: [...progressMap] };
      });
      // Notify home screen to rebuild revision items immediately
      cacheSet('homeDirty', true, { notify: true });
    } catch (error) {
      console.error('Failed to delete chapter:', error);
    }
  }, [studySessions, pastPapers, id]));

  // ── Flashcard handlers ──────────────────────────────────────────────────
  const handleChapterFlashcards = useCallback(async (chapter: Chapter) => {
    setSelectedChapterForFlashcards(chapter);
    const cached = cacheGet<Flashcard[]>(`flashcards:${chapter.id}`);
    if (cached && !cached.isStale) {
      setFlashcards(cached.data);
      return;
    }
    // Show cached data immediately while revalidating, or show spinner if no cache
    if (cached) {
      setFlashcards(cached.data);
    } else {
      setLoadingFlashcards(true);
    }
    try {
      const cards = await db.fetchFlashcards(chapter.id);
      cacheSet(`flashcards:${chapter.id}`, cards);
      setFlashcards(cards);
    } catch (err: any) {
      if (!cached) {
        alert('Error', 'Could not load flashcards. Please try again.');
        setSelectedChapterForFlashcards(null);
      }
    } finally {
      setLoadingFlashcards(false);
    }
  }, [alert]);

  const handleAddFlashcard = useCallback(async (front: string, back: string) => {
    if (!selectedChapterForFlashcards || !id) return;
    try {
      let updatedCards: Flashcard[];
      if (editingFlashcard) {
        const updated = await db.updateFlashcard(editingFlashcard.id, { front, back });
        updatedCards = flashcards.map(f => f.id === updated.id ? updated : f);
      } else {
        const created = await db.createFlashcard(selectedChapterForFlashcards.id, id, front, back);
        updatedCards = [...flashcards, created];
      }
      setFlashcards(updatedCards);
      cacheSet(`flashcards:${selectedChapterForFlashcards.id}`, updatedCards);
      setShowAddFlashcard(false);
      setEditingFlashcard(null);
      refreshFlashcardCount();
    } catch (err: any) {
      alert('Error', toUserMessage(err));
    }
  }, [selectedChapterForFlashcards, id, editingFlashcard, flashcards, refreshFlashcardCount, alert]);

  const handleDeleteFlashcard = useCallback(async (flashcardId: string) => {
    if (!selectedChapterForFlashcards) return;
    try {
      await db.deleteFlashcard(flashcardId);
      const updatedCards = flashcards.filter(f => f.id !== flashcardId);
      setFlashcards(updatedCards);
      cacheSet(`flashcards:${selectedChapterForFlashcards.id}`, updatedCards);
      refreshFlashcardCount();
    } catch (err: any) {
      alert('Error', toUserMessage(err));
    }
  }, [selectedChapterForFlashcards, flashcards, refreshFlashcardCount, alert]);

  const handleFlashcardImportComplete = useCallback(async () => {
    if (!selectedChapterForFlashcards) return;
    try {
      const cards = await db.fetchFlashcards(selectedChapterForFlashcards.id);
      setFlashcards(cards);
      cacheSet(`flashcards:${selectedChapterForFlashcards.id}`, cards);
    } catch (err) {
      console.warn('[subject] flashcard refresh after import failed:', err);
    }
    refreshFlashcardCount();
  }, [selectedChapterForFlashcards, refreshFlashcardCount]);

  const handleAIGenerateComplete = useCallback(async (count: number) => {
    if (!selectedChapterForFlashcards) return;
    setShowGenerateFlashcards(false);
    cacheInvalidate(`flashcards:${selectedChapterForFlashcards.id}`);
    try {
      const cards = await db.fetchFlashcards(selectedChapterForFlashcards.id);
      setFlashcards(cards);
      cacheSet(`flashcards:${selectedChapterForFlashcards.id}`, cards);
    } catch (err) {
      console.warn('[subject] flashcard refresh after AI generate failed:', err);
    }
    refreshFlashcardCount();
  }, [selectedChapterForFlashcards, refreshFlashcardCount]);

  const handleBackFromFlashcards = useCallback(() => {
    setSelectedChapterForFlashcards(null);
    setFlashcards([]);
    refreshFlashcardCount();
  }, [refreshFlashcardCount]);

  // ── Chapter tap handlers ────────────────────────────────────────────────

  const handleQuickLog = useCallback(async (chapterId: string, chapterName: string) => {
    if (!id) return;
    const today = todayLocal();
    if (todayLoggedChapterIds.has(chapterId)) {
      alert('Already Logged', `"${chapterName}" has already been logged for today.`);
      return;
    }
    try {
      const newSession = await db.createStudySession(id, chapterId, chapterName, today);
      const updatedSessions = [newSession, ...studySessions];
      setStudySessions(updatedSessions);
      cacheSet(`sessions:${id}`, updatedSessions);
      const newDue = newSession.revisions.filter((r) => !r.completed && r.date === today).length;
      if (newDue > 0) updateHomeDueCount(id, newDue);
      cacheSet('homeDirty', true, { notify: true });
      alert('Session Logged', `Study session for "${chapterName}" has been logged for today.`);
    } catch (error: any) {
      alert('Error', `Failed to log study session: ${error?.message ?? 'Unknown error'}`);
    }
  }, [id, studySessions, alert]);

  const handleChapterLog = useCallback((chapter: Chapter) => {
    setLogChapter(chapter);
    setSessionModalVisible(true);
  }, []);

  // ── Past Paper handlers ────────────────────────────────────────────────

  const handleAddPastPaper = useThrottledPress(useCallback(async (
    data: { session: PastPaper['session']; year: number; paperNumber: string; score: number },
    chapterIds: string[]
  ) => {
    if (!id) return;
    try {
      if (editingPaper) {
        const updatedChapters = await db.updatePastPaper(editingPaper.id, data, chapterIds, chapters);
        const updatedPapers = pastPapers.map((p) =>
          p.id === editingPaper.id
            ? {
                ...p,
                session: (data.session as PastPaper['session']) ?? p.session,
                year: data.year ?? p.year,
                paperNumber: data.paperNumber ?? p.paperNumber,
                score: data.score ?? p.score,
                difficultChapters: updatedChapters ?? p.difficultChapters,
              }
            : p
        );
        setPastPapers(updatedPapers);
        cacheSet(`pastPapers:${id}`, updatedPapers);
      } else {
        const newPaper = await db.createPastPaper(id, data, chapterIds, chapters);
        const updatedPapers = [newPaper, ...pastPapers];
        setPastPapers(updatedPapers);
        cacheSet(`pastPapers:${id}`, updatedPapers);
      }
      cacheSet('homeDirty', true, { notify: true });
    } catch (error) {
      console.error('Failed to save past paper:', error);
    }
    setEditingPaper(null);
    setPaperModalVisible(false);
  }, [id, editingPaper, pastPapers, chapters]));

  const handleEditPastPaper = useCallback((paper: PastPaper) => {
    setEditingPaper(paper);
    setPaperModalVisible(true);
  }, []);

  const handleDeletePastPaper = useThrottledPress(useCallback(async (paperId: string) => {
    try {
      await db.deletePastPaper(paperId);
      const updatedPapers = pastPapers.filter((p) => p.id !== paperId);
      setPastPapers(updatedPapers);
      cacheSet(`pastPapers:${id}`, updatedPapers);
      cacheSet('homeDirty', true, { notify: true });
    } catch (error) {
      console.error('Failed to delete past paper:', error);
    }
  }, [id, pastPapers]));

  // ── Past Paper Note handlers ───────────────────────────────────────────

  const handleOpenNote = useCallback((paper: PastPaper) => {
    setAddNotePaper(paper);
  }, []);

  const handleViewNotes = useCallback((paper: PastPaper) => {
    setNotesListPaper(paper);
  }, []);

  const handleSelectNote = useCallback((note: PastPaperNote) => {
    const paper = pastPapers.find((p) => p.id === note.past_paper_id);
    setNotesListPaper(null);
    setViewNote(note);
    setViewNotePaper(paper ?? null);
    setNoteReadOnly(true);
  }, [pastPapers]);

  const handleEditNoteFromView = useCallback((_note: PastPaperNote) => {
    setNoteReadOnly(false);
  }, []);

  const handleSaveNote = useThrottledPress(useCallback(async (paperId: string, title: string, body: string, noteId?: string) => {
    try {
      let updatedPapers: PastPaper[];
      if (noteId) {
        await db.updatePastPaperNote(noteId, title, body);
        const updatedAt = new Date().toISOString();
        updatedPapers = pastPapers.map((p) =>
          p.id === paperId
            ? { ...p, notes: p.notes.map((n) => n.id === noteId ? { ...n, title, body, updated_at: updatedAt } : n) }
            : p
        );
      } else {
        const newNote = await db.createPastPaperNote(paperId, title, body);
        updatedPapers = pastPapers.map((p) =>
          p.id === paperId ? { ...p, notes: [...p.notes, newNote] } : p
        );
      }
      setPastPapers(updatedPapers);
      cacheSet(`pastPapers:${id}`, updatedPapers);
      setAddNotePaper(null);
      setViewNotePaper(null);
      setViewNote(null);
    } catch (error) {
      console.error('Failed to save note:', error);
    }
  }, [id, pastPapers]));

  const handleDeleteNote = useThrottledPress(useCallback(async (paperId: string, noteId: string) => {
    try {
      await db.deletePastPaperNote(noteId);
      const updatedPapers = pastPapers.map((p) =>
        p.id === paperId ? { ...p, notes: p.notes.filter((n) => n.id !== noteId) } : p
      );
      setPastPapers(updatedPapers);
      cacheSet(`pastPapers:${id}`, updatedPapers);
      setViewNotePaper(null);
      setViewNote(null);
    } catch (error) {
      console.error('Failed to delete note:', error);
    }
  }, [id, pastPapers]));

  // ── Study Session handlers ─────────────────────────────────────────────

  const handleAddStudySession = useCallback(async (chapterId: string, chapterName: string, studyDate: string) => {
    if (!id) return;
    try {
      const newSession = await db.createStudySession(id, chapterId, chapterName, studyDate);
      const updatedSessions = [newSession, ...studySessions];
      setStudySessions(updatedSessions);
      cacheSet(`sessions:${id}`, updatedSessions);
      const today = todayLocal();
      const newDue = newSession.revisions.filter((r) => !r.completed && r.date === today).length;
      if (newDue > 0) updateHomeDueCount(id, newDue);
      cacheSet('homeDirty', true, { notify: true });
      setSessionModalVisible(false);
      setLogChapter(null);
      alert('Session Logged', `Study session for "${chapterName}" has been logged.`);
    } catch (error: any) {
      alert('Error', `Failed to log study session: ${error?.message ?? 'Unknown error'}`);
      setSessionModalVisible(false);
      setLogChapter(null);
    }
  }, [id, studySessions, alert]);

  const handleToggleRevision = useThrottledPress(useCallback(async (sessionId: string, revisionId: string, completed: boolean) => {
    const session = studySessions.find((s) => s.id === sessionId);
    const revision = session?.revisions.find((r) => r.id === revisionId);
    const today = todayLocal();
    const isDueToday = revision?.date === today;

    const updatedSessions = studySessions.map((s) =>
      s.id === sessionId
        ? { ...s, revisions: s.revisions.map((r) => (r.id === revisionId ? { ...r, completed } : r)) }
        : s
    );
    setStudySessions(updatedSessions);
    // Update sessions cache in-place so home screen reads fresh data without a reboot
    cacheSet(`sessions:${id}`, updatedSessions);
    if (isDueToday) {
      updateHomeDueCount(id!, completed ? -1 : 1);
    }

    try {
      await db.toggleRevision(sessionId, revisionId, completed);
    } catch (error) {
      console.error('Failed to toggle revision:', error);
      const revertedSessions = studySessions.map((s) =>
        s.id === sessionId
          ? { ...s, revisions: s.revisions.map((r) => (r.id === revisionId ? { ...r, completed: !completed } : r)) }
          : s
      );
      setStudySessions(revertedSessions);
      cacheSet(`sessions:${id}`, revertedSessions);
      if (isDueToday) {
        updateHomeDueCount(id!, completed ? 1 : -1);
      }
    }
  }, [studySessions, id]));

  // ── FAB action per tab ─────────────────────────────────────────────────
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
    } else {
      setFABAction(null);
    }
  }, [activeTab, setFABAction]);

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

  // Show skeleton placeholders until primary data is ready
  if (loadingChapters || loadingPapers) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <SubjectDetailSkeleton />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.7}>{subject.name}</Text>
        {activeTab !== 'insights' ? (
          <TouchableOpacity
            onPress={() => {
              if (activeTab === 'chapters') {
                setEditingChapter(null);
                setChapterModalVisible(true);
              } else if (activeTab === 'pastPapers') {
                setEditingPaper(null);
                setPaperModalVisible(true);
              }
            }}
            style={styles.addButton}
            activeOpacity={0.8}
          >
            <Plus size={20} color={colors.primaryText} />
          </TouchableOpacity>
        ) : (
          <View style={styles.backButton} />
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabBarWrapper}>
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = activeTab === tab.key;
            const isInsights = tab.key === 'insights';
            const activeColor = isInsights ? colors.purple : colors.accent;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, isActive && styles.tabActive, isActive && isInsights && styles.tabActiveInsights]}
                onPress={() => handleTabPress(tab.key)}
              >
                <IconComponent
                  size={20}
                  color={isActive ? activeColor : colors.secondaryText}
                  style={styles.tabIcon}
                />
                <Text style={[styles.tabText, isActive && styles.tabTextActive, isActive && isInsights && styles.tabTextActiveInsights]}>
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
          selectedChapterForFlashcards ? (
            <View style={{ flex: 1 }}>
              {loadingFlashcards ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={colors.accent} />
                </View>
              ) : (
                <FlashcardList
                  flashcards={flashcards}
                  chapterName={selectedChapterForFlashcards.name}
                  onBack={handleBackFromFlashcards}
                  onAdd={() => { setEditingFlashcard(null); setShowAddFlashcard(true); }}
                  onImport={() => setShowImportFlashcards(true)}
                  onGenerate={() => setShowGenerateFlashcards(true)}
                  onEdit={(f) => { setEditingFlashcard(f); setShowAddFlashcard(true); }}
                  onDelete={handleDeleteFlashcard}
                  onScroll={handleContentScroll}
                />
              )}
            </View>
          ) : loadingChapters ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : (
            <>
              <ChapterList
                headerComponent={flashcardCount > 0 ? (
                  <TouchableOpacity
                    style={styles.studyFlashcardsBtn}
                    activeOpacity={0.7}
                    onPress={() => {
                      const tabGroup = (segments as string[]).includes('(subjects)') ? '(subjects)' : '(home)';
                      router.navigate({ pathname: `/(tabs)/${tabGroup}/study-flashcards`, params: { subjectId: subject.id } } as any);
                    }}
                  >
                    <Cards size={18} color={colors.accentText} />
                    <Text style={styles.studyFlashcardsBtnText}>Study Flashcards ({flashcardCount})</Text>
                  </TouchableOpacity>
                ) : null}
                chapters={chapters}
                studySessions={studySessions}
                todayLoggedChapterIds={todayLoggedChapterIds}
                flashcardCountMap={chapterFlashcardCounts}
                onToggle={handleToggleChapter}
                onQuickLog={handleQuickLog}
                onLog={handleChapterLog}
                onFlashcards={handleChapterFlashcards}
                onEdit={handleEditChapter}
                onDelete={handleDeleteChapter}
                onScroll={handleContentScroll}
              />
            </>
          )
        )}
        {activeTab === 'pastPapers' && (
          loadingPapers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : (
            <PastPapersTab
              pastPapers={pastPapers}
              onEdit={handleEditPastPaper}
              onDelete={handleDeletePastPaper}
              onAddNote={handleOpenNote}
              onViewNotes={handleViewNotes}
              onScroll={handleContentScroll}
            />
          )
        )}
        {activeTab === 'insights' && (
          loadingPapers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : (
            <InsightsTab pastPapers={pastPapers} studySessions={studySessions} chapters={chapters} confidenceMap={confidenceMap} flashcards={insightsFlashcards} onScroll={handleContentScroll} />
          )
        )}
      </View>

      {/* Modals */}
      {chapterModalVisible && (
        <AddChapterModal
          visible={chapterModalVisible}
          editingChapter={editingChapter}
          onSubmit={handleAddChapter}
          onClose={() => { setEditingChapter(null); setChapterModalVisible(false); }}
        />
      )}

      {paperModalVisible && (
        <AddPastPaperModal
          visible={paperModalVisible}
          chapters={chapters}
          editingPaper={editingPaper}
          onSubmit={handleAddPastPaper}
          onClose={() => { setEditingPaper(null); setPaperModalVisible(false); }}
        />
      )}

      {sessionModalVisible && (
        <AddStudySessionModal
          visible={sessionModalVisible}
          chapter={logChapter}
          onSubmit={handleAddStudySession}
          onClose={() => { setSessionModalVisible(false); setLogChapter(null); }}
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

      {showAddFlashcard && (
        <AddFlashcardModal
          visible={showAddFlashcard}
          editingFlashcard={editingFlashcard}
          onSubmit={handleAddFlashcard}
          onClose={() => { setShowAddFlashcard(false); setEditingFlashcard(null); }}
        />
      )}

      {showImportFlashcards && selectedChapterForFlashcards && (
        <ImportFlashcardsModal
          visible={showImportFlashcards}
          chapterId={selectedChapterForFlashcards.id}
          subjectId={subject?.id ?? ''}
          onImportComplete={handleFlashcardImportComplete}
          onClose={() => setShowImportFlashcards(false)}
        />
      )}

      {showGenerateFlashcards && selectedChapterForFlashcards && subject && (
        <GenerateFlashcardsModal
          visible={showGenerateFlashcards}
          subjectName={subject.name}
          chapterName={selectedChapterForFlashcards.name}
          chapterId={selectedChapterForFlashcards.id}
          subjectId={subject.id}
          onComplete={handleAIGenerateComplete}
          onClose={() => setShowGenerateFlashcards(false)}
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
      width: ms(44),
      height: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    addButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.card2,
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
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.sm,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.sm,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabActive: {
      borderBottomColor: colors.accent,
    },
    tabIcon: {
      marginBottom: sh(2),
    },
    tabText: {
      ...Typography.overline,
      textTransform: undefined,
      letterSpacing: undefined,
      color: colors.secondaryText,
    },
    tabTextActive: {
      color: colors.accent,
    },
    tabActiveInsights: {
      borderBottomColor: colors.purple,
    },
    tabTextActiveInsights: {
      color: colors.purple,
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
    studyFlashcardsBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: sh(10),
      paddingHorizontal: Spacing.lg,
      marginHorizontal: Spacing.lg,
      marginTop: Spacing.md,
      marginBottom: Spacing.md,
      alignSelf: 'center',
    },
    studyFlashcardsBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
  });
