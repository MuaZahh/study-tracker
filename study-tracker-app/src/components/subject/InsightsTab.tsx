import React, { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { AlertTriangle, TrendingDown, Target, BookOpen, Trophy, Flame, CheckCircle } from 'lucide-react-native';
import { Spacing } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { useTheme } from '@/src/components/common/ThemeContext';
import { PastPaper, StudySession, Chapter, TimerSession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';

// Extracted UI Components
import { SmartRecommendations, Recommendation } from './insights/SmartRecommendations';
import { ScoreOverview } from './insights/ScoreOverview';
import { EmptyInsightsState } from './insights/EmptyInsightsState';

// ── Types ────────────────────────────────────────────────────────────────────

interface InsightsTabProps {
  pastPapers: PastPaper[];
  studySessions: StudySession[];
  chapters: Chapter[];
  timerSessions?: TimerSession[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function toDateStr(d: Date): string {
  return formatLocalDate(d);
}

const SESSION_ORDER: Record<string, number> = { JN: 0, MJ: 1, ON: 2 };

function sortPapersChronologically(papers: PastPaper[]): PastPaper[] {
  return [...papers].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return (SESSION_ORDER[a.session] ?? 0) - (SESSION_ORDER[b.session] ?? 0);
  });
}

// ── Weak chapter insight type (used internally for recommendations) ────────

interface ChapterInsight {
  name: string;
  frequency: number;
  revisionsScheduled: number;
  revisionsCompleted: number;
  severity: number;
}

// ── Component ────────────────────────────────────────────────────────────────

export function InsightsTab({
  pastPapers,
  studySessions,
  chapters,
}: InsightsTabProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(), []);
  const today = useMemo(() => toDateStr(new Date()), []);

  // ── Score Stats ──────────────────────────────────────────────────────────

  const scoreStats = useMemo(() => {
    if (pastPapers.length === 0) return null;
    const scores = pastPapers.map((p) => p.score);
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const best = Math.max(...scores);
    const worst = Math.min(...scores);
    return { avg, best, worst, count: pastPapers.length };
  }, [pastPapers]);

  // ── Score Trend ──────────────────────────────────────────────────────────

  const scoreTrend = useMemo(() => {
    if (pastPapers.length < 4) return null;
    const sorted = sortPapersChronologically(pastPapers);
    const mid = Math.floor(sorted.length / 2);
    const firstHalf = sorted.slice(0, mid);
    const secondHalf = sorted.slice(mid);
    const firstAvg = firstHalf.reduce((s, p) => s + p.score, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((s, p) => s + p.score, 0) / secondHalf.length;
    const diff = Math.round(secondAvg - firstAvg);
    const direction: 'up' | 'down' | 'flat' = diff > 2 ? 'up' : diff < -2 ? 'down' : 'flat';
    return { diff, direction };
  }, [pastPapers]);

  // ── Single-pass revision analysis (weak chapters + stats + streak) ─────

  const { weakChapters, revisionStats, revisionStreak } = useMemo(() => {
    // 1. Build chapter frequency from past papers
    const freq = new Map<string, number>();
    for (const paper of pastPapers) {
      for (const ch of paper.difficultChapters) {
        freq.set(ch.name, (freq.get(ch.name) ?? 0) + 1);
      }
    }

    // 2. Single pass over all revisions — collect per-chapter stats, global stats, and per-date stats
    const chapterSessions = new Map<string, { scheduled: number; completed: number }>();
    const dueByDate = new Map<string, { total: number; completed: number }>();
    let totalDue = 0;
    let totalCompleted = 0;

    for (const session of studySessions) {
      for (const r of session.revisions) {
        if (r.date <= today) {
          // Per-chapter stats
          const existing = chapterSessions.get(session.chapter_name) ?? { scheduled: 0, completed: 0 };
          existing.scheduled++;
          if (r.completed) existing.completed++;
          chapterSessions.set(session.chapter_name, existing);

          // Global stats
          totalDue++;
          if (r.completed) totalCompleted++;

          // Per-date stats (for streak)
          const dateEntry = dueByDate.get(r.date) ?? { total: 0, completed: 0 };
          dateEntry.total++;
          if (r.completed) dateEntry.completed++;
          dueByDate.set(r.date, dateEntry);
        }
      }
    }

    // 3. Weak chapters
    const weakChaptersResult: ChapterInsight[] = Array.from(freq.entries())
      .map(([name, count]) => {
        const revData = chapterSessions.get(name) ?? { scheduled: 0, completed: 0 };
        const revisionRate = revData.scheduled > 0 ? revData.completed / revData.scheduled : 0;
        const severity = count * (1 + (1 - revisionRate));
        return {
          name,
          frequency: count,
          revisionsScheduled: revData.scheduled,
          revisionsCompleted: revData.completed,
          severity,
        };
      })
      .sort((a, b) => b.severity - a.severity);

    // 4. Global revision stats
    const rate = totalDue > 0 ? Math.round((totalCompleted / totalDue) * 100) : 0;
    const revisionStatsResult = { totalDue, completed: totalCompleted, rate };

    // 5. Streak calculation
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 60; i++) {
      const dateStr = toDateStr(d);
      const data = dueByDate.get(dateStr);
      if (data && data.total > 0) {
        if (data.completed === data.total) {
          streak++;
        } else {
          break;
        }
      }
      d.setDate(d.getDate() - 1);
    }

    return {
      weakChapters: weakChaptersResult,
      revisionStats: revisionStatsResult,
      revisionStreak: streak,
    };
  }, [pastPapers, studySessions, today]);

  // ── Smart Recommendations Engine ─────────────────────────────────────────

  const recommendations = useMemo((): Recommendation[] => {
    const recs: Recommendation[] = [];

    // 1. Weak chapters that haven't been revised
    for (const ch of weakChapters.slice(0, 3)) {
      if (ch.frequency >= 2 && ch.revisionsScheduled === 0) {
        recs.push({
          id: `study-${ch.name}`,
          icon: <AlertTriangle size={18} color={colors.destructiveRed} strokeWidth={2} />,
          title: `Start studying ${ch.name}`,
          reason: `Flagged difficult in ${ch.frequency} papers but you've never scheduled a study session for it`,
          priority: 'critical',
        });
      } else if (ch.frequency >= 3 && ch.revisionsCompleted < ch.revisionsScheduled * 0.5) {
        recs.push({
          id: `revise-${ch.name}`,
          icon: <AlertTriangle size={18} color={colors.destructiveRed} strokeWidth={2} />,
          title: `Revise ${ch.name}`,
          reason: `Flagged difficult in ${ch.frequency} papers and only ${ch.revisionsCompleted} of ${ch.revisionsScheduled} revisions completed`,
          priority: 'critical',
        });
      }
    }

    // 2. Low revision rate
    if (revisionStats.totalDue > 5 && revisionStats.rate < 50) {
      recs.push({
        id: 'low-revision-rate',
        icon: <AlertTriangle size={18} color={colors.destructiveRed} strokeWidth={2} />,
        title: 'Catch up on revisions',
        reason: `Only ${revisionStats.rate}% of due revisions completed. Spaced repetition only works if you follow through`,
        priority: 'critical',
      });
    }

    // 3. Score declining
    if (scoreTrend?.direction === 'down') {
      recs.push({
        id: 'score-declining',
        icon: <TrendingDown size={18} color={colors.destructiveRed} strokeWidth={2} />,
        title: 'Review the basics',
        reason: `Your scores have dropped ~${Math.abs(scoreTrend.diff)}% across recent papers. Consider revisiting weak chapters`,
        priority: 'warning',
      });
    }

    // 4. Topicals not completed for weak chapters
    for (const ch of weakChapters.slice(0, 2)) {
      const chapter = chapters.find((c) => c.name === ch.name);
      if (chapter && !chapter.topicals_completed && ch.frequency >= 2) {
        recs.push({
          id: `topicals-${ch.name}`,
          icon: <Target size={18} color={colors.focusBlue} strokeWidth={2} />,
          title: `Complete topicals for ${ch.name}`,
          reason: `Topical practice directly targets your weak areas. This chapter came up in ${ch.frequency} papers`,
          priority: 'warning',
        });
      }
    }

    // 5. Chapters studied but never tested
    if (studySessions.length > 0 && pastPapers.length === 0) {
      recs.push({
        id: 'try-past-paper',
        icon: <BookOpen size={18} color={colors.focusBlue} strokeWidth={2} />,
        title: 'Try a past paper',
        reason: `You've been studying but haven't tested yourself with any past papers yet`,
        priority: 'info',
      });
    }

    // 6. High performance praise
    if (pastPapers.length >= 3) {
      const sorted = sortPapersChronologically(pastPapers);
      const last3 = sorted.slice(-3);
      const last3Avg = Math.round(last3.reduce((s, p) => s + p.score, 0) / 3);
      if (last3Avg >= 85) {
        recs.push({
          id: 'exam-ready',
          icon: <Trophy size={18} color={colors.successGreen} strokeWidth={2} />,
          title: `You're doing great!`,
          reason: `Your last 3 papers averaged ${last3Avg}%. Keep maintaining your revision schedule`,
          priority: 'positive',
        });
      }
    }

    // 7. Great revision discipline
    if (revisionStreak >= 3) {
      recs.push({
        id: 'great-streak',
        icon: <Flame size={18} color={colors.successGreen} strokeWidth={2} />,
        title: `${revisionStreak}-day revision streak!`,
        reason: `You've completed all due revisions ${revisionStreak} days in a row. Consistency is key`,
        priority: 'positive',
      });
    }

    // 8. Revision rate is good
    if (revisionStats.totalDue > 5 && revisionStats.rate >= 80 && revisionStats.rate < 100) {
      recs.push({
        id: 'good-revision-rate',
        icon: <CheckCircle size={18} color={colors.successGreen} strokeWidth={2} />,
        title: 'Strong revision discipline',
        reason: `${revisionStats.rate}% revision completion rate. You're building solid long-term memory`,
        priority: 'positive',
      });
    }

    const priorityOrder: Record<string, number> = { critical: 0, warning: 1, info: 2, positive: 3 };
    recs.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return recs;
  }, [
    weakChapters,
    revisionStats,
    scoreTrend,
    chapters,
    studySessions,
    pastPapers,
    revisionStreak,
    colors,
  ]);

  // ── Render: Empty State ──────────────────────────────────────────────────

  if (pastPapers.length === 0 && studySessions.length === 0) {
    return <EmptyInsightsState />;
  }

  // ── Render: Main ─────────────────────────────────────────────────────────

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <ScoreOverview
        scoreStats={scoreStats}
        scoreTrend={scoreTrend}
      />

      <SmartRecommendations recommendations={recommendations} />
    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const createStyles = () =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      padding: Spacing.md,
      paddingBottom: sh(140),
      gap: Spacing.xxl,
    },
  });
