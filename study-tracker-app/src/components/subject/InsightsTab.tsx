import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, NativeSyntheticEvent, NativeScrollEvent, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { TrendUp, TrendDown, Minus, Fire, Clock, CheckCircle, Sparkle, Warning } from 'phosphor-react-native';
import { Typography, FontFamily, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { PastPaper, StudySession, Chapter, Flashcard } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';
import { EmptyInsightsState } from './insights/EmptyInsightsState';

// ── Types ────────────────────────────────────────────────────────────────────

interface InsightsTabProps {
  pastPapers: PastPaper[];
  studySessions: StudySession[];
  chapters: Chapter[];
  confidenceMap?: Map<string, number>;
  flashcards?: Flashcard[];
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

interface ReadinessData {
  score: number;
  label: 'On Track' | 'Needs Work' | 'Behind';
  labelColor: string;
}

interface FocusArea {
  name: string;
  reason: string;
  severity: 'critical' | 'warning';
}

interface MomentumData {
  scoreTrend: { direction: 'up' | 'down' | 'flat'; diff: number } | null;
  revisionStreak: number;
  dueThisWeek: number;
}

// ── Ring constants ───────────────────────────────────────────────────────────

const RING_SIZE = ms(140, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.4);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;
const RING_STROKE_WIDTH = 6;

// ── Helpers ──────────────────────────────────────────────────────────────────

function toDateStr(d: Date): string {
  return formatLocalDate(d);
}

const SESSION_ORDER: Record<string, number> = { JN: 0, MJ: 1, ON: 2 };

function sortPapersChronologically(papers: readonly PastPaper[]): PastPaper[] {
  return [...papers].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return (SESSION_ORDER[a.session] ?? 0) - (SESSION_ORDER[b.session] ?? 0);
  });
}

// ── Component ────────────────────────────────────────────────────────────────

export function InsightsTab({
  pastPapers,
  studySessions,
  chapters,
  confidenceMap,
  flashcards,
  onScroll,
}: InsightsTabProps) {
  const { colors } = useTheme();
  const { hasInsights, purchaseInsights } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const today = useMemo(() => toDateStr(new Date()), []);

  // ── Card 1: Readiness Score ────────────────────────────────────────────────

  const readiness = useMemo((): ReadinessData => {
    // Chapter completion: max 40 points
    const totalChapters = chapters.length;
    const completedChapters = chapters.filter((c) => c.topicals_completed).length;
    const chapterScore = totalChapters > 0
      ? (completedChapters / totalChapters) * 40
      : 0;

    // Revision rate: max 30 points
    let totalDueRevisions = 0;
    let completedRevisions = 0;
    for (const session of studySessions) {
      for (const r of session.revisions) {
        if (r.date <= today) {
          totalDueRevisions++;
          if (r.completed) completedRevisions++;
        }
      }
    }
    const revisionScore = totalDueRevisions > 0
      ? (completedRevisions / totalDueRevisions) * 30
      : 0;

    // Average paper score: max 30 points (15 if no papers)
    let paperScore = 15; // default when no papers
    if (pastPapers.length > 0) {
      const avgPaperScore = pastPapers.reduce((sum, p) => sum + p.score, 0) / pastPapers.length;
      paperScore = (avgPaperScore / 100) * 30;
    }

    const rawScore = Math.round(chapterScore + revisionScore + paperScore);
    const score = Math.min(100, Math.max(0, rawScore));

    const label: ReadinessData['label'] = score > 70
      ? 'On Track'
      : score >= 40
        ? 'Needs Work'
        : 'Behind';

    const labelColor = score > 70
      ? colors.green
      : score >= 40
        ? colors.orange
        : colors.red;

    return { score, label, labelColor };
  }, [chapters, studySessions, pastPapers, today, colors]);

  // ── Card 2: Focus Areas ────────────────────────────────────────────────────

  const focusAreas = useMemo((): FocusArea[] => {
    // Build chapter frequency from past papers
    const freq = new Map<string, number>();
    for (const paper of pastPapers) {
      for (const ch of paper.difficultChapters) {
        freq.set(ch.name, (freq.get(ch.name) ?? 0) + 1);
      }
    }

    // Build per-chapter revision stats
    const chapterRevisions = new Map<string, { scheduled: number; completed: number }>();
    for (const session of studySessions) {
      for (const r of session.revisions) {
        if (r.date <= today) {
          const existing = chapterRevisions.get(session.chapter_name) ?? { scheduled: 0, completed: 0 };
          const updated = {
            scheduled: existing.scheduled + 1,
            completed: existing.completed + (r.completed ? 1 : 0),
          };
          chapterRevisions.set(session.chapter_name, updated);
        }
      }
    }

    const areas: FocusArea[] = [];

    // Priority 1: Chapters flagged difficult with 0 revisions
    for (const [name, count] of freq) {
      const revData = chapterRevisions.get(name);
      if (count >= 1 && (!revData || revData.scheduled === 0)) {
        areas.push({
          name,
          reason: `Difficult in ${count} paper${count > 1 ? 's' : ''} \u00B7 No revisions`,
          severity: 'critical',
        });
      }
    }

    // Priority 2: Chapters with low revision completion
    for (const [name, revData] of chapterRevisions) {
      if (revData.scheduled > 0) {
        const rate = Math.round((revData.completed / revData.scheduled) * 100);
        if (rate < 50) {
          // Avoid duplicating a chapter already in the list
          const alreadyAdded = areas.some((a) => a.name === name);
          if (!alreadyAdded) {
            areas.push({
              name,
              reason: `Only ${rate}% of revisions done`,
              severity: rate < 25 ? 'critical' : 'warning',
            });
          }
        }
      }
    }

    // Priority 3: Chapters with topicals not completed (that are flagged difficult)
    for (const chapter of chapters) {
      if (!chapter.topicals_completed && (freq.get(chapter.name) ?? 0) >= 1) {
        const alreadyAdded = areas.some((a) => a.name === chapter.name);
        if (!alreadyAdded) {
          areas.push({
            name: chapter.name,
            reason: 'Topicals not done',
            severity: 'warning',
          });
        }
      }
    }

    // Priority 4: Overconfidence — high confidence but frequently difficult
    if (confidenceMap) {
      for (const chapter of chapters) {
        const conf = confidenceMap.get(chapter.id);
        const paperCount = freq.get(chapter.name) ?? 0;
        if (conf != null && conf >= 4 && paperCount >= 2) {
          const alreadyAdded = areas.some((a) => a.name === chapter.name);
          if (!alreadyAdded) {
            areas.push({
              name: chapter.name,
              reason: `You rated ${conf}/5 confidence but struggled in ${paperCount} papers — review this chapter`,
              severity: 'warning',
            });
          }
        }
      }
    }

    // Sort: critical first, then warning
    const severityOrder: Record<string, number> = { critical: 0, warning: 1 };
    const sorted = [...areas].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    return sorted.slice(0, 3);
  }, [pastPapers, studySessions, chapters, today, confidenceMap]);

  // ── Card 3: Momentum ──────────────────────────────────────────────────────

  const momentum = useMemo((): MomentumData => {
    // Score trend
    let scoreTrend: MomentumData['scoreTrend'] = null;
    if (pastPapers.length >= 4) {
      const sorted = sortPapersChronologically(pastPapers);
      const mid = Math.floor(sorted.length / 2);
      const firstHalf = sorted.slice(0, mid);
      const secondHalf = sorted.slice(mid);
      const firstAvg = firstHalf.reduce((s, p) => s + p.score, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((s, p) => s + p.score, 0) / secondHalf.length;
      const diff = Math.round(secondAvg - firstAvg);
      const direction: 'up' | 'down' | 'flat' = diff > 2 ? 'up' : diff < -2 ? 'down' : 'flat';
      scoreTrend = { diff, direction };
    }

    // Revision streak
    let revisionStreak = 0;
    const dueByDate = new Map<string, { total: number; completed: number }>();
    for (const session of studySessions) {
      for (const r of session.revisions) {
        if (r.date <= today) {
          const dateEntry = dueByDate.get(r.date) ?? { total: 0, completed: 0 };
          const updated = {
            total: dateEntry.total + 1,
            completed: dateEntry.completed + (r.completed ? 1 : 0),
          };
          dueByDate.set(r.date, updated);
        }
      }
    }
    const d = new Date();
    for (let i = 0; i < 60; i++) {
      const dateStr = toDateStr(d);
      const data = dueByDate.get(dateStr);
      if (data && data.total > 0) {
        if (data.completed === data.total) {
          revisionStreak++;
        } else {
          break;
        }
      }
      d.setDate(d.getDate() - 1);
    }

    // Due this week (next 7 days)
    let dueThisWeek = 0;
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(now);
      dayDate.setDate(dayDate.getDate() + i);
      const dateStr = toDateStr(dayDate);
      for (const session of studySessions) {
        for (const r of session.revisions) {
          if (r.date === dateStr && !r.completed) {
            dueThisWeek++;
          }
        }
      }
    }

    return { scoreTrend, revisionStreak, dueThisWeek };
  }, [pastPapers, studySessions, today]);

  // ── Leech Detection ────────────────────────────────────────────────────────

  const leechCards = useMemo((): Flashcard[] => {
    if (!flashcards || flashcards.length === 0) return [];
    return flashcards.filter(
      (f) => f.times_studied >= 3 && f.wrong_count / f.times_studied > 0.5
    );
  }, [flashcards]);

  // ── Ring rendering ─────────────────────────────────────────────────────────

  const ringProgress = readiness.score / 100;
  const ringDashOffset = CIRCUMFERENCE * (1 - ringProgress);

  // ── Insights content ───────────────────────────────────────────────────────

  const insightsContent = (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
      scrollEnabled={hasInsights}
      onScroll={hasInsights ? onScroll : undefined}
      scrollEventThrottle={16}
    >
      {/* Card 1: Readiness Score */}
      <View style={styles.card}>
        <View style={styles.readinessContent}>
          <View style={{ width: RING_SIZE, height: RING_SIZE }}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={colors.track}
                strokeWidth={RING_STROKE_WIDTH}
              />
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={readiness.labelColor}
                strokeWidth={RING_STROKE_WIDTH}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={ringDashOffset}
                rotation={-90}
                origin={`${RING_CX}, ${RING_CY}`}
              />
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={styles.ringPercentage}>{readiness.score}%</Text>
              <Text style={[styles.ringLabel, { color: readiness.labelColor }]}>
                {readiness.label}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Card 2: Focus Areas */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>Focus Areas</Text>
        {focusAreas.length === 0 ? (
          <View style={styles.allOnTrackRow}>
            <CheckCircle size={ms(20)} color={colors.green} weight="fill" />
            <Text style={[styles.allOnTrackText, { color: colors.green }]}>
              All chapters on track
            </Text>
          </View>
        ) : (
          <View style={styles.focusAreasList}>
            {focusAreas.map((area) => (
              <View
                key={area.name}
                style={[
                  styles.focusAreaRow,
                  {
                    borderLeftColor: area.severity === 'critical'
                      ? colors.red
                      : colors.orange,
                  },
                ]}
              >
                <Text style={styles.focusAreaName} numberOfLines={2}>
                  {area.name}
                </Text>
                <Text style={styles.focusAreaReason}>{area.reason}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Leech Alert */}
      {leechCards.length > 0 && (
        <View style={styles.leechCard}>
          <View style={styles.leechHeader}>
            <Warning size={ms(20)} color={colors.orange} weight="fill" />
            <Text style={styles.leechTitle}>
              {leechCards.length} problem card{leechCards.length !== 1 ? 's' : ''}
            </Text>
          </View>
          <Text style={styles.leechSubtitle}>
            Cards you keep getting wrong — consider rewriting them
          </Text>
          <View style={styles.leechList}>
            {leechCards.slice(0, 3).map((card) => (
              <Text key={card.id} style={styles.leechItem} numberOfLines={1}>
                {card.front}
              </Text>
            ))}
          </View>
        </View>
      )}

      {/* Card 3: Momentum */}
      <View style={styles.card}>
        <View style={styles.momentumRow}>
          {/* Score trend */}
          <View style={styles.momentumColumn}>
            {momentum.scoreTrend?.direction === 'up' ? (
              <TrendUp size={ms(20)} color={colors.green} />
            ) : momentum.scoreTrend?.direction === 'down' ? (
              <TrendDown size={ms(20)} color={colors.red} />
            ) : (
              <Minus size={ms(20)} color={colors.gray} />
            )}
            <Text style={[
              styles.momentumValue,
              momentum.scoreTrend?.direction === 'up' && { color: colors.green },
              momentum.scoreTrend?.direction === 'down' && { color: colors.red },
            ]}>
              {momentum.scoreTrend
                ? momentum.scoreTrend.direction === 'up'
                  ? `\u2191 ${Math.abs(momentum.scoreTrend.diff)}%`
                  : momentum.scoreTrend.direction === 'down'
                    ? `\u2193 ${Math.abs(momentum.scoreTrend.diff)}%`
                    : 'Stable'
                : 'Stable'}
            </Text>
            <Text style={styles.momentumLabel}>Score</Text>
          </View>

          {/* Divider */}
          <View style={[styles.momentumDivider, { backgroundColor: colors.border }]} />

          {/* Revision streak */}
          <View style={styles.momentumColumn}>
            <Fire size={ms(20)} color={colors.orange} />
            <Text style={styles.momentumValue}>
              {momentum.revisionStreak} day{momentum.revisionStreak !== 1 ? 's' : ''}
            </Text>
            <Text style={styles.momentumLabel}>Streak</Text>
          </View>

          {/* Divider */}
          <View style={[styles.momentumDivider, { backgroundColor: colors.border }]} />

          {/* Due this week */}
          <View style={styles.momentumColumn}>
            <Clock size={ms(20)} color={colors.purple} />
            <Text style={styles.momentumValue}>
              {momentum.dueThisWeek} due
            </Text>
            <Text style={styles.momentumLabel}>This Week</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );

  // ── Render: Empty State ──────────────────────────────────────────────────

  if (pastPapers.length === 0 && studySessions.length === 0) {
    return hasInsights ? <EmptyInsightsState /> : insightsContent;
  }

  // ── Render: Locked (blur + overlay) ────────────────────────────────────

  if (!hasInsights) {
    return (
      <View style={styles.lockedWrapper}>
        {insightsContent}
        <BlurView intensity={25} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <View style={styles.lockedOverlay}>
            <View style={styles.lockedCard}>
              <View style={styles.lockedIconCircle}>
                <Sparkle size={ms(28)} color="#fff" weight="fill" />
              </View>
              <Text style={styles.lockedTitle}>Advanced Insights</Text>
              <Text style={styles.lockedSubtitle}>
                Unlock cross-subject analytics, score trends, and smart recommendations
              </Text>
              <TouchableOpacity
                style={styles.unlockButton}
                onPress={purchaseInsights}
                activeOpacity={0.8}
              >
                <Text style={styles.unlockButtonText}>Unlock for $1.99</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // ── Render: Main (unlocked) ──────────────────────────────────────────────

  return insightsContent;
}

// ── Styles ────────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      padding: Spacing.md,
      paddingBottom: Spacing.md,
      gap: Spacing.md,
    },

    // ── Shared card ─────────────────────────────────────────────────────────
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Shadows.card,
    },
    cardHeader: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.smd,
    },

    // ── Card 1: Readiness ───────────────────────────────────────────────────
    readinessContent: {
      alignItems: 'center',
      paddingVertical: Spacing.md,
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
      color: colors.primaryText,
    },
    ringLabel: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      marginTop: 2,
    },

    // ── Card 2: Focus Areas ─────────────────────────────────────────────────
    allOnTrackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.sm,
    },
    allOnTrackText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
    },
    focusAreasList: {
      gap: Spacing.sm,
    },
    focusAreaRow: {
      borderLeftWidth: 3,
      paddingLeft: Spacing.smd,
      paddingVertical: Spacing.xs,
    },
    focusAreaName: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    focusAreaReason: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 2,
    },

    // ── Leech Alert ────────────────────────────────────────────────────────
    leechCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      borderLeftWidth: 3,
      borderLeftColor: colors.orange,
      ...Shadows.card,
    },
    leechHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.xs,
    },
    leechTitle: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    leechSubtitle: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    leechList: {
      gap: Spacing.xs,
    },
    leechItem: {
      ...Typography.caption,
      color: colors.secondaryText,
      paddingLeft: Spacing.smd,
    },

    // ── Card 3: Momentum ────────────────────────────────────────────────────
    momentumRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    momentumColumn: {
      flex: 1,
      alignItems: 'center',
      gap: Spacing.xs,
    },
    momentumDivider: {
      width: 1,
      height: ms(48),
      marginHorizontal: Spacing.xs,
    },
    momentumValue: {
      ...Typography.caption,
      color: colors.primaryText,
    },
    momentumLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    // ── Locked state (blur + overlay) ──────────────────────────────────────
    lockedWrapper: {
      flex: 1,
    },
    lockedOverlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.xl,
    },
    lockedCard: {
      backgroundColor: colors.card + 'E6',
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.purple + '30',
      padding: Spacing.xl,
      alignItems: 'center',
      width: '100%',
    },
    lockedIconCircle: {
      width: ms(56),
      height: ms(56),
      borderRadius: ms(28),
      backgroundColor: colors.purple,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    lockedTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    lockedSubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
      lineHeight: ms(20),
    },
    unlockButton: {
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.md,
      paddingVertical: sh(14),
      paddingHorizontal: Spacing.xxl,
      width: '100%',
      alignItems: 'center',
    },
    unlockButtonText: {
      ...Typography.button,
      color: '#FFFFFF',
    },
  });
