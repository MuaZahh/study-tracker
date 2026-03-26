/**
 * Cross-Subject Insights Engine
 *
 * Pure-function module: data in, ranked insights out.
 * No React, no hooks, no side effects.
 */

import type { Subject, StudySession, Chapter, PastPaper, TimerSession } from '@/src/types/database';

// ── Types ──────────────────────────────────────────────────────────

export type InsightPriority = 'critical' | 'warning' | 'info' | 'positive';

export interface CrossSubjectInsight {
  id: string;
  type: string;
  priority: InsightPriority;
  title: string;
  subtitle: string;
  actionType: 'navigate_subject' | 'navigate_insights' | 'show_revisions' | 'none';
  actionPayload?: { subjectId?: string; tab?: string };
  score: number;
}

export interface InsightInput {
  subjects: Subject[];
  allSessions: StudySession[];
  allChapters: Chapter[];
  allPastPapers: PastPaper[];
  allTimerSessions: TimerSession[];
  today: string; // YYYY-MM-DD
}

export interface InsightRotationState {
  lastShownId: string;
  lastShownAt: string; // ISO timestamp
}

// ── Helpers ────────────────────────────────────────────────────────

function daysAgo(dateStr: string, today: string): number {
  const d = new Date(dateStr + 'T00:00:00');
  const t = new Date(today + 'T00:00:00');
  return Math.floor((t.getTime() - d.getTime()) / 86_400_000);
}

function getWeekStart(todayStr: string): string {
  const d = new Date(todayStr + 'T00:00:00');
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}

function getLastWeekRange(todayStr: string): { start: string; end: string } {
  const weekStart = getWeekStart(todayStr);
  const d = new Date(weekStart + 'T00:00:00');
  d.setDate(d.getDate() - 1); // last day of previous week
  const end = d.toISOString().slice(0, 10);
  d.setDate(d.getDate() - 6); // first day of previous week
  const start = d.toISOString().slice(0, 10);
  return { start, end };
}

/** Group items by a key function */
function groupBy<T>(items: T[], keyFn: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return map;
}

/** Sort past papers chronologically: year asc, then session order (JAN < FM < MJ < ON) */
const SESSION_ORDER: Record<string, number> = { JAN: 0, FM: 1, MJ: 2, ON: 3 };
function sortPapersChronologically(papers: PastPaper[]): PastPaper[] {
  return [...papers].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return (SESSION_ORDER[a.session] ?? 0) - (SESSION_ORDER[b.session] ?? 0);
  });
}

// ── Per-subject pre-computed stats ─────────────────────────────────

interface SubjectStats {
  subject: Subject;
  sessions: StudySession[];
  chapters: Chapter[];
  papers: PastPaper[];
  timerSessions: TimerSession[];
  // Revision stats
  totalDue: number;
  completed: number;
  revisionRate: number;
  overdueCount: number;
  // Last activity
  lastStudyDate: string | null;
  daysSinceLastStudy: number;
  // Score stats (if papers exist)
  avgScore: number | null;
  recentAvgScore: number | null; // last 3 papers
  prevAvgScore: number | null;   // previous 3 papers
  scoreTrendDiff: number | null;
  // Chapter stats
  topicalsIncomplete: number;
}

function computeSubjectStats(
  subject: Subject,
  sessions: StudySession[],
  chapters: Chapter[],
  papers: PastPaper[],
  timerSessions: TimerSession[],
  today: string,
): SubjectStats {
  let totalDue = 0;
  let completed = 0;
  let overdueCount = 0;
  let lastStudyDate: string | null = null;

  for (const s of sessions) {
    if (!lastStudyDate || s.study_date > lastStudyDate) lastStudyDate = s.study_date;
    for (const r of s.revisions) {
      if (r.date <= today) {
        totalDue++;
        if (r.completed) completed++;
        if (!r.completed && r.date < today) overdueCount++;
      }
    }
  }

  const revisionRate = totalDue > 0 ? Math.round((completed / totalDue) * 100) : 100;
  const daysSinceLastStudy = lastStudyDate ? daysAgo(lastStudyDate, today) : Infinity;

  // Score analysis
  let avgScore: number | null = null;
  let recentAvgScore: number | null = null;
  let prevAvgScore: number | null = null;
  let scoreTrendDiff: number | null = null;

  if (papers.length > 0) {
    const sorted = sortPapersChronologically(papers);
    const scores = sorted.map(p => p.score);
    avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

    if (scores.length >= 3) {
      const last3 = scores.slice(-3);
      recentAvgScore = Math.round(last3.reduce((a, b) => a + b, 0) / last3.length);
    }
    if (scores.length >= 6) {
      const prev3 = scores.slice(-6, -3);
      prevAvgScore = Math.round(prev3.reduce((a, b) => a + b, 0) / prev3.length);
      scoreTrendDiff = recentAvgScore! - prevAvgScore;
    }
  }

  const topicalsIncomplete = chapters.filter(ch => !ch.topicals_completed).length;

  return {
    subject, sessions, chapters, papers, timerSessions,
    totalDue, completed, revisionRate, overdueCount,
    lastStudyDate, daysSinceLastStudy,
    avgScore, recentAvgScore, prevAvgScore, scoreTrendDiff,
    topicalsIncomplete,
  };
}

// ── Insight Generators ─────────────────────────────────────────────

function genSubjectAtRisk(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];
  for (const s of stats) {
    const lowScore = s.recentAvgScore !== null && s.recentAvgScore < 50;
    const lowRevisions = s.totalDue >= 10 && s.revisionRate < 30;
    if (!lowScore && !lowRevisions) continue;

    const avg = s.recentAvgScore ?? s.avgScore;
    const subtitle = lowScore
      ? `Avg ${avg}% on recent papers`
      : `Only ${s.revisionRate}% of revisions completed`;

    results.push({
      id: `subject_at_risk:${s.subject.id}`,
      type: 'SUBJECT_AT_RISK',
      priority: 'critical',
      title: `${s.subject.name} needs urgent attention`,
      subtitle,
      actionType: 'navigate_subject',
      actionPayload: { subjectId: s.subject.id },
      score: 120 + (avg !== null ? 50 - avg : 20),
    });
  }
  return results;
}

function genRevisionCrisis(stats: SubjectStats[]): CrossSubjectInsight[] {
  let globalDue = 0;
  let globalCompleted = 0;
  const subjectsWithOverdue = new Set<string>();

  for (const s of stats) {
    globalDue += s.totalDue;
    globalCompleted += s.completed;
    if (s.overdueCount > 0) subjectsWithOverdue.add(s.subject.id);
  }

  if (globalDue < 10) return [];
  const rate = Math.round((globalCompleted / globalDue) * 100);
  if (rate >= 40) return [];

  const overdueTotal = stats.reduce((sum, s) => sum + s.overdueCount, 0);

  return [{
    id: 'revision_crisis',
    type: 'REVISION_CRISIS',
    priority: 'critical',
    title: `Revision completion is at ${rate}%`,
    subtitle: `${overdueTotal} revisions overdue across ${subjectsWithOverdue.size} subject${subjectsWithOverdue.size !== 1 ? 's' : ''}`,
    actionType: 'show_revisions',
    score: 150 - rate,
  }];
}

function genDifficultChapterUnrevised(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];

  for (const s of stats) {
    if (s.papers.length === 0) continue;

    // Count how often each chapter appears as difficult
    const chapterFreq = new Map<string, { name: string; count: number }>();
    for (const paper of s.papers) {
      for (const ch of paper.difficultChapters) {
        const entry = chapterFreq.get(ch.id) ?? { name: ch.name, count: 0 };
        entry.count++;
        chapterFreq.set(ch.id, entry);
      }
    }

    // Check revision coverage for each difficult chapter
    const chapterRevisions = new Map<string, { scheduled: number; completed: number }>();
    for (const sess of s.sessions) {
      const key = sess.chapter_id;
      const entry = chapterRevisions.get(key) ?? { scheduled: 0, completed: 0 };
      for (const r of sess.revisions) {
        entry.scheduled++;
        if (r.completed) entry.completed++;
      }
      chapterRevisions.set(key, entry);
    }

    for (const [chapterId, { name, count }] of chapterFreq) {
      if (count < 2) continue;
      const rev = chapterRevisions.get(chapterId);
      const noSessions = !rev || rev.scheduled === 0;
      const lowCompletion = rev && rev.scheduled > 0 && (rev.completed / rev.scheduled) < 0.5;

      if (!noSessions && !lowCompletion) continue;

      const status = noSessions ? 'never studied' : `only ${Math.round((rev!.completed / rev!.scheduled) * 100)}% revised`;

      results.push({
        id: `difficult_unrevised:${chapterId}`,
        type: 'DIFFICULT_CHAPTER_UNREVISED',
        priority: count >= 3 && noSessions ? 'critical' : 'warning',
        title: `'${name}' keeps coming up as difficult`,
        subtitle: `Flagged in ${count} papers but ${status}`,
        actionType: 'navigate_subject',
        actionPayload: { subjectId: s.subject.id, tab: 'chapters' },
        score: 90 + (count * 10) + (noSessions ? 30 : 0),
      });
    }
  }
  return results;
}

function genNeglectedSubject(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];
  for (const s of stats) {
    if (s.daysSinceLastStudy < 14) continue;
    if (s.overdueCount === 0) continue;

    const days = s.daysSinceLastStudy === Infinity ? 'a while' : `${s.daysSinceLastStudy} days`;
    const priority: InsightPriority = s.daysSinceLastStudy >= 21 ? 'critical' : 'warning';

    results.push({
      id: `neglected:${s.subject.id}`,
      type: 'NEGLECTED_SUBJECT',
      priority,
      title: `${s.subject.name} hasn't been touched in ${days}`,
      subtitle: `${s.overdueCount} revision${s.overdueCount !== 1 ? 's' : ''} overdue`,
      actionType: 'navigate_subject',
      actionPayload: { subjectId: s.subject.id },
      score: Math.min(s.daysSinceLastStudy === Infinity ? 100 : s.daysSinceLastStudy * s.overdueCount, 100) + 50,
    });
  }
  return results;
}

function genStudyImbalance(stats: SubjectStats[], today: string): CrossSubjectInsight[] {
  if (stats.length < 3) return [];

  const cutoff = new Date(today + 'T00:00:00');
  cutoff.setDate(cutoff.getDate() - 14);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  // Sum timer seconds per subject in last 14 days
  const timeBySubject = new Map<string, number>();
  let totalTime = 0;
  for (const s of stats) {
    let subjectTime = 0;
    for (const t of s.timerSessions) {
      if (t.created_at.slice(0, 10) >= cutoffStr) subjectTime += t.duration_seconds;
    }
    timeBySubject.set(s.subject.id, subjectTime);
    totalTime += subjectTime;
  }

  if (totalTime === 0) return [];

  // Find top subject
  let topId = '';
  let topTime = 0;
  for (const [id, time] of timeBySubject) {
    if (time > topTime) { topTime = time; topId = id; }
  }

  const topPercent = (topTime / totalTime) * 100;
  if (topPercent < 60) return [];

  // Find neglected subjects (<10%)
  const neglected: Subject[] = [];
  for (const s of stats) {
    const pct = ((timeBySubject.get(s.subject.id) ?? 0) / totalTime) * 100;
    if (pct < 10 && s.subject.id !== topId) neglected.push(s.subject);
  }
  if (neglected.length < 2) return [];

  const topSubject = stats.find(s => s.subject.id === topId)!.subject;
  const neglectedNames = neglected.slice(0, 2).map(s => s.name).join(' and ');

  return [{
    id: 'study_imbalance',
    type: 'STUDY_IMBALANCE',
    priority: 'warning',
    title: `Most study time is going to ${topSubject.name}`,
    subtitle: `${neglectedNames} need more time`,
    actionType: 'navigate_subject',
    actionPayload: { subjectId: neglected[0].id },
    score: 80 + Math.round(topPercent - 60),
  }];
}

function genCrossSubjectScoreDecline(stats: SubjectStats[]): CrossSubjectInsight[] {
  // Need at least 2 subjects with 6+ papers (to compare last 3 vs previous 3)
  const qualified = stats.filter(s => s.scoreTrendDiff !== null);
  if (qualified.length < 2) return [];

  const avgDiff = Math.round(qualified.reduce((sum, s) => sum + s.scoreTrendDiff!, 0) / qualified.length);
  if (avgDiff >= -5) return []; // Not a significant decline

  // Find worst declining subject
  let worst = qualified[0];
  for (const s of qualified) {
    if (s.scoreTrendDiff! < worst.scoreTrendDiff!) worst = s;
  }

  return [{
    id: 'cross_score_decline',
    type: 'CROSS_SUBJECT_SCORE_DECLINE',
    priority: 'warning',
    title: 'Scores are dropping across subjects',
    subtitle: `Average down ~${Math.abs(avgDiff)}% — ${worst.subject.name} dropped the most`,
    actionType: 'navigate_insights',
    actionPayload: { subjectId: worst.subject.id },
    score: 70 + Math.abs(avgDiff) * 2,
  }];
}

function genMomentum(stats: SubjectStats[], today: string, allSessions: StudySession[], allTimerSessions: TimerSession[]): CrossSubjectInsight[] {
  const weekStart = getWeekStart(today);
  const lastWeek = getLastWeekRange(today);

  // This week stats
  let thisWeekCompleted = 0;
  let thisWeekTotal = 0;
  const thisWeekActiveDays = new Set<string>();

  // Last week stats
  let lastWeekCompleted = 0;
  let lastWeekTotal = 0;
  const lastWeekActiveDays = new Set<string>();

  for (const s of allSessions) {
    for (const r of s.revisions) {
      if (r.date >= weekStart && r.date <= today) {
        thisWeekTotal++;
        if (r.completed) { thisWeekCompleted++; thisWeekActiveDays.add(r.date); }
      } else if (r.date >= lastWeek.start && r.date <= lastWeek.end) {
        lastWeekTotal++;
        if (r.completed) { lastWeekCompleted++; lastWeekActiveDays.add(r.date); }
      }
    }
  }

  // Also count timer sessions as active days
  for (const t of allTimerSessions) {
    const d = t.created_at.slice(0, 10);
    if (d >= weekStart && d <= today) thisWeekActiveDays.add(d);
    else if (d >= lastWeek.start && d <= lastWeek.end) lastWeekActiveDays.add(d);
  }

  const daysThis = thisWeekActiveDays.size;
  const daysLast = lastWeekActiveDays.size;
  const thisRate = thisWeekTotal > 0 ? (thisWeekCompleted / thisWeekTotal) * 100 : 0;
  const lastRate = lastWeekTotal > 0 ? (lastWeekCompleted / lastWeekTotal) * 100 : 0;

  const results: CrossSubjectInsight[] = [];

  // MOMENTUM_BUILDING: more active days + better revision rate
  if (daysThis > daysLast && thisRate > lastRate + 10) {
    results.push({
      id: 'momentum_building',
      type: 'MOMENTUM_BUILDING',
      priority: 'positive',
      title: "You're building momentum!",
      subtitle: `${daysThis} active day${daysThis !== 1 ? 's' : ''} this week vs ${daysLast} last week`,
      actionType: 'none',
      score: 20 + Math.round((thisRate - lastRate) * 0.5),
    });
  }

  // MOMENTUM_LOSING: fewer active days + worse completion
  if (daysLast > 0 && daysThis < daysLast - 1) {
    const dropPercent = lastWeekCompleted > 0 ? ((lastWeekCompleted - thisWeekCompleted) / lastWeekCompleted) * 100 : 0;
    if (dropPercent >= 30) {
      results.push({
        id: 'momentum_losing',
        type: 'MOMENTUM_LOSING',
        priority: 'warning',
        title: 'Study activity is dropping off',
        subtitle: `Only ${daysThis} active day${daysThis !== 1 ? 's' : ''} this week vs ${daysLast} last week`,
        actionType: 'show_revisions',
        score: 75 + Math.round(dropPercent * 0.5),
      });
    }
  }

  return results;
}

function genTopicalsOpportunity(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];
  for (const s of stats) {
    if (s.papers.length < 2) continue;
    if (s.topicalsIncomplete < 3) continue;

    results.push({
      id: `topicals:${s.subject.id}`,
      type: 'TOPICALS_OPPORTUNITY',
      priority: 'info',
      title: `Complete topicals for ${s.subject.name}`,
      subtitle: `${s.topicalsIncomplete} chapters without topical practice`,
      actionType: 'navigate_subject',
      actionPayload: { subjectId: s.subject.id, tab: 'chapters' },
      score: 40 + s.topicalsIncomplete * 3,
    });
  }
  return results;
}

function genNoPapersLogged(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];
  for (const s of stats) {
    if (s.papers.length > 0) continue;
    if (s.sessions.length < 5) continue;

    results.push({
      id: `no_papers:${s.subject.id}`,
      type: 'NO_PAPERS_LOGGED',
      priority: 'info',
      title: `Test yourself in ${s.subject.name}`,
      subtitle: `You've studied ${s.sessions.length} chapters but haven't tried a past paper`,
      actionType: 'navigate_subject',
      actionPayload: { subjectId: s.subject.id, tab: 'papers' },
      score: 35 + (s.sessions.length > 10 ? 15 : 0),
    });
  }
  return results;
}

function genExamReady(stats: SubjectStats[]): CrossSubjectInsight[] {
  const results: CrossSubjectInsight[] = [];
  for (const s of stats) {
    if (s.recentAvgScore === null || s.recentAvgScore < 80) continue;
    if (s.revisionRate < 75) continue;
    if (s.chapters.length === 0) continue;
    const topicalsDone = s.chapters.filter(ch => ch.topicals_completed).length;
    if (topicalsDone / s.chapters.length < 0.5) continue;

    results.push({
      id: `exam_ready:${s.subject.id}`,
      type: 'EXAM_READY_SUBJECT',
      priority: 'positive',
      title: `${s.subject.name} is looking exam-ready!`,
      subtitle: `Avg ${s.recentAvgScore}% on recent papers — ${s.revisionRate}% revision rate`,
      actionType: 'navigate_insights',
      actionPayload: { subjectId: s.subject.id },
      score: 15 + s.recentAvgScore,
    });
  }
  return results;
}

function genStreakMilestone(streak: number): CrossSubjectInsight[] {
  if (streak < 3) return [];
  // Only trigger at milestone values
  const milestones = [3, 7, 14, 30, 60, 100, 150, 200, 250, 300, 365];
  const isMilestone = milestones.includes(streak);
  if (!isMilestone) return [];

  return [{
    id: `streak:${streak}`,
    type: 'STREAK_MILESTONE',
    priority: 'positive',
    title: `${streak}-day revision streak!`,
    subtitle: 'Consistency is the key to long-term memory',
    actionType: 'none',
    score: 10 + streak,
  }];
}

// ── Main computation ───────────────────────────────────────────────

export function computeInsights(input: InsightInput): CrossSubjectInsight[] {
  const { subjects, allSessions, allChapters, allPastPapers, allTimerSessions, today } = input;

  if (subjects.length === 0) return [];

  // Group data by subject
  const sessionsBySubject = groupBy(allSessions, s => s.subject_id);
  const chaptersBySubject = groupBy(allChapters, c => c.subject_id);
  const papersBySubject = groupBy(allPastPapers, p => p.subject_id);
  const timerBySubject = groupBy(allTimerSessions, t => t.subject_id);

  // Compute per-subject stats
  const stats: SubjectStats[] = subjects.map(subject =>
    computeSubjectStats(
      subject,
      sessionsBySubject.get(subject.id) ?? [],
      chaptersBySubject.get(subject.id) ?? [],
      papersBySubject.get(subject.id) ?? [],
      timerBySubject.get(subject.id) ?? [],
      today,
    )
  );

  // Compute streak for milestone check
  const completedDates = new Set<string>();
  for (const s of allSessions) {
    for (const r of s.revisions) {
      if (r.completed) completedDates.add(r.date);
    }
  }
  let streak = 0;
  const d = new Date(today + 'T00:00:00');
  d.setDate(d.getDate() - 1); // start from yesterday
  while (completedDates.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }

  // Run all generators
  const insights: CrossSubjectInsight[] = [
    ...genSubjectAtRisk(stats),
    ...genRevisionCrisis(stats),
    ...genDifficultChapterUnrevised(stats),
    ...genNeglectedSubject(stats),
    ...genStudyImbalance(stats, today),
    ...genCrossSubjectScoreDecline(stats),
    ...genMomentum(stats, today, allSessions, allTimerSessions),
    ...genTopicalsOpportunity(stats),
    ...genNoPapersLogged(stats),
    ...genExamReady(stats),
    ...genStreakMilestone(streak),
  ];

  // Sort by score descending
  insights.sort((a, b) => b.score - a.score);

  return insights;
}

// ── Selection with rotation ────────────────────────────────────────

export function selectTopInsight(
  insights: CrossSubjectInsight[],
  rotationState: InsightRotationState | null,
): CrossSubjectInsight | null {
  if (insights.length === 0) return null;
  if (!rotationState) return insights[0];

  const now = Date.now();
  const lastShownAt = rotationState.lastShownAt ? new Date(rotationState.lastShownAt).getTime() : 0;
  const hoursSinceShown = (now - lastShownAt) / 3_600_000;

  // Apply penalties to create a scored copy
  const scored = insights.map(insight => {
    let adjusted = insight.score;

    // Same insight shown < 6 hours ago — heavy penalty
    if (insight.id === rotationState.lastShownId && hoursSinceShown < 6) {
      adjusted -= 200;
    }

    // Positive insights: max once per 24 hours
    if (insight.priority === 'positive' && insight.id === rotationState.lastShownId && hoursSinceShown < 24) {
      adjusted -= 200;
    }

    return { ...insight, score: adjusted };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}
