import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, NativeSyntheticEvent, NativeScrollEvent, TouchableOpacity, Modal, LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { TrendUp, TrendDown, Minus, CheckCircle, Sparkle, Warning, CaretRight } from 'phosphor-react-native';
import { useRouter } from 'expo-router';
import { Typography, FontFamily, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { sh, ms, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { PastPaper, StudySession, Chapter, Flashcard, TimerSession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';
import { EmptyInsightsState } from './insights/EmptyInsightsState';

// ── Types ────────────────────────────────────────────────────────────────────

interface InsightsTabProps {
  pastPapers: PastPaper[];
  studySessions: StudySession[];
  chapters: Chapter[];
  confidenceMap?: Map<string, number>;
  flashcards?: Flashcard[];
  timerSessions?: TimerSession[];
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

interface ReadinessData {
  score: number;
  label: 'On Track' | 'Needs Work' | 'Behind';
  labelColor: string;
}

interface ChapterRisk {
  name: string;
  score: number;
  reasons: string[];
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

const SESSION_ORDER: Record<string, number> = { JAN: 0, FM: 1, MJ: 2, ON: 3 };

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
  timerSessions,
  onScroll,
}: InsightsTabProps) {
  const { colors } = useTheme();
  const { isPro } = useSubscription();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dialogContentPaddingBottom = Math.max(16, insets.bottom + 8);
  const dialogCardMarginBottom = insets.bottom;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const today = useMemo(() => toDateStr(new Date()), []);

  // Measure container vs content — if content overflows, reduce preview count
  const [previewCount, setPreviewCount] = useState(2);
  const [containerH, setContainerH] = useState(0);
  const onContainerLayout = useCallback((e: LayoutChangeEvent) => {
    setContainerH(e.nativeEvent.layout.height);
  }, []);

  // ── Readiness Score ────────────────────────────────────────────────────────

  const readiness = useMemo((): ReadinessData => {
    const totalChapters = chapters.length;
    const completedChapters = chapters.filter((c) => c.topicals_completed).length;
    const chapterScore = totalChapters > 0
      ? (completedChapters / totalChapters) * 40
      : 0;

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

    let paperScore = 0;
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

  // ── Score Trend ────────────────────────────────────────────────────────────

  const scoreTrend = useMemo((): { direction: 'up' | 'down' | 'flat'; diff: number } | null => {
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

  // ── Chapter Mastery ────────────────────────────────────────────────────────

  type MasteryLevel = 'mastered' | 'confident' | 'needs-review' | 'not-started';

  const chapterMastery = useMemo(() => {
    const levels = new Map<MasteryLevel, number>();
    levels.set('mastered', 0);
    levels.set('confident', 0);
    levels.set('needs-review', 0);
    levels.set('not-started', 0);

    for (const chapter of chapters) {
      const sessions = studySessions.filter((s) => s.chapter_id === chapter.id);
      if (sessions.length === 0) {
        levels.set('not-started', (levels.get('not-started') ?? 0) + 1);
        continue;
      }

      let totalRevs = 0;
      let completedRevs = 0;
      for (const s of sessions) {
        for (const r of s.revisions) {
          if (r.date <= today) {
            totalRevs++;
            if (r.completed) completedRevs++;
          }
        }
      }
      const revRate = totalRevs > 0 ? completedRevs / totalRevs : 0;

      let fcAccuracy = 1;
      if (flashcards) {
        const chapterCards = flashcards.filter((f) => f.chapter_id === chapter.id && f.times_studied > 0);
        if (chapterCards.length > 0) {
          const totalStudied = chapterCards.reduce((s, f) => s + f.times_studied, 0);
          const totalWrong = chapterCards.reduce((s, f) => s + f.wrong_count, 0);
          fcAccuracy = totalStudied > 0 ? 1 - (totalWrong / totalStudied) : 0;
        }
      }

      const topicalsDone = chapter.topicals_completed;

      if (topicalsDone && revRate >= 0.8 && fcAccuracy >= 0.7) {
        levels.set('mastered', (levels.get('mastered') ?? 0) + 1);
      } else if (topicalsDone && revRate >= 0.5) {
        levels.set('confident', (levels.get('confident') ?? 0) + 1);
      } else {
        levels.set('needs-review', (levels.get('needs-review') ?? 0) + 1);
      }
    }

    return {
      mastered: levels.get('mastered') ?? 0,
      confident: levels.get('confident') ?? 0,
      needsReview: levels.get('needs-review') ?? 0,
      notStarted: levels.get('not-started') ?? 0,
      total: chapters.length,
    };
  }, [chapters, studySessions, flashcards, today]);

  // ── Per-Chapter Mastery Details ──────────────────────────────────────────────

  interface ChapterMasteryDetail {
    name: string;
    level: MasteryLevel;
    reasons: string[];
  }

  const chapterMasteryDetails = useMemo((): ChapterMasteryDetail[] => {
    const details: ChapterMasteryDetail[] = [];

    for (const chapter of chapters) {
      const sessions = studySessions.filter((s) => s.chapter_id === chapter.id);

      if (sessions.length === 0) continue;

      let totalRevs = 0;
      let completedRevs = 0;
      for (const s of sessions) {
        for (const r of s.revisions) {
          if (r.date <= today) {
            totalRevs++;
            if (r.completed) completedRevs++;
          }
        }
      }
      const revRate = totalRevs > 0 ? completedRevs / totalRevs : 0;

      const hasStudiedFlashcards = flashcards?.some((f) => f.chapter_id === chapter.id && f.times_studied > 0) ?? false;
      let fcAccuracy = 1;
      if (hasStudiedFlashcards) {
        const chapterCards = flashcards!.filter((f) => f.chapter_id === chapter.id && f.times_studied > 0);
        const totalStudied = chapterCards.reduce((s, f) => s + f.times_studied, 0);
        const totalWrong = chapterCards.reduce((s, f) => s + f.wrong_count, 0);
        fcAccuracy = totalStudied > 0 ? 1 - (totalWrong / totalStudied) : 0;
      }

      const topicalsDone = chapter.topicals_completed;

      // Only include mastered chapters
      if (topicalsDone && revRate >= 0.8 && fcAccuracy >= 0.7) {
        const reasons: string[] = ['Topicals done', `${Math.round(revRate * 100)}% revisions completed`];
        if (hasStudiedFlashcards) {
          reasons.push(`${Math.round(fcAccuracy * 100)}% flashcard accuracy`);
        }
        details.push({ name: chapter.name, level: 'mastered', reasons });
      }
    }

    return details;
  }, [chapters, studySessions, flashcards, today]);

  // ── Revision Adherence (Discipline) ────────────────────────────────────────

  const revisionAdherence = useMemo(() => {
    let totalDue = 0;
    let completedOnTime = 0;

    for (const session of studySessions) {
      for (const r of session.revisions) {
        if (r.date <= today) {
          totalDue++;
          if (r.completed) completedOnTime++;
        }
      }
    }

    if (totalDue === 0) return null;

    const rate = Math.round((completedOnTime / totalDue) * 100);
    const color: 'green' | 'orange' | 'red' =
      rate >= 80 ? 'green' : rate >= 50 ? 'orange' : 'red';

    return { rate, color };
  }, [studySessions, today]);

  // ── Composite Chapter Risk Scoring (NEW) ───────────────────────────────────

  const weakChapters = useMemo((): ChapterRisk[] => {
    // Pre-compute: paper difficulty frequency per chapter name
    const paperFreq = new Map<string, number>();
    for (const paper of pastPapers) {
      for (const ch of paper.difficultChapters) {
        paperFreq.set(ch.name, (paperFreq.get(ch.name) ?? 0) + 1);
      }
    }

    // Pre-compute: flashcard stats per chapter ID
    const fcStats = new Map<string, { totalWrong: number; totalStudied: number }>();
    if (flashcards) {
      for (const f of flashcards) {
        if (f.times_studied === 0) continue;
        const existing = fcStats.get(f.chapter_id) ?? { totalWrong: 0, totalStudied: 0 };
        fcStats.set(f.chapter_id, {
          totalWrong: existing.totalWrong + f.wrong_count,
          totalStudied: existing.totalStudied + f.times_studied,
        });
      }
    }

    // Pre-compute: revision stats per chapter ID
    const revStats = new Map<string, { scheduled: number; completed: number; overdue: number }>();
    for (const session of studySessions) {
      const existing = revStats.get(session.chapter_id) ?? { scheduled: 0, completed: 0, overdue: 0 };
      let scheduled = existing.scheduled;
      let completed = existing.completed;
      let overdue = existing.overdue;
      for (const r of session.revisions) {
        if (r.date <= today) {
          scheduled++;
          if (r.completed) {
            completed++;
          } else if (r.date < today) {
            overdue++;
          }
        }
      }
      revStats.set(session.chapter_id, { scheduled, completed, overdue });
    }

    // Score each chapter
    const risks: ChapterRisk[] = [];

    for (const chapter of chapters) {
      let score = 0;
      const reasons: string[] = [];

      // Paper difficulty
      const pCount = paperFreq.get(chapter.name) ?? 0;
      if (pCount > 0) {
        score += pCount * 3;
        reasons.push(`Struggled in ${pCount} paper${pCount > 1 ? 's' : ''}`);
      }

      // Flashcard error rate
      const fc = fcStats.get(chapter.id);
      if (fc && fc.totalStudied > 0) {
        const errorRate = fc.totalWrong / fc.totalStudied;
        if (errorRate > 0.6) {
          score += 4;
          reasons.push(`${Math.round((1 - errorRate) * 100)}% flashcard accuracy`);
        } else if (errorRate > 0.4) {
          score += 2;
          reasons.push(`${Math.round((1 - errorRate) * 100)}% flashcard accuracy`);
        }
      }

      // Overdue revisions
      const rev = revStats.get(chapter.id);
      if (rev && rev.overdue > 0) {
        score += rev.overdue * 3;
        reasons.push(`${rev.overdue} overdue revision${rev.overdue > 1 ? 's' : ''}`);
      }

      // Low revision adherence
      if (rev && rev.scheduled > 0) {
        const adherenceRate = rev.completed / rev.scheduled;
        if (adherenceRate < 0.5) {
          score += 2;
          reasons.push(`Only ${Math.round(adherenceRate * 100)}% revised`);
        }
      }

      // Confidence-based signals (only if confidenceMap is provided)
      if (confidenceMap) {
        const conf = confidenceMap.get(chapter.id);
        if (conf != null) {
          // Low confidence
          if (conf <= 2) {
            score += 2;
            reasons.push(`Confidence ${conf}/5`);
          }
          // Overconfidence
          if (conf >= 4 && pCount >= 2) {
            score += 3;
            reasons.push(`Rated ${conf}/5 but struggled in ${pCount} papers`);
          }
        }
      }

      // Topicals not done
      if (!chapter.topicals_completed) {
        score += 1;
        reasons.push('Topicals not done');
      }

      // No study sessions
      const hasSessions = studySessions.some((s) => s.chapter_id === chapter.id);
      if (!hasSessions) {
        score += 1;
        reasons.push('Not started');
      }

      if (score >= 3) {
        risks.push({ name: chapter.name, score, reasons });
      }
    }

    // Sort by score descending, take top 4
    return [...risks].sort((a, b) => b.score - a.score).slice(0, 4);
  }, [pastPapers, studySessions, chapters, confidenceMap, flashcards, today]);

  // ── Leech Detection ────────────────────────────────────────────────────────

  const leechCards = useMemo((): Flashcard[] => {
    if (!flashcards || flashcards.length === 0) return [];
    return flashcards.filter(
      (f) => f.times_studied >= 3 && f.wrong_count / f.times_studied > 0.5
    );
  }, [flashcards]);

  // ── Neglect Warning ────────────────────────────────────────────────────────

  const neglectWarning = useMemo((): { daysSince: number; incompleteChapters: number } | null => {
    if (studySessions.length === 0 && chapters.length > 0) {
      const incomplete = chapters.filter((c) => !c.topicals_completed).length;
      return { daysSince: -1, incompleteChapters: incomplete };
    }

    if (studySessions.length === 0) return null;

    let latestDate = '';
    for (const s of studySessions) {
      if (s.study_date > latestDate) latestDate = s.study_date;
    }

    if (timerSessions) {
      for (const t of timerSessions) {
        const d = t.created_at.slice(0, 10);
        if (d > latestDate) latestDate = d;
      }
    }

    const daysSince = Math.floor(
      (new Date(today + 'T00:00:00').getTime() - new Date(latestDate + 'T00:00:00').getTime()) / 86400000
    );

    const incompleteChapters = chapters.filter((c) => !c.topicals_completed).length;

    if (daysSince < 5 || incompleteChapters === 0) return null;

    return { daysSince, incompleteChapters };
  }, [studySessions, timerSessions, chapters, today]);

  // ── Ring rendering ─────────────────────────────────────────────────────────

  const ringProgress = readiness.score / 100;
  const ringDashOffset = CIRCUMFERENCE * (1 - ringProgress);

  // ── Sheet state ──────────────────────────────────────────────────────────

  const [weakChaptersSheet, setWeakChaptersSheet] = useState(false);
  const [leechSheet, setLeechSheet] = useState(false);
  const [masterySheet, setMasterySheet] = useState(false);

  // ── Insights content ───────────────────────────────────────────────────────

  const insightsContent = (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
      onScroll={onScroll}
      scrollEventThrottle={16}
      onLayout={onContainerLayout}
      onContentSizeChange={(_w, h) => {
        if (containerH > 0 && h > containerH && previewCount > 1) {
          setPreviewCount(1);
        }
      }}
    >
      {/* ── Section 1: Health Dashboard ──────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.dashboardRow}>
          {/* Readiness Ring */}
          <View style={styles.ringContainer}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={colors.track}
                strokeWidth={RING_STROKE_WIDTH}
              />
              {readiness.score > 0 && (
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
              )}
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={styles.ringScore}>{readiness.score}</Text>
              <Text style={[styles.ringLabel, { color: readiness.labelColor }]}>
                {readiness.label}
              </Text>
            </View>
          </View>

          {/* Stats beside ring */}
          <View style={styles.statsColumn}>
            <TouchableOpacity style={styles.statRow} onPress={() => setMasterySheet(true)} activeOpacity={0.7}>
              <Text style={styles.statLabel}>Mastery</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.statValue}>
                  {chapterMastery.mastered}
                  <Text style={styles.statDim}> / {chapterMastery.total}</Text>
                </Text>
                <CaretRight size={ms(14)} color={colors.secondaryText} weight="bold" />
              </View>
            </TouchableOpacity>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Score</Text>
              {scoreTrend ? (
                <View style={styles.statValueRow}>
                  {scoreTrend.direction === 'up' ? (
                    <TrendUp size={ms(16)} color={colors.green} />
                  ) : scoreTrend.direction === 'down' ? (
                    <TrendDown size={ms(16)} color={colors.red} />
                  ) : (
                    <Minus size={ms(16)} color={colors.secondaryText} />
                  )}
                  <Text style={[
                    styles.statValue,
                    scoreTrend.direction === 'up' && { color: colors.green },
                    scoreTrend.direction === 'down' && { color: colors.red },
                  ]}>
                    {scoreTrend.direction === 'up'
                      ? `↑ ${Math.abs(scoreTrend.diff)}%`
                      : scoreTrend.direction === 'down'
                        ? `↓ ${Math.abs(scoreTrend.diff)}%`
                        : 'Stable'}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.statValue, { color: colors.secondaryText }]}>—</Text>
              )}
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Discipline</Text>
              {revisionAdherence ? (
                <Text style={[styles.statValue, { color: colors[revisionAdherence.color] }]}>
                  {revisionAdherence.rate}%
                </Text>
              ) : (
                <Text style={[styles.statValue, { color: colors.secondaryText }]}>—</Text>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* ── Section 2: Weak Chapters (preview + tap for more) ────────── */}
      {weakChapters.length === 0 ? (
        <View style={styles.card}>
          <View style={styles.allOnTrackRow}>
            <CheckCircle size={ms(20)} color={colors.green} weight="fill" />
            <Text style={[styles.allOnTrackText, { color: colors.green }]}>
              All chapters on track
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.compactHeader}>
            <Text style={styles.cardHeader}>Weak Chapters</Text>
            <View style={styles.badgeOutline}>
              <Text style={styles.badgeOutlineText}>{weakChapters.length}</Text>
            </View>
          </View>
          {weakChapters.slice(0, previewCount).map((ch) => (
            <View
              key={ch.name}
              style={styles.previewRow}
            >
              <Text style={styles.riskName} numberOfLines={1}>{ch.name}</Text>
              <Text style={styles.previewReason} numberOfLines={1}>{ch.reasons[0]}</Text>
            </View>
          ))}
          <View style={styles.seeAllRow}>
            <TouchableOpacity
              onPress={() => setWeakChaptersSheet(true)}
              activeOpacity={0.7}
              style={styles.seeAllTouchable}
            >
              <Text style={styles.seeAllText}>
                {weakChapters.length > previewCount
                  ? `See all ${weakChapters.length} chapters`
                  : 'View details'}
              </Text>
              <CaretRight size={ms(14)} color={colors.secondaryText} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Section 3: Problem Cards (preview + tap for more) ─────────── */}
      {leechCards.length > 0 && (
        <View style={styles.card}>
          <View style={styles.compactHeader}>
            <Text style={styles.cardHeader}>Problem Cards</Text>
            <View style={styles.badgeOutline}>
              <Text style={styles.badgeOutlineText}>{leechCards.length}</Text>
            </View>
          </View>
          {leechCards.slice(0, previewCount).map((card) => (
            <View key={card.id} style={styles.previewLeechRow}>
              <Text style={styles.previewLeechFront} numberOfLines={1}>{card.front}</Text>
              <Text style={styles.previewReason}>
                {Math.round((card.wrong_count / card.times_studied) * 100)}% wrong
              </Text>
            </View>
          ))}
          {leechCards.length > previewCount && (
            <View style={styles.seeAllRow}>
              <TouchableOpacity
                onPress={() => setLeechSheet(true)}
                activeOpacity={0.7}
                style={styles.seeAllTouchable}
              >
                <Text style={styles.seeAllText}>See all {leechCards.length} cards</Text>
                <CaretRight size={ms(14)} color={colors.secondaryText} weight="bold" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {neglectWarning && (
        <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: colors.orange }]}>
          <Text style={styles.neglectText}>
            {neglectWarning.daysSince === -1
              ? 'No study sessions logged yet'
              : `No activity for ${neglectWarning.daysSince} day${neglectWarning.daysSince !== 1 ? 's' : ''}`}
          </Text>
          <Text style={styles.neglectDetail}>
            {neglectWarning.incompleteChapters} chapter{neglectWarning.incompleteChapters !== 1 ? 's' : ''} still incomplete
          </Text>
        </View>
      )}
    </ScrollView>
  );

  // ── Render ──────────────────────────────────────────────────────────────────

  const isEmpty = pastPapers.length === 0 && studySessions.length === 0;

  let mainContent: React.ReactNode;
  if (isEmpty) {
    mainContent = isPro ? <EmptyInsightsState /> : insightsContent;
  } else if (!isPro) {
    mainContent = (
      <View style={styles.lockedWrapper}>
        {insightsContent}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} />
        <View style={styles.lockedOverlay}>
          <View style={styles.lockedCard}>
            <View style={styles.lockedIconCircle}>
              <Sparkle size={ms(28)} color={colors.primaryText} weight="fill" />
            </View>
            <Text style={styles.lockedTitle}>Advanced Insights</Text>
            <Text style={styles.lockedSubtitle}>
              Unlock cross-subject analytics, score trends, and smart recommendations
            </Text>
            <TouchableOpacity
              style={styles.unlockButton}
              onPress={() => router.push('/(tabs)/settings/credits')}
              activeOpacity={0.8}
            >
              <Text style={styles.unlockButtonText}>Get Recall+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  } else {
    mainContent = insightsContent;
  }

  return (
    <>
      {mainContent}

      {/* ── Weak Chapters Detail ────────────────────────────────────── */}
      <Modal visible={weakChaptersSheet} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setWeakChaptersSheet(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setWeakChaptersSheet(false)} />
          <View style={[styles.dialogCard, { backgroundColor: colors.card, marginBottom: dialogCardMarginBottom }]}>
            <Text style={styles.sheetTitle}>Weak Chapters</Text>
            <ScrollView style={styles.dialogScroll} contentContainerStyle={{ paddingBottom: dialogContentPaddingBottom }} showsVerticalScrollIndicator={false} nestedScrollEnabled bounces={false} overScrollMode="never">
              {weakChapters.map((ch) => (
                <View key={ch.name} style={styles.dialogRow}>
                  <Text style={styles.dialogRowTitle}>{ch.name}</Text>
                  {ch.reasons.map((reason) => (
                    <Text key={reason} style={styles.dialogRowDetail}>{reason}</Text>
                  ))}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Problem Cards Detail ──────────────────────────────────────── */}
      <Modal visible={leechSheet} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setLeechSheet(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setLeechSheet(false)} />
          <View style={[styles.dialogCard, { backgroundColor: colors.card, marginBottom: dialogCardMarginBottom }]}>
            <Text style={styles.sheetTitle}>Problem Cards</Text>
            <Text style={styles.sheetSubtitle}>Cards you keep getting wrong — consider rewriting them</Text>
            <ScrollView style={styles.dialogScroll} contentContainerStyle={{ paddingBottom: dialogContentPaddingBottom }} showsVerticalScrollIndicator={false} nestedScrollEnabled bounces={false} overScrollMode="never">
              {leechCards.map((card) => (
                <View key={card.id} style={styles.dialogRow}>
                  <Text style={styles.dialogRowTitle} numberOfLines={2}>{card.front}</Text>
                  <Text style={styles.dialogRowDetail}>
                    {card.times_studied} studied · {card.wrong_count} wrong ({Math.round((card.wrong_count / card.times_studied) * 100)}%)
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Chapter Mastery Detail ─────────────────────────────────────── */}
      <Modal visible={masterySheet} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setMasterySheet(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setMasterySheet(false)} />
          <View style={[styles.dialogCard, { backgroundColor: colors.card, marginBottom: dialogCardMarginBottom }]}>
            <Text style={styles.sheetTitle}>Mastered Chapters</Text>
            {chapterMasteryDetails.length === 0 ? (
              <Text style={styles.sheetSubtitle}>No chapters mastered yet. Complete topicals and revisions to master chapters.</Text>
            ) : (
              <ScrollView style={styles.dialogScroll} contentContainerStyle={{ paddingBottom: dialogContentPaddingBottom }} showsVerticalScrollIndicator={false} nestedScrollEnabled bounces={false} overScrollMode="never">
                {chapterMasteryDetails.map((ch) => (
                  <View key={ch.name} style={styles.dialogRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green }} />
                      <Text style={styles.dialogRowTitle}>{ch.name}</Text>
                    </View>
                    {ch.reasons.map((reason) => (
                      <Text key={reason} style={styles.dialogRowDetail}>{reason}</Text>
                    ))}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      padding: Spacing.md,
      paddingBottom: sh(120),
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
    },

    // ── Section 1: Health Dashboard ──────────────────────────────────────────
    dashboardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.lg,
    },
    ringContainer: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringCenter: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringScore: {
      fontSize: ms(32, 0.3),
      fontFamily: FontFamily.extraBold,
      color: colors.primaryText,
    },
    ringLabel: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      marginTop: 2,
    },
    statsColumn: {
      flex: 1,
      gap: Spacing.sm,
    },
    statRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    statLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    statValue: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    statDim: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    statValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
    },
    statDivider: {
      height: 1,
    },

    // ── Section 2: Compact cards ───────────────────────────────────────────────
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
    compactHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.smd,
    },
    badgeOutline: {
      minWidth: ms(28),
      height: ms(24),
      borderRadius: ms(12),
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.sm,
    },
    badgeOutlineText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
    previewRow: {
      paddingVertical: Spacing.xs,
      marginBottom: Spacing.xs,
    },
    previewReason: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
    previewLeechRow: {
      paddingVertical: Spacing.xs,
      marginBottom: Spacing.xs,
    },
    previewLeechFront: {
      ...Typography.body,
      color: colors.primaryText,
    },
    seeAllRow: {
      paddingTop: Spacing.sm,
      marginTop: Spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      alignItems: 'center',
    },
    seeAllTouchable: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
    },
    seeAllText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
    riskName: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    neglectText: {
      ...Typography.bodyLead,
      color: colors.orange,
    },
    neglectDetail: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 2,
    },

    // ── Centered dialog ─────────────────────────────────────────────────────
    overlay: {
      flex: 1,
      backgroundColor: colors.overlayDim,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.lg,
    },
    dialogCard: {
      width: '100%',
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    dialogHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
      marginBottom: Spacing.lg,
    },
    dialogScroll: {
      maxHeight: SCREEN_HEIGHT * 0.7,
    },
    sheetTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    sheetSubtitle: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.md,
    },
    dialogRow: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.sm,
      padding: Spacing.smd,
      marginBottom: Spacing.sm,
    },
    dialogRowTitle: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    dialogRowDetail: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },

    // ── Locked state ─────────────────────────────────────────────────────────
    lockedWrapper: {
      flex: 1,
    },
    lockedOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: Spacing.lg,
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
