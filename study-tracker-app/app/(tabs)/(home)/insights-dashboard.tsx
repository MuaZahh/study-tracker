import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { CaretLeft, CaretRight, Clock, CheckCircle, Fire, WarningCircle } from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBoot } from '@/src/lib/BootContext';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { StudyHeatmap } from '@/src/components/insights/StudyHeatmap';
import { Typography, FontFamily, ThemeColors, Spacing, BorderRadius, Shadows } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { cacheGet } from '@/src/lib/dataCache';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { resolveIcon } from '@/src/constants/icons';
import type { StudySession, TimerSession, PastPaper, Subject } from '@/src/types/database';

// ── Readiness ring constants ────────────────────────────────────────────────
const RING_SIZE = ms(140, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.4);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

// ── Readiness thresholds ────────────────────────────────────────────────────
function getReadinessLabel(score: number): { label: string; color: (c: ThemeColors) => string } {
  if (score >= 70) return { label: 'On Track', color: (c) => c.green };
  if (score >= 40) return { label: 'Needs Work', color: (c) => c.orange };
  return { label: 'Behind', color: (c) => c.red };
}

// ── Compute readiness score (0-100) for a single subject ────────────────────
function computeReadiness(
  subjectId: string,
  progress: { completed: number; total: number } | undefined,
  sessions: StudySession[],
  papers: PastPaper[],
): number {
  let score = 0;

  // Chapter completion: max 40 points
  if (progress && progress.total > 0) {
    score += (progress.completed / progress.total) * 40;
  }

  // Revision rate: max 30 points
  const subjectSessions = sessions.filter((s) => s.subject_id === subjectId);
  let totalRevisions = 0;
  let completedRevisions = 0;
  for (const s of subjectSessions) {
    for (const r of s.revisions) {
      totalRevisions++;
      if (r.completed) completedRevisions++;
    }
    completedRevisions += s.purgedCompletedCount ?? 0;
    totalRevisions += s.purgedCompletedCount ?? 0;
  }
  if (totalRevisions > 0) {
    score += (completedRevisions / totalRevisions) * 30;
  }

  // Past paper average: max 30 points (0 if no papers)
  const subjectPapers = papers.filter((p) => p.subject_id === subjectId);
  if (subjectPapers.length > 0) {
    const avgScore = subjectPapers.reduce((sum, p) => sum + p.score, 0) / subjectPapers.length;
    score += (avgScore / 100) * 30;
  }

  return Math.round(Math.min(100, Math.max(0, score)));
}

// ── Determine why a subject is weak ─────────────────────────────────────────
function getWeaknessReason(
  subjectId: string,
  progress: { completed: number; total: number } | undefined,
  sessions: StudySession[],
  papers: PastPaper[],
): string {
  // Check chapter completion
  if (progress && progress.total > 0) {
    const pct = Math.round((progress.completed / progress.total) * 100);
    if (pct < 30) return `Only ${pct}% of chapters completed`;
  }

  // Check revision rate
  const subjectSessions = sessions.filter((s) => s.subject_id === subjectId);
  let totalRevisions = 0;
  let completedRevisions = 0;
  for (const s of subjectSessions) {
    for (const r of s.revisions) {
      totalRevisions++;
      if (r.completed) completedRevisions++;
    }
    completedRevisions += s.purgedCompletedCount ?? 0;
    totalRevisions += s.purgedCompletedCount ?? 0;
  }
  if (totalRevisions > 5) {
    const rate = Math.round((completedRevisions / totalRevisions) * 100);
    if (rate < 50) return `Low revision rate (${rate}%)`;
  }

  // Check past paper scores
  const subjectPapers = papers.filter((p) => p.subject_id === subjectId);
  if (subjectPapers.length > 0) {
    const avgScore = Math.round(subjectPapers.reduce((sum, p) => sum + p.score, 0) / subjectPapers.length);
    if (avgScore < 50) return `Average past paper score is ${avgScore}%`;
  }

  // No past papers at all
  if (subjectPapers.length === 0 && subjectSessions.length > 0) {
    return 'No past papers attempted yet';
  }

  // Fallback
  return 'Needs more study activity';
}

// ── Format seconds to "Xh Ym" ──────────────────────────────────────────────
function formatStudyTime(seconds: number): string {
  if (seconds === 0) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

export default function InsightsDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { bootData } = useBoot();
  const { subjects } = useSubjects();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  // Gather all sessions data from cache
  const { allStudySessions, allTimerSessions, allPastPapers } = useMemo(() => {
    const studySessions: StudySession[] = [];
    const timerSessions: TimerSession[] = [];
    const pastPapers: PastPaper[] = [];

    for (const s of subjects) {
      const cachedSessions = cacheGet<StudySession[]>(`sessions:${s.id}`);
      if (cachedSessions) studySessions.push(...cachedSessions.data);

      const cachedTimers = cacheGet<TimerSession[]>(`timerSessions:${s.id}`);
      if (cachedTimers) timerSessions.push(...cachedTimers.data);

      const cachedPapers = cacheGet<PastPaper[]>(`pastPapers:${s.id}`);
      if (cachedPapers) pastPapers.push(...cachedPapers.data);
    }

    return {
      allStudySessions: studySessions,
      allTimerSessions: timerSessions,
      allPastPapers: pastPapers,
    };
  }, [subjects]);

  // Compute per-subject readiness scores
  const { overallReadiness, weakestSubject } = useMemo(() => {
    if (subjects.length === 0) {
      return { overallReadiness: 0, weakestSubject: null };
    }

    const progressMap = new Map(bootData?.homeData?.progressMap ?? []);

    const entries = subjects.map((subject) => {
      const progress = progressMap.get(subject.id);
      const score = computeReadiness(subject.id, progress, allStudySessions, allPastPapers);
      const reason = getWeaknessReason(subject.id, progress, allStudySessions, allPastPapers);
      return { subject, score, reason };
    });

    // Overall: average of all subject scores
    const totalScore = entries.reduce((sum, e) => sum + e.score, 0);
    const avg = Math.round(totalScore / entries.length);

    // Weakest: lowest score
    const sorted = [...entries].sort((a, b) => a.score - b.score);
    const weakest = sorted[0];

    return {
      overallReadiness: avg,
      weakestSubject: weakest,
    };
  }, [subjects, bootData, allStudySessions, allPastPapers]);

  // Weekly stats from boot data
  const weeklyStats = bootData?.weeklyStats ?? {
    revisionsCompleted: 0,
    revisionsTotal: 0,
    daysActive: 0,
    studyTimeSeconds: 0,
  };
  const streak = bootData?.streak ?? 0;

  // Ring values
  const readinessInfo = getReadinessLabel(overallReadiness);
  const ringColor = readinessInfo.color(colors);
  const ringProgress = overallReadiness / 100;
  const ringDashOffset = CIRCUMFERENCE * (1 - ringProgress);

  return (
    <ScreenBackground>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.backButton}
          >
            <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Study Insights</Text>
          <View style={styles.backButton} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          onScroll={handleScroll}
          scrollEventThrottle={16}
        >
          {/* Section 1: Overall Readiness Ring */}
          <View style={styles.readinessCard}>
            <View style={styles.ringWrapper}>
              <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
                <SvgCircle
                  cx={RING_CX}
                  cy={RING_CY}
                  r={RING_R}
                  fill="none"
                  stroke={colors.track}
                  strokeWidth={6}
                />
                {overallReadiness > 0 && (
                  <SvgCircle
                    cx={RING_CX}
                    cy={RING_CY}
                    r={RING_R}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    strokeDashoffset={ringDashOffset}
                    rotation={-90}
                    origin={`${RING_CX}, ${RING_CY}`}
                  />
                )}
              </Svg>
              <View style={styles.ringCenter}>
                <Text style={[styles.ringPercentage, { color: ringColor }]}>
                  {overallReadiness}%
                </Text>
                <Text style={[styles.ringLabel, { color: ringColor }]}>
                  {readinessInfo.label}
                </Text>
              </View>
            </View>
            <Text style={styles.readinessTitle}>Overall Exam Readiness</Text>
          </View>

          <View style={styles.sectionSpacer} />

          {/* Section 2: Weakest Subject */}
          {weakestSubject && (
            <>
              <TouchableOpacity
                style={styles.weakestCard}
                activeOpacity={0.7}
                onPress={() => router.push(`/(tabs)/(home)/subject/${weakestSubject.subject.id}`)}
              >
                <View style={styles.weakestContent}>
                  <View style={styles.weakestIconRow}>
                    <View style={[
                      styles.weakestIconCircle,
                      { backgroundColor: resolveSubjectAccent(weakestSubject.subject).accent + '1A' },
                    ]}>
                      {React.createElement(resolveIcon(weakestSubject.subject.icon_name), {
                        size: ms(20),
                        color: resolveSubjectAccent(weakestSubject.subject).accent,
                        weight: 'fill' as const,
                      })}
                    </View>
                    <View style={styles.weakestTextCol}>
                      <Text style={styles.weakestName} numberOfLines={1}>
                        {weakestSubject.subject.name}
                      </Text>
                      <Text style={styles.weakestReason} numberOfLines={2}>
                        {weakestSubject.reason}
                      </Text>
                    </View>
                    <View style={styles.weakestScoreCol}>
                      <Text style={[styles.weakestScore, { color: colors.red }]}>
                        {weakestSubject.score}%
                      </Text>
                    </View>
                  </View>
                  <View style={styles.weakestFooter}>
                    <WarningCircle size={ms(14)} color={colors.red} />
                    <Text style={styles.weakestFooterText}>Needs the most attention</Text>
                    <CaretRight size={ms(16)} color={colors.grayDark} weight="bold" />
                  </View>
                </View>
              </TouchableOpacity>
              <View style={styles.sectionSpacer} />
            </>
          )}

          {/* Section 3: This Week Stats */}
          <View style={styles.weekCard}>
            <Text style={styles.weekTitle}>This Week</Text>
            <View style={styles.weekStatsRow}>
              {/* Hours studied */}
              <View style={styles.weekStatItem}>
                <Clock size={ms(18)} color={colors.secondaryText} />
                <Text style={styles.weekStatValue}>
                  {formatStudyTime(weeklyStats.studyTimeSeconds)}
                </Text>
                <Text style={styles.weekStatLabel}>studied</Text>
              </View>

              <View style={styles.weekDivider} />

              {/* Revisions */}
              <View style={styles.weekStatItem}>
                <CheckCircle size={ms(18)} color={colors.green} />
                <Text style={styles.weekStatValue}>
                  {weeklyStats.revisionsCompleted}/{weeklyStats.revisionsTotal}
                </Text>
                <Text style={styles.weekStatLabel}>revisions</Text>
              </View>

              <View style={styles.weekDivider} />

              {/* Streak */}
              <View style={styles.weekStatItem}>
                <Fire size={ms(18)} color={colors.orange} weight="fill" />
                <Text style={styles.weekStatValue}>
                  {streak}
                </Text>
                <Text style={styles.weekStatLabel}>{streak === 1 ? 'day' : 'days'}</Text>
              </View>
            </View>
          </View>

          <View style={styles.sectionSpacer} />

          {/* Section 4: Study Heatmap */}
          <StudyHeatmap
            subjects={subjects}
            allTimerSessions={allTimerSessions}
            allStudySessions={allStudySessions}
          />

          <View style={styles.tabSpacer} />
        </ScrollView>
      </View>
    </ScreenBackground>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: sh(12),
    },
    backButton: {
      width: ms(44),
      height: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: Spacing.mld,
      paddingTop: sh(8),
    },
    tabSpacer: {
      height: sh(120),
    },
    sectionSpacer: {
      height: sh(20),
    },

    // ── Section 1: Overall Readiness ────────────────────────────────────────
    readinessCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: sh(28),
      paddingHorizontal: sw(16),
      alignItems: 'center',
      ...Shadows.card,
    },
    ringWrapper: {
      width: RING_SIZE,
      height: RING_SIZE,
      marginBottom: sh(16),
    },
    ringCenter: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringPercentage: {
      ...Typography.h1,
    },
    ringLabel: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      marginTop: 2,
    },
    readinessTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },

    // ── Section 2: Weakest Subject ──────────────────────────────────────────
    weakestCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      borderLeftWidth: 4,
      borderLeftColor: colors.red,
      ...Shadows.card,
    },
    weakestContent: {
      padding: sw(16),
    },
    weakestIconRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    weakestIconCircle: {
      width: ms(40),
      height: ms(40),
      borderRadius: ms(20),
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: sw(12),
    },
    weakestTextCol: {
      flex: 1,
      marginRight: sw(8),
    },
    weakestName: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      marginBottom: sh(2),
    },
    weakestReason: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    weakestScoreCol: {
      alignItems: 'flex-end',
    },
    weakestScore: {
      ...Typography.h2,
    },
    weakestFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: sh(12),
      paddingTop: sh(12),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      gap: sw(6),
    },
    weakestFooterText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      flex: 1,
    },

    // ── Section 3: This Week ────────────────────────────────────────────────
    weekCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(16),
      ...Shadows.card,
    },
    weekTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: sh(16),
    },
    weekStatsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    weekStatItem: {
      flex: 1,
      alignItems: 'center',
      gap: sh(6),
    },
    weekStatValue: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    weekStatLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    weekDivider: {
      width: StyleSheet.hairlineWidth,
      height: sh(40),
      backgroundColor: colors.border,
    },
  });
