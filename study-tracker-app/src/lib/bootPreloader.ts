// Centralized boot preloader — runs once after subjects load.
// Populates the in-memory cache for all subjects so every screen
// renders instantly from cache with zero network calls.

import * as Sentry from '@sentry/react-native';
import { SecureStorage } from '@/src/lib/secureStorage';
import { cacheGet, cacheSet, cacheHas } from '@/src/lib/dataCache';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { todayLocal } from '@/src/lib/dates';
import { perf } from '@/src/lib/perf';
import * as db from '@/src/services/supabaseService';
import { supabase } from '@/src/lib/supabase';
import type { Subject, StudySession, Chapter, TimerSession } from '@/src/types/database';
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
  weeklyStats: { revisionsCompleted: number; revisionsTotal: number; daysActive: number; studyTimeSeconds: number; lastWeekStudyTimeSeconds: number };
  weeklyGoalHours: number;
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

// Helper: compute streak — counts consecutive days with at least one completed revision.
// Starts from today (if today has completions) or yesterday, and counts backwards.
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

  // If today has completions, start counting from today.
  // Otherwise start from yesterday (the user might complete something later today).
  if (!completedDates.has(today)) {
    d.setDate(d.getDate() - 1);
  }

  let streak = 0;
  while (completedDates.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/** Get the Monday of the current week as YYYY-MM-DD. */
function getCurrentWeekMonday(todayStr: string): string {
  const today = new Date(todayStr + 'T00:00:00');
  const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon, ...
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(today);
  monday.setDate(today.getDate() - mondayOffset);
  return monday.toISOString().slice(0, 10);
}

/**
 * Strip old revisions from before the current week (Monday–Sunday).
 * - Completed old revisions: count is rolled into `purgedCompletedCount`
 * - Incomplete old revisions: discarded
 * - Current week + future revisions: kept
 * Display-only filter — call `purgeOldRevisionsFromDb` to persist.
 */
function stripOldRevisions(sessions: StudySession[], cutoffStr: string): StudySession[] {
  return sessions.map((session) => {
    const kept = session.revisions.filter((r) => r.date >= cutoffStr);
    if (kept.length === session.revisions.length) return session;

    // Count completed revisions being removed
    const purgedCompleted = session.revisions.filter(
      (r) => r.date < cutoffStr && r.completed,
    ).length;

    return {
      ...session,
      revisions: kept,
      purgedCompletedCount: (session.purgedCompletedCount ?? 0) + purgedCompleted,
    };
  });
}

/**
 * Purge old revision data from Supabase — runs once per week.
 * Rolls up completed counts into purgedCompletedCount, then removes
 * old revision entries from the JSONB arrays.
 */
async function purgeOldRevisionsFromDb(
  sessions: StudySession[],
  cutoffStr: string,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const purgeKey = `revision_purge_week.${user.id}`;
  // Check if we already purged this week (scoped per signed-in user)
  const lastPurge = await SecureStorage.getItem(purgeKey);
  if (lastPurge === cutoffStr) return;

  const updates: { id: string; revisions: StudySession['revisions']; purgedCompletedCount: number }[] = [];

  for (const session of sessions) {
    const kept = session.revisions.filter((r) => r.date >= cutoffStr);
    if (kept.length === session.revisions.length) continue;

    const purgedCompleted = session.revisions.filter(
      (r) => r.date < cutoffStr && r.completed,
    ).length;

    updates.push({
      id: session.id,
      revisions: kept,
      purgedCompletedCount: (session.purgedCompletedCount ?? 0) + purgedCompleted,
    });
  }

  if (updates.length === 0) {
    await SecureStorage.setItem(purgeKey, cutoffStr);
    return;
  }

  // Batch update in chunks of 20 to avoid overwhelming the DB
  for (let i = 0; i < updates.length; i += 20) {
    const batch = updates.slice(i, i + 20);
    await Promise.all(
      batch.map((u) =>
        db.updateStudySessionRevisions(u.id, u.revisions, u.purgedCompletedCount),
      ),
    );
  }

  await SecureStorage.setItem(purgeKey, cutoffStr);
}

/**
 * Preload all subject data with a single RPC call (get_boot_data).
 * Fetches chapters, sessions, timers, flashcard counts, and profile in one round trip.
 * Falls back to per-subject cache when forceNetwork=false and data exists.
 */
export async function preloadAllSubjectData(subjects: Subject[], forceNetwork = false): Promise<BootResult> {
  if (subjects.length === 0) {
    const empty: HomeData = { dueMap: [], progressMap: [], dueTodayTotal: 0 };
    return {
      homeData: empty,
      todayRevisions: [],
      allSessions: [],
      weeklyStats: { revisionsCompleted: 0, revisionsTotal: 0, daysActive: 0, studyTimeSeconds: 0, lastWeekStudyTimeSeconds: 0 },
      weeklyGoalHours: 10,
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
    cacheHas(`sessions:${s.id}`) && cacheHas(`chapters:${s.id}`) && cacheHas(`timerSessions:${s.id}`)
  );

  let allChapters: Chapter[];
  let allSessions: StudySession[];
  let allTimerSessions: TimerSession[];
  let weeklyGoalHours = 10; // default; overwritten by RPC on network path
  if (allCached) {
    // Read everything from in-memory cache — zero network calls
    allChapters = [];
    allSessions = [];
    allTimerSessions = [];
    for (const s of subjects) {
      allChapters.push(...(cacheGet<Chapter[]>(`chapters:${s.id}`)!.data));
      allSessions.push(...(cacheGet<StudySession[]>(`sessions:${s.id}`)!.data));
      allTimerSessions.push(...(cacheGet<TimerSession[]>(`timerSessions:${s.id}`)!.data));
    }

    // Clean up old incomplete revisions from cached data.
    const cutoff = getCurrentWeekMonday(today);
    allSessions = stripOldRevisions(allSessions, cutoff);
  } else {
    // Single RPC call — fetch chapters, sessions, timers, flashcard counts, profile
    const bootData = await db.fetchBootData();

    allChapters = bootData.chapters;
    allSessions = bootData.study_sessions;
    allTimerSessions = bootData.timer_sessions;
    weeklyGoalHours = bootData.weekly_goal_hours;

    // Cache flashcard counts per subject so the Study button renders instantly
    for (const s of subjects) {
      cacheSet(`flashcardCount:${s.id}`, bootData.flashcard_counts.get(s.id) ?? 0);
    }

    // Filter to only subjects we know about & populate per-subject cache
    allChapters = allChapters.filter(c => subjectIds.has(c.subject_id));
    allSessions = allSessions.filter(s => subjectIds.has(s.subject_id));
    allTimerSessions = allTimerSessions.filter(t => subjectIds.has(t.subject_id));

    // Populate per-subject cache for future use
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

    for (const s of subjects) {
      cacheSet(`chapters:${s.id}`, chaptersBySubject.get(s.id)!);
      cacheSet(`sessions:${s.id}`, sessionsBySubject.get(s.id)!);
      cacheSet(`timerSessions:${s.id}`, timerBySubject.get(s.id)!);
    }

    // Purge old revisions: strip entries before this week's Monday,
    // roll up completed counts into purgedCompletedCount, then persist to DB.
    const cutoff = getCurrentWeekMonday(today);
    purgeOldRevisionsFromDb(allSessions, cutoff).catch((err) => {
      if (__DEV__) console.warn('[boot] revision purge failed:', err);
      Sentry.captureException(err);
    });
    allSessions = stripOldRevisions(allSessions, cutoff);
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
  SecureStorage.setItem(HOME_DATA_STORAGE_KEY, JSON.stringify(homeData)).catch(() => {});

  // Pre-compute recent timer sessions for the timer tab (raw TimerSession[], enriched reactively)
  const recentTimers = [...allTimerSessions]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 10);
  cacheSet('recentTimerSessions', recentTimers);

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

  // Weekly study time (this week + last week for comparison)
  let weeklyStudyTimeSeconds = 0;
  let lastWeekStudyTimeSeconds = 0;
  const lastWeekStartDate = new Date(weekStart + 'T00:00:00');
  lastWeekStartDate.setDate(lastWeekStartDate.getDate() - 7);
  const lastWeekStart = lastWeekStartDate.toISOString().slice(0, 10);
  const lastWeekEndDate = new Date(weekStart + 'T00:00:00');
  lastWeekEndDate.setDate(lastWeekEndDate.getDate() - 1);
  const lastWeekEnd = lastWeekEndDate.toISOString().slice(0, 10);
  for (const t of allTimerSessions) {
    const sessionDate = t.created_at.slice(0, 10);
    if (sessionDate >= weekStart && sessionDate <= today) {
      weeklyStudyTimeSeconds += t.duration_seconds;
    }
    if (sessionDate >= lastWeekStart && sessionDate <= lastWeekEnd) {
      lastWeekStudyTimeSeconds += t.duration_seconds;
    }
  }

  const streak = computeStreak(allSessions);

  // Cross-subject insights engine
  const insights = computeInsights({
    subjects, allSessions, allChapters, allPastPapers: [], allTimerSessions, today,
  });

  // Read rotation state and pick top insight
  let rotationState: InsightRotationState | null = null;
  try {
    const raw = await SecureStorage.getItem(INSIGHT_ROTATION_KEY);
    if (raw) rotationState = JSON.parse(raw);
  } catch (err) {
    if (__DEV__) console.warn('[boot] insight rotation state parse failed:', err);
  }

  const activeInsight = selectTopInsight(insights, rotationState);

  // Save rotation state for next boot
  if (activeInsight) {
    SecureStorage.setItem(INSIGHT_ROTATION_KEY, JSON.stringify({
      lastShownId: activeInsight.id,
      lastShownAt: new Date().toISOString(),
    })).catch(() => {});
  }

  perf.end('boot:preload');

  return {
    homeData,
    todayRevisions: revisionItems,
    allSessions,
    weeklyStats: { revisionsCompleted: weekCompleted, revisionsTotal: weekTotal, daysActive: activeDays.size, studyTimeSeconds: weeklyStudyTimeSeconds, lastWeekStudyTimeSeconds },
    weeklyGoalHours,
    streak,
    insights,
    activeInsight,
  };
}
