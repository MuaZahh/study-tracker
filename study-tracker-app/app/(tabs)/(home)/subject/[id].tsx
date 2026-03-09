import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Modal, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {CaretLeft, BookOpen, FileText, Lightbulb, X, ArrowLeft, Cards} from 'phosphor-react-native';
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
import { useFAB } from '@/src/components/common/FABContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Chapter, PastPaper, PastPaperNote, StudySession, Flashcard } from '@/src/types/database';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { cacheGet, cacheSet, cacheHas, cacheUpdate } from '@/src/lib/dataCache';
import * as db from '@/src/services/supabaseService';
import { setGoHomeCallback } from '@/src/lib/homeNavigation';
import { perf } from '@/src/lib/perf';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { maybeShowAd } from '@/src/services/adService';
import { todayLocal } from '@/src/lib/dates';
import { useThrottledPress } from '@/src/lib/useThrottledPress';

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
    console.log(`[PROGRESS] updateHomeProgress(${subjectId}, ${delta}): ${current.completed}/${current.total} → ${updated.completed}/${updated.total}`);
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
  const { isAdFree } = useSubscription();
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
    await maybeShowAd(isAdFree);
    perf.start('nav:subject→home');
    router.back();
    setTimeout(() => { goingBackRef.current = false; }, 1000);
  }, [router, isAdFree]);

  useEffect(() => {
    setGoHomeCallback(() => { handleGoBack(); });
    return () => setGoHomeCallback(null);
  }, [handleGoBack]);

  const { subjects } = useSubjects();
  const subject = subjects.find((s) => s.id === id);
  const { setFABAction } = useFAB();

  // ── Initialize from cache ─────────────────────────────────────────────
  const cachedChapters = useMemo(() => cacheGet<Chapter[]>(`chapters:${id}`), [id]);
  const cachedPapers = useMemo(() => cacheGet<PastPaper[]>(`pastPapers:${id}`), [id]);
  const cachedSessions = useMemo(() => cacheGet<StudySession[]>(`sessions:${id}`), [id]);

  const [loadingChapters, setLoadingChapters] = useState(!cachedChapters);
  const [loadingPapers, setLoadingPapers] = useState(!cachedPapers);

  // ── Chapter state ──────────────────────────────────────────────────────
  const [chapters, setChapters] = useState<Chapter[]>(cachedChapters?.data ?? []);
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
  }, [pastPapers]);

  // ── Study Session state ────────────────────────────────────────────────
  const [studySessions, setStudySessions] = useState<StudySession[]>(cachedSessions?.data ?? []);
  const [sessionModalVisible, setSessionModalVisible] = useState(false);
  const [logChapter, setLogChapter] = useState<Chapter | null>(null);

  // ── Chapter detail popup state ─────────────────────────────────────────
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);

  // ── Flashcard state ───────────────────────────────────────────────────
  const [selectedChapterForFlashcards, setSelectedChapterForFlashcards] = useState<Chapter | null>(null);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [loadingFlashcards, setLoadingFlashcards] = useState(false);
  const [showAddFlashcard, setShowAddFlashcard] = useState(false);
  const [editingFlashcard, setEditingFlashcard] = useState<Flashcard | null>(null);
  const [showImportFlashcards, setShowImportFlashcards] = useState(false);
  const [flashcardCount, setFlashcardCount] = useState(0);

  // ── Flashcard count for Study Flashcards button ─────────────────────────
  const refreshFlashcardCount = useCallback(() => {
    if (!id) return;
    db.countFlashcardsBySubject(id).then(setFlashcardCount).catch((err) =>
      console.warn('[subject] flashcard count failed:', err)
    );
  }, [id]);

  // flashcardCount is now loaded alongside chapters in the useFocusEffect below

  // ── Fetch data ─────────────────────────────────────────────────────────
  const loadChapters = useCallback(async () => {
    if (!id) return;
    perf.start('load:chapters');
    // Fetch flashcard count in parallel so the Study button renders with chapters
    const countPromise = db.countFlashcardsBySubject(id).then(setFlashcardCount).catch(() => {});
    const cached = cacheGet<Chapter[]>(`chapters:${id}`);
    if (cached) {
      setChapters(cached.data);
      await countPromise; // wait for count before showing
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
      await countPromise; // ensure count is ready before unblocking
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

  const handleTabPress = useCallback((tab: Tab) => {
    setActiveTab(tab);
  }, []);

  // ── Chapter handlers ───────────────────────────────────────────────────

  const handleToggleChapter = useThrottledPress(useCallback(async (chapterId: string) => {
    const chapter = chapters.find((ch) => ch.id === chapterId);
    if (!chapter) return;
    const wasCompleted = chapter.topicals_completed;
    console.log(`[TOGGLE] chapter "${chapter.name}" (${chapterId}): wasCompleted=${wasCompleted} → ${!wasCompleted}`);
    const updatedChapters = chapters.map((ch) =>
      ch.id === chapterId ? { ...ch, topicals_completed: !wasCompleted } : ch
    );
    setChapters(updatedChapters);
    // Update chapters cache in-place so other screens read fresh data
    cacheSet(`chapters:${id}`, updatedChapters);
    console.log(`[TOGGLE] chapters cache updated, calling updateHomeProgress(${id}, ${wasCompleted ? -1 : 1})`);
    updateHomeProgress(id!, wasCompleted ? -1 : 1);
    try {
      await db.updateChapter(chapterId, { topicals_completed: !wasCompleted });
    } catch (error) {
      console.error('Failed to toggle chapter:', error);
      const revertedChapters = chapters.map((ch) =>
        ch.id === chapterId ? { ...ch, topicals_completed: wasCompleted } : ch
      );
      setChapters(revertedChapters);
      cacheSet(`chapters:${id}`, revertedChapters);
      updateHomeProgress(id!, wasCompleted ? 1 : -1);
    }
  }, [chapters, id]));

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
        console.log(`[ADD_CH] Added chapter "${name}" to subject ${id}, total chapters now: ${updatedChapters.length}`);
        cacheUpdate<HomeData>('homeData', (prev) => {
          const progressMap = new Map(prev.progressMap);
          const current = progressMap.get(id!) ?? { completed: 0, total: 0 };
          const updated = { ...current, total: current.total + 1 };
          progressMap.set(id!, updated);
          console.log(`[ADD_CH] homeData progressMap for ${id}: ${current.completed}/${current.total} → ${updated.completed}/${updated.total}`);
          return { ...prev, progressMap: [...progressMap] };
        });
      }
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
    const chapter = chapters.find((ch) => ch.id === chapterId);
    try {
      await db.deleteChapter(chapterId);
      const updatedChapters = chapters.filter((ch) => ch.id !== chapterId);
      setChapters(updatedChapters);
      // Remove sessions for the deleted chapter from local state + cache
      const updatedSessions = studySessions.filter((s) => s.chapter_id !== chapterId);
      setStudySessions(updatedSessions);
      cacheSet(`sessions:${id}`, updatedSessions);
      cacheSet(`chapters:${id}`, updatedChapters);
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
  }, [chapters, studySessions, id]));

  // ── Flashcard handlers ──────────────────────────────────────────────────
  const handleChapterFlashcards = useCallback(async (chapter: Chapter) => {
    setSelectedChapterForFlashcards(chapter);
    setLoadingFlashcards(true);
    try {
      const cards = await db.fetchFlashcards(chapter.id);
      setFlashcards(cards);
    } catch (err: any) {
      alert('Error', 'Could not load flashcards. Please try again.');
      setSelectedChapterForFlashcards(null);
    } finally {
      setLoadingFlashcards(false);
    }
  }, [alert]);

  const handleAddFlashcard = useCallback(async (front: string, back: string) => {
    if (!selectedChapterForFlashcards || !id) return;
    try {
      if (editingFlashcard) {
        const updated = await db.updateFlashcard(editingFlashcard.id, { front, back });
        setFlashcards(prev => prev.map(f => f.id === updated.id ? updated : f));
      } else {
        const created = await db.createFlashcard(selectedChapterForFlashcards.id, id, front, back);
        setFlashcards(prev => [...prev, created]);
      }
      setShowAddFlashcard(false);
      setEditingFlashcard(null);
      refreshFlashcardCount();
    } catch (err: any) {
      alert('Error', err.message ?? 'Failed to save flashcard.');
    }
  }, [selectedChapterForFlashcards, id, editingFlashcard, refreshFlashcardCount, alert]);

  const handleDeleteFlashcard = useCallback(async (flashcardId: string) => {
    try {
      await db.deleteFlashcard(flashcardId);
      setFlashcards(prev => prev.filter(f => f.id !== flashcardId));
      refreshFlashcardCount();
    } catch (err: any) {
      alert('Error', err.message ?? 'Failed to delete flashcard.');
    }
  }, [refreshFlashcardCount, alert]);

  const handleFlashcardImportComplete = useCallback(async () => {
    if (!selectedChapterForFlashcards) return;
    try {
      const cards = await db.fetchFlashcards(selectedChapterForFlashcards.id);
      setFlashcards(cards);
    } catch (err) {
      console.warn('[subject] flashcard refresh after import failed:', err);
    }
    refreshFlashcardCount();
  }, [selectedChapterForFlashcards, refreshFlashcardCount]);

  const handleBackFromFlashcards = useCallback(() => {
    setSelectedChapterForFlashcards(null);
    setFlashcards([]);
    refreshFlashcardCount();
  }, [refreshFlashcardCount]);

  // ── Chapter tap handlers (logged vs not-logged) ────────────────────────

  const handleChapterPress = useCallback((_chapter: Chapter) => {
    // No-op — use the dedicated flashcard/log buttons on each row
  }, []);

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

  const handleAddStudySession = useThrottledPress(useCallback(async (chapterId: string, chapterName: string, studyDate: string) => {
    if (!id) return;
    try {
      const newSession = await db.createStudySession(id, chapterId, chapterName, studyDate);
      const updatedSessions = [newSession, ...studySessions];
      setStudySessions(updatedSessions);
      // Update sessions cache in-place so home screen doesn't need a full reboot
      cacheSet(`sessions:${id}`, updatedSessions);
      const today = todayLocal();
      const newDue = newSession.revisions.filter((r) => !r.completed && r.date === today).length;
      if (newDue > 0) updateHomeDueCount(id, newDue);
      // Notify home screen to rebuild revision items immediately
      cacheSet('homeDirty', true, { notify: true });
    } catch (error) {
      console.error('Failed to create study session:', error);
    }
    setSessionModalVisible(false);
    setLogChapter(null);
  }, [id, studySessions]));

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

  // ── Chapter popup helpers ──────────────────────────────────────────────
  const selectedSession = useMemo(() => {
    if (!selectedChapter) return null;
    return studySessions.find((s) => s.chapter_id === selectedChapter.id) ?? null;
  }, [selectedChapter, studySessions]);

  const nextRevision = useMemo(() => {
    if (!selectedSession) return null;
    const today = todayLocal();
    const upcoming = selectedSession.revisions
      .filter((r) => !r.completed && r.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] ?? null;
  }, [selectedSession]);

  const revisionsCompleted = useMemo(() => {
    if (!selectedSession) return { done: 0, total: 0 };
    const today = todayLocal();
    const pastRevisions = selectedSession.revisions.filter((r) => r.date <= today);
    const total = pastRevisions.length;
    const done = pastRevisions.filter((r) => r.completed).length;
    return { done, total };
  }, [selectedSession]);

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
          <CaretLeft size={24} color={colors.primaryText} />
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
                  color={isActive ? colors.accent : colors.secondaryText}
                  style={styles.tabIcon}
                />
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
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
              {/* Chapter flashcards header */}
              <View style={styles.flashcardsHeader}>
                <TouchableOpacity onPress={handleBackFromFlashcards} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <ArrowLeft size={22} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.flashcardsHeaderTitle} numberOfLines={1}>
                  {selectedChapterForFlashcards.name}
                </Text>
              </View>
              {loadingFlashcards ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={colors.accent} />
                </View>
              ) : (
                <FlashcardList
                  flashcards={flashcards}
                  onAdd={() => { setEditingFlashcard(null); setShowAddFlashcard(true); }}
                  onImport={() => setShowImportFlashcards(true)}
                  onEdit={(f) => { setEditingFlashcard(f); setShowAddFlashcard(true); }}
                  onDelete={handleDeleteFlashcard}
                />
              )}
            </View>
          ) : loadingChapters ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : (
            <>
              {flashcardCount > 0 && (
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
              )}
              <ChapterList
                chapters={chapters}
                studySessions={studySessions}
                onToggle={handleToggleChapter}
                onPress={handleChapterPress}
                onLog={handleChapterLog}
                onFlashcards={handleChapterFlashcards}
                onEdit={handleEditChapter}
                onDelete={handleDeleteChapter}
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
            />
          )
        )}
        {activeTab === 'insights' && (
          loadingPapers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : (
            <InsightsTab pastPapers={pastPapers} studySessions={studySessions} chapters={chapters} />
          )
        )}
      </View>

      {/* Chapter Detail Popup */}
      {selectedChapter !== null && (
        <Modal transparent animationType="fade" visible onRequestClose={() => setSelectedChapter(null)}>
          <Pressable style={styles.popupOverlay} onPress={() => setSelectedChapter(null)}>
            <Pressable style={styles.popupCard} onPress={() => {}}>
              {/* Header */}
              <View style={styles.popupHeader}>
                <Text style={styles.popupName} numberOfLines={1}>{selectedChapter.name}</Text>
                <TouchableOpacity onPress={() => setSelectedChapter(null)} style={styles.popupClose}>
                  <X size={16} color={colors.secondaryText} />
                </TouchableOpacity>
              </View>

              {/* Status */}
              <View style={styles.popupRow}>
                <Text style={styles.popupLabel}>Status</Text>
                <View style={[styles.popupChip, {
                  backgroundColor: selectedChapter.topicals_completed
                    ? colors.successGreen + '20'
                    : colors.red + '20',
                }]}>
                  <Text style={[styles.popupChipText, {
                    color: selectedChapter.topicals_completed
                      ? colors.successGreen
                      : colors.red,
                  }]}>
                    {selectedChapter.topicals_completed ? 'Completed' : 'Not Completed'}
                  </Text>
                </View>
              </View>

              {/* Study Date */}
              {selectedSession && (
                <>
                  <View style={styles.popupRow}>
                    <Text style={styles.popupLabel}>Study Date</Text>
                    <Text style={styles.popupValue}>
                      {new Date(selectedSession.study_date + 'T00:00:00').toLocaleDateString('en-US', {
                        month: 'short', day: 'numeric', year: 'numeric'
                      })}
                    </Text>
                  </View>

                  {nextRevision && (
                    <View style={styles.popupRow}>
                      <Text style={styles.popupLabel}>Next Revision</Text>
                      <Text style={[styles.popupValue, { color: colors.accent }]}>
                        {new Date(nextRevision.date + 'T00:00:00').toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric'
                        })} ({nextRevision.cycle})
                      </Text>
                    </View>
                  )}

                  <View style={styles.popupRow}>
                    <Text style={styles.popupLabel}>Times Revised</Text>
                    <Text style={styles.popupValue}>{revisionsCompleted.done} / {revisionsCompleted.total}</Text>
                  </View>
                </>
              )}
            </Pressable>
          </Pressable>
        </Modal>
      )}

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
      marginBottom: 2,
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
    // Chapter detail popup
    popupOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.lg,
    },
    popupCard: {
      width: '100%',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.mld,
    },
    popupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.md,
    },
    popupName: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
    },
    popupClose: {
      width: 32,
      height: 32,
      borderRadius: BorderRadius.sm,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    popupRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: Spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    popupLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    popupValue: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    popupChip: {
      paddingHorizontal: Spacing.sm,
      paddingVertical: 3,
      borderRadius: BorderRadius.full,
    },
    popupChipText: {
      ...Typography.caption,
    },
    // Flashcards header
    flashcardsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
      gap: Spacing.sm,
    },
    flashcardsHeaderTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
    },
    studyFlashcardsBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: 10,
      paddingHorizontal: Spacing.lg,
      marginHorizontal: Spacing.lg,
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
      alignSelf: 'center',
    },
    studyFlashcardsBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
  });
