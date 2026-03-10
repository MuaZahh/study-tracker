// Centralized boot preloader — runs once after subjects load.
// Populates the in-memory cache for all subjects so every screen
// renders instantly from cache with zero network calls.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheGet, cacheSet, cacheHas } from '@/src/lib/dataCache';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { todayLocal } from '@/src/lib/dates';
import { perf } from '@/src/lib/perf';
import * as db from '@/src/services/supabaseService';
import type { Subject, StudySession, Chapter, PastPaper, TimerSession } from '@/src/types/database';
import type { RevisionItem } from '@/src/components/home/RevisionCard';
import { computeInsights, selectTopInsight, type CrossSubjectInsight, type InsightRotationState } from '@/src/lib/crossSubjectInsights';

const HOME_DATA_STORAGE_KEY = 'homeData_cache';
const INSIGHT_ROTATION_KEY = 'insight_rotation_state';

export interface HomeData {
  dueMap: [string, number][];
  progressMap: [string, { completed: number; total: number }][];
  dueTodayTotal: number;
}

export interface BootResult {
  homeData: HomeData;
  todayRevisions: RevisionItem[];
  allSessions: StudySession[];
  weeklyStats: { revisionsCompleted: number; revisionsTotal: number; daysActive: number; studyTimeSeconds: number };
  streak: number;
  insights: CrossSubjectInsight[];
  activeInsight: CrossSubjectInsight | null;
}

// Helper: get start of week (Monday) as YYYY-MM-DD
function getWeekStart(todayStr: string): string {
  const d = new Date(todayStr + 'T00:00:00');
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}

// Helper: compute streak
function computeStreak(allSessions: StudySession[]): number {
  const completedDates = new Set<string>();
  for (const s of allSessions) {
    for (const r of s.revisions) {
      if (r.completed) completedDates.add(r.date);
    }
  }
  if (completedDates.size === 0) return 0;

  const today = todayLocal();
  const d = new Date(today + 'T00:00:00');
  d.setDate(d.getDate() - 1); // start from yesterday

  let streak = 0;
  while (completedDates.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/**
 * Preload all subject data with BULK queries.
 * Only 3 Supabase calls total: chapters, sessions, timer_sessions.
 * Falls back to per-subject cache when forceNetwork=false and data exists.
 */
export async function preloadAllSubjectData(subjects: Subject[], forceNetwork = false): Promise<BootResult> {
  if (subjects.length === 0) {
    const empty: HomeData = { dueMap: [], progressMap: [], dueTodayTotal: 0 };
    return {
      homeData: empty,
      todayRevisions: [],
      allSessions: [],
      weeklyStats: { revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0 },
      streak: 0,
      insights: [],
      activeInsight: null,
    };
  }

  perf.start('boot:preload');
  const today = todayLocal();
  const weekStart = getWeekStart(today);
  const subjectIds = new Set(subjects.map(s => s.id));

  // Determine if we can use cache for everything
  const allCached = !forceNetwork && subjects.every(s =>
    cacheHas(`sessions:${s.id}`) && cacheHas(`chapters:${s.id}`) && cacheHas(`timerSessions:${s.id}`) && cacheHas(`pastPapers:${s.id}`)
  );

  let allChapters: Chapter[];
  let allSessions: StudySession[];
  let allTimerSessions: TimerSession[];
  let allPastPapers: PastPaper[];

  if (allCached) {
    // Read everything from in-memory cache — zero network calls
    allChapters = [];
    allSessions = [];
    allTimerSessions = [];
    allPastPapers = [];
    for (const s of subjects) {
      allChapters.push(...(cacheGet<Chapter[]>(`chapters:${s.id}`)!.data));
      allSessions.push(...(cacheGet<StudySession[]>(`sessions:${s.id}`)!.data));
      allTimerSessions.push(...(cacheGet<TimerSession[]>(`timerSessions:${s.id}`)!.data));
      allPastPapers.push(...(cacheGet<PastPaper[]>(`pastPapers:${s.id}`)!.data));
    }
  } else {
    // 4 bulk Supabase calls — fetch ALL data for this user at once
    let flashcardCounts: Map<string, number>;
    [allChapters, allSessions, allTimerSessions, allPastPapers, flashcardCounts] = await Promise.all([
      db.fetchAllChapters(),
      db.fetchAllStudySessions(),
      db.fetchAllTimerSessions(),
      db.fetchAllPastPapers(),
      db.fetchAllFlashcardCounts(),
    ]);
    // Cache flashcard counts per subject so the Study button renders instantly
    for (const s of subjects) {
      cacheSet(`flashcardCount:${s.id}`, flashcardCounts.get(s.id) ?? 0);
    }

    // Filter to only subjects we know about & populate per-subject cache
    allChapters = allChapters.filter(c => subjectIds.has(c.subject_id));
    allSessions = allSessions.filter(s => subjectIds.has(s.subject_id));
    allTimerSessions = allTimerSessions.filter(t => subjectIds.has(t.subject_id));
    allPastPapers = allPastPapers.filter(p => subjectIds.has(p.subject_id));

    // Populate per-subject cache for future use
    const chaptersBySubject = new Map<string, Chapter[]>();
    const sessionsBySubject = new Map<string, StudySession[]>();
    const timerBySubject = new Map<string, TimerSession[]>();
    const papersBySubject = new Map<string, PastPaper[]>();

    for (const s of subjects) {
      chaptersBySubject.set(s.id, []);
      sessionsBySubject.set(s.id, []);
      timerBySubject.set(s.id, []);
      papersBySubject.set(s.id, []);
    }
    for (const c of allChapters) chaptersBySubject.get(c.subject_id)?.push(c);
    for (const s of allSessions) sessionsBySubject.get(s.subject_id)?.push(s);
    for (const t of allTimerSessions) timerBySubject.get(t.subject_id)?.push(t);
    for (const p of allPastPapers) papersBySubject.get(p.subject_id)?.push(p);

    for (const s of subjects) {
      cacheSet(`chapters:${s.id}`, chaptersBySubject.get(s.id)!);
      cacheSet(`sessions:${s.id}`, sessionsBySubject.get(s.id)!);
      cacheSet(`timerSessions:${s.id}`, timerBySubject.get(s.id)!);
      cacheSet(`pastPapers:${s.id}`, papersBySubject.get(s.id)!);
    }
  }

  // Group by subject for computation
  const chaptersBySubject = new Map<string, Chapter[]>();
  const sessionsBySubject = new Map<string, StudySession[]>();
  const timerBySubject = new Map<string, TimerSession[]>();
  for (const s of subjects) {
    chaptersBySubject.set(s.id, []);
    sessionsBySubject.set(s.id, []);
    timerBySubject.set(s.id, []);
  }
  for (const c of allChapters) chaptersBySubject.get(c.subject_id)?.push(c);
  for (const s of allSessions) sessionsBySubject.get(s.subject_id)?.push(s);
  for (const t of allTimerSessions) timerBySubject.get(t.subject_id)?.push(t);

  // Compute per-subject stats
  const revisionItems: RevisionItem[] = [];
  const dueMap = new Map<string, number>();
  const progressMap = new Map<string, { completed: number; total: number }>();
  let totalDueToday = 0;

  for (const subject of subjects) {
    const chapters = chaptersBySubject.get(subject.id) ?? [];
    const sessions = sessionsBySubject.get(subject.id) ?? [];
    const timerSessions = timerBySubject.get(subject.id) ?? [];

    // Cache timer hours
    let timerSeconds = 0;
    for (const t of timerSessions) timerSeconds += t.duration_seconds;
    cacheSet(`timerHours:${subject.id}`, timerSeconds / 3600);

    const colorEntry = resolveSubjectAccent(subject);
    let subjectDue = 0;

    for (const s of sessions) {
      for (const r of s.revisions) {
        if (r.date === today) {
          subjectDue += r.completed ? 0 : 1;
          revisionItems.push({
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

    dueMap.set(subject.id, subjectDue);
    totalDueToday += subjectDue;
    progressMap.set(subject.id, {
      completed: chapters.filter(ch => ch.topicals_completed).length,
      total: chapters.length,
    });
  }

  const homeData: HomeData = {
    dueMap: [...dueMap],
    progressMap: [...progressMap],
    dueTodayTotal: totalDueToday,
  };
  cacheSet<HomeData>('homeData', homeData);
  AsyncStorage.setItem(HOME_DATA_STORAGE_KEY, JSON.stringify(homeData)).catch(() => {});

  // Sort revisions: incomplete first, then by subject name
  revisionItems.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return a.subject.localeCompare(b.subject);
  });

  // Weekly stats
  let weekCompleted = 0;
  let weekTotal = 0;
  const activeDays = new Set<string>();
  for (const s of allSessions) {
    for (const r of s.revisions) {
      if (r.date >= weekStart && r.date <= today) {
        weekTotal++;
        if (r.completed) {
          weekCompleted++;
          activeDays.add(r.date);
        }
      }
    }
  }

  // Weekly study time
  let weeklyStudyTimeSeconds = 0;
  for (const t of allTimerSessions) {
    const sessionDate = t.created_at.slice(0, 10);
    if (sessionDate >= weekStart && sessionDate <= today) {
      weeklyStudyTimeSeconds += t.duration_seconds;
    }
  }

  const streak = computeStreak(allSessions);

  // Cross-subject insights engine
  const insights = computeInsights({
    subjects, allSessions, allChapters, allPastPapers, allTimerSessions, today,
  });

  // Read rotation state and pick top insight
  let rotationState: InsightRotationState | null = null;
  try {
    const raw = await AsyncStorage.getItem(INSIGHT_ROTATION_KEY);
    if (raw) rotationState = JSON.parse(raw);
  } catch {}

  const activeInsight = selectTopInsight(insights, rotationState);

  // Save rotation state for next boot
  if (activeInsight) {
    AsyncStorage.setItem(INSIGHT_ROTATION_KEY, JSON.stringify({
      lastShownId: activeInsight.id,
      lastShownAt: new Date().toISOString(),
    })).catch(() => {});
  }

  perf.end('boot:preload');

  return {
    homeData,
    todayRevisions: revisionItems,
    allSessions,
    weeklyStats: { revisionsCompleted: weekCompleted, revisionsTotal: weekTotal, daysActive: activeDays.size, studyTimeSeconds: weeklyStudyTimeSeconds },
    streak,
    insights,
    activeInsight,
  };
}
