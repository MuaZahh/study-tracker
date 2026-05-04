import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type Router } from 'expo-router';
import type { IconProps } from 'phosphor-react-native';
import {
  CaretLeft, CaretRight, ArrowsClockwise, Sparkle,
  Exam, ChartLineUp, Target, Lightbulb, Trophy,
  Info, GitMerge, Newspaper,
} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAIInsights } from '@/src/lib/useAIInsights';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useBoot } from '@/src/lib/BootContext';
import { cacheGet } from '@/src/lib/dataCache';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, FontFamily, ThemeColors, Spacing, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import {
  ACTION_KEY_MAP,
} from '@/src/types/aiInsights';
import type {
  AIInsight,
  ActionKey,
  InsightVisual,
  ProgressBarData,
  BarChartData,
  StatRowData,
} from '@/src/types/aiInsights';
import type {
  ConceptClusterPattern,
  InsightPatternsPayload,
  PaperWeakThemePattern,
} from '@/src/types/aiInsightPatterns';
import type { TimerSession } from '@/src/types/database';

// ── Constants ────────────────────────────────────────────────────────────────

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

// Sequential messages reflecting actual AI pipeline steps
const INSIGHT_LOADING_MESSAGES = [
  'Gathering your study data...',
  'Analyzing revision patterns...',
  'Checking flashcard progress...',
  'Comparing across subjects...',
  'Identifying weak areas...',
  'Generating recommendations...',
  'Preparing your insights...',
] as const;

// ── Category config ──────────────────────────────────────────────────────────

type CategoryKey = AIInsight['category'];

interface CategoryConfig {
  readonly icon: React.ComponentType<IconProps>;
  readonly colorKey: keyof ThemeColors;
  readonly label: string;
}

const CATEGORY_CONFIG: Record<CategoryKey, CategoryConfig> = {
  exam_readiness: { icon: Exam, colorKey: 'orange', label: 'Exam' },
  study_pattern: { icon: ChartLineUp, colorKey: 'purple', label: 'Pattern' },
  priority: { icon: Target, colorKey: 'red', label: 'Priority' },
  strategy: { icon: Lightbulb, colorKey: 'yellow', label: 'Strategy' },
  motivation: { icon: Trophy, colorKey: 'green', label: 'Motivation' },
};

function resolvedInsightTitle(insight: AIInsight): string {
  const t = insight.title?.trim();
  return t?.length ? t : `${CATEGORY_CONFIG[insight.category].label} recommendation`;
}

function patternHasContent(p: InsightPatternsPayload): boolean {
  return (
    (p.concept_clusters?.length ?? 0) + (p.paper_recurring_themes?.length ?? 0) >
    0
  );
}

/** A1+A2 surfaced above the checklist — mined from overlapping weak cards / paper notes */
function PatternMiningSection({
  patterns,
  colors,
  styles,
  subjectNameById,
  onOpenCluster,
  onOpenPaper,
}: {
  patterns: InsightPatternsPayload;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
  subjectNameById: ReadonlyMap<string, string>;
  onOpenCluster: (c: ConceptClusterPattern) => void;
  onOpenPaper: (t: PaperWeakThemePattern) => void;
}) {
  if (!patternHasContent(patterns)) return null;

  return (
    <View style={styles.patternSectionOuter}>
      <View style={styles.patternBlockHeader}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>
          Pattern signals
        </Text>
        <Text style={[styles.patternSectionSubtitle, { color: colors.secondaryText }]}>
          Threads spotted across decks & papers
        </Text>
      </View>

      <View style={[styles.patternGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.patternGroupLabel, { color: colors.breakBlue }]}>
          Cross-chapter threads
        </Text>
        {patterns.concept_clusters.length === 0 ? (
          <Text style={[styles.patternEmptyLine, { color: colors.grayDark }]}>
            Need more overlapping weak-card signal — keep studying and refresh.
          </Text>
        ) : (
          patterns.concept_clusters.map((cluster) => {
            const sname =
              subjectNameById.get(cluster.subject_id)?.trim()
              ?? cluster.subject_name_hint;
            const chPreview =
              cluster.chapter_name_hints.filter(Boolean).slice(0, 3).join(' · ')
              || `${cluster.chapter_ids.length} chapters`;
            return (
              <TouchableOpacity
                key={`cc-${cluster.id}`}
                style={styles.patternRow}
                activeOpacity={0.7}
                onPress={() => onOpenCluster(cluster)}
              >
                <View style={[styles.patternIconBadge, { backgroundColor: colors.purpleDim }]}>
                  <GitMerge size={ms(17)} color={colors.purple} weight="bold" />
                </View>
                <View style={styles.patternRowMid}>
                  <Text
                    style={[styles.patternRowTitle, { color: colors.primaryText }]}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.2}
                  >
                    {cluster.label}
                  </Text>
                  <Text style={[styles.patternRowMeta, { color: colors.secondaryText }]} numberOfLines={1}>
                    {sname}
                  </Text>
                  <Text style={[styles.patternRowMeta, { color: colors.grayDark }]} numberOfLines={2}>
                    {chPreview}
                  </Text>
                </View>
                <CaretRight size={ms(16)} color={colors.grayDark} weight="bold" />
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <View style={[styles.patternGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.patternGroupLabel, { color: colors.orange }]}>
          Papers & notes echoes
        </Text>
        {patterns.paper_recurring_themes.length === 0 ? (
          <Text style={[styles.patternEmptyLine, { color: colors.grayDark }]}>
            Mark tricky chapters & notes on past papers — repeats show here.
          </Text>
        ) : (
          patterns.paper_recurring_themes.map((theme) => {
            const sname = theme.subject_ids
              .map((id) => subjectNameById.get(id)?.trim() || id.slice(0, 6))
              .join(', ');
            return (
              <TouchableOpacity
                key={`pt-${theme.id}`}
                style={styles.patternRow}
                activeOpacity={0.7}
                onPress={() => onOpenPaper(theme)}
              >
                <View style={[styles.patternIconBadge, { backgroundColor: colors.orangeDim }]}>
                  <Newspaper size={ms(17)} color={colors.orange} weight="bold" />
                </View>
                <View style={styles.patternRowMid}>
                  <Text style={[styles.patternRowTitle, { color: colors.primaryText }]} numberOfLines={2}>
                    {theme.theme}
                  </Text>
                  <Text style={[styles.patternRowMeta, { color: colors.secondaryText }]} numberOfLines={2}>
                    {sname}
                  </Text>
                  <View style={styles.patternPaperPillWrap}>
                    <View style={[styles.patternPaperPill, { backgroundColor: colors.card2 }]}>
                      <Text style={[styles.patternPaperPillText, { color: colors.secondaryText }]}>
                        {theme.paper_count} papers
                      </Text>
                    </View>
                  </View>
                </View>
                <CaretRight size={ms(16)} color={colors.grayDark} weight="bold" />
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </View>
  );
}

// ── Weekly Bar Chart ─────────────────────────────────────────────────────────

const BAR_CHART_HEIGHT = sh(110);

function WeeklyBarChart({
  dayHours,
  todayIndex,
  colors,
}: {
  dayHours: readonly number[];
  todayIndex: number;
  colors: ThemeColors;
}) {
  const maxVal = Math.max(...dayHours, 0.1);
  const totalHours = dayHours.reduce((s, h) => s + h, 0);

  return (
    <View>
      <View style={barChartStyles.header}>
        <Text style={[barChartStyles.title, { color: colors.secondaryText }]}>
          Study time
        </Text>
        <Text style={[barChartStyles.headerValue, { color: colors.primaryText }]}>
          {totalHours.toFixed(1)}h total
        </Text>
      </View>
      <View style={barChartStyles.chart}>
        {dayHours.map((hours, i) => {
          const isToday = i === todayIndex;
          const isEmpty = hours <= 0;
          const barHeight = isEmpty ? sh(4) : (hours / maxVal) * (BAR_CHART_HEIGHT - sh(20));
          return (
            <View key={i} style={barChartStyles.col}>
              <Text style={[barChartStyles.barValue, { color: colors.secondaryText }]}>
                {isEmpty ? '' : hours.toFixed(1)}
              </Text>
              <View
                style={[
                  barChartStyles.barFill,
                  {
                    height: barHeight,
                    backgroundColor: isEmpty ? colors.track : colors.breakBlue,
                    borderWidth: isToday && isEmpty ? 1 : 0,
                    borderColor: colors.border + 'CC',
                    borderStyle: 'dashed',
                  },
                ]}
              />
              <Text
                style={[
                  barChartStyles.dayLabel,
                  { color: isToday ? colors.accent : colors.secondaryText },
                  isToday && { fontFamily: FontFamily.bold },
                ]}
              >
                {DAY_LABELS[i]}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const barChartStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: sh(18),
  },
  title: {
    fontSize: ms(13, 0.3),
    fontFamily: FontFamily.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerValue: {
    fontSize: ms(13, 0.3),
    fontFamily: FontFamily.bold,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: sw(6),
    height: BAR_CHART_HEIGHT,
    paddingTop: sh(4),
  },
  col: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    gap: sh(4),
  },
  barValue: {
    fontSize: ms(9, 0.3),
    fontFamily: FontFamily.semiBold,
    minHeight: sh(14),
  },
  barFill: {
    width: '70%',
    borderRadius: ms(4),
  },
  dayLabel: {
    fontSize: ms(9, 0.3),
    fontFamily: FontFamily.medium,
    textTransform: 'uppercase',
  },
});

// ── Insight Row ──────────────────────────────────────────────────────────────

function InsightRow({
  insight,
  onPress,
  isLast,
  colors,
  styles,
}: {
  insight: AIInsight;
  onPress: () => void;
  isLast?: boolean;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const config = CATEGORY_CONFIG[insight.category];
  const catColor = colors[config.colorKey] as string;
  const IconComponent = config.icon;
  const title = resolvedInsightTitle(insight);

  return (
    <TouchableOpacity
      style={[
        styles.insightRow,
        { borderBottomColor: colors.border },
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={[styles.insightIcon, { borderColor: colors.border, backgroundColor: colors.card2, marginTop: sh(2) }]}>
        <IconComponent size={ms(18)} color={catColor} weight="fill" />
      </View>
      <View style={styles.insightMid}>
        <Text style={[styles.insightCat, { color: colors.secondaryText }]}>
          {config.label}
        </Text>
        <Text style={[styles.insightTitle, { color: colors.primaryText }]} numberOfLines={2} maxFontSizeMultiplier={1.25}>
          {title}
        </Text>
        <Text style={[styles.insightPreview, { color: colors.secondaryText }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {insight.description}
        </Text>
      </View>
      <CaretRight size={ms(18)} color={colors.grayDark} weight="bold" />
    </TouchableOpacity>
  );
}

// ── Visual renderers for Bottom Sheet ────────────────────────────────────────

function ReadinessBar({ data, colors }: { data: ProgressBarData; colors: ThemeColors }) {
  const score = Math.max(0, Math.min(100, data.value));
  const barColor = score >= 80 ? colors.green : score >= 50 ? colors.orange : colors.red;
  return (
    <View style={{ marginTop: sh(8) }}>
      <View style={{ height: sh(6), backgroundColor: colors.track, borderRadius: 3, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${score}%`, backgroundColor: barColor, borderRadius: 3 }} />
      </View>
      <Text style={{ ...Typography.captionSmall, color: barColor, marginTop: sh(4) }}>{data.label}</Text>
    </View>
  );
}

function ModalBarChart({ data, colors }: { data: BarChartData; colors: ThemeColors }) {
  const values = data.values.length === 7 ? data.values : [0, 0, 0, 0, 0, 0, 0];
  const labels = data.labels.length === 7 ? data.labels : [...DAY_LABELS];
  const maxVal = Math.max(...values.map((v) => Number(v) || 0), 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: sh(48), marginTop: sh(8), gap: sw(4) }}>
      {values.map((val, i) => {
        const numVal = Number(val) || 0;
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: '70%', height: numVal > 0 ? (numVal / maxVal) * sh(32) : sh(2), backgroundColor: numVal > 0 ? colors.breakBlue : colors.track, borderRadius: 2, minHeight: sh(2) }} />
            <Text style={{ ...Typography.captionSmall, fontSize: ms(9, 0.3), color: colors.secondaryText, marginTop: sh(4) }}>{labels[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const STAT_COLOR_MAP: Record<string, keyof ThemeColors> = { green: 'green', orange: 'orange', red: 'red', purple: 'purple', default: 'secondaryText' };

function StatRow({ data, colors }: { data: StatRowData; colors: ThemeColors }) {
  if (!data.stats || data.stats.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', gap: sw(8), marginTop: sh(8) }}>
      {data.stats.map((stat, i) => {
        const statColor = colors[STAT_COLOR_MAP[stat.color] ?? 'secondaryText'] as string;
        return (
          <View key={i} style={{ backgroundColor: statColor + '14', borderRadius: BorderRadius.sm, paddingVertical: sh(6), paddingHorizontal: sw(10), alignItems: 'center', flex: 1 }}>
            <Text style={{ ...Typography.bodyLead, color: statColor }}>{stat.value}</Text>
            <Text style={{ ...Typography.captionSmall, color: colors.secondaryText, marginTop: sh(2) }}>{stat.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function InsightVisualRenderer({ visual, colors }: { visual: InsightVisual; colors: ThemeColors }) {
  if (!visual || visual.type === 'none' || !visual.data) return null;
  try {
    switch (visual.type) {
      case 'progress_bar': {
        const d = visual.data as ProgressBarData;
        return typeof d.value === 'number' ? <ReadinessBar data={d} colors={colors} /> : null;
      }
      case 'bar_chart': {
        const d = visual.data as BarChartData;
        return Array.isArray(d.values) ? <ModalBarChart data={d} colors={colors} /> : null;
      }
      case 'stat_row': {
        const d = visual.data as StatRowData;
        return Array.isArray(d.stats) ? <StatRow data={d} colors={colors} /> : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

// ── Insight Detail Bottom Sheet Content ──────────────────────────────────────

function InsightDetailContent({
  insight,
  colors,
  onAction,
}: {
  insight: AIInsight;
  colors: ThemeColors;
  onAction: (action: AIInsight['action']) => void;
}) {
  const config = CATEGORY_CONFIG[insight.category];
  const catColor = colors[config.colorKey] as string;
  const IconComponent = config.icon;
  const modalTitle = resolvedInsightTitle(insight);

  // Resolve action config — supports new action_key format and old target/label format
  const actionConfig = useMemo(() => {
    if (!insight.action) return null;
    const act = insight.action as unknown as Record<string, unknown>;
    // New format: action_key
    if (act.action_key && ACTION_KEY_MAP[act.action_key as ActionKey]) {
      return ACTION_KEY_MAP[act.action_key as ActionKey];
    }
    // Old format fallback: target + label
    if (act.target && act.label) {
      const targetMap: Record<string, ActionKey> = {
        subject: 'open_subject',
        chapter: 'study_chapter',
        flashcards: 'review_weak_cards',
      };
      const key = targetMap[act.target as string];
      if (key) return { ...ACTION_KEY_MAP[key], label: act.label as string };
    }
    return null;
  }, [insight.action]);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      bounces={false}
      style={{ maxHeight: sh(500) }}
    >
      {/* Header */}
      <View style={modalStyles.header}>
        <View style={[modalStyles.icon, { backgroundColor: catColor + '1F' }]}>
          <IconComponent size={ms(20)} color={catColor} weight="fill" />
        </View>
        <Text style={[modalStyles.title, { color: colors.primaryText }]}>
          {modalTitle}
        </Text>
      </View>

      {/* Description */}
      <Text style={[modalStyles.description, { color: colors.secondaryText }]}>
        {insight.description}
      </Text>

      {/* Visual */}
      {insight.visual && <InsightVisualRenderer visual={insight.visual} colors={colors} />}

      <View style={[modalStyles.aiNote, { borderColor: colors.border, backgroundColor: colors.card2 }]}>
        <Info size={ms(14)} color={colors.secondaryText} weight="regular" />
        <Text style={[modalStyles.aiNoteText, { color: colors.secondaryText }]}>
          AI-generated suggestion from your signals — not marking scheme advice and may be imperfect. Use your judgement.
        </Text>
      </View>

      {/* CTA */}
      {insight.action && actionConfig && (
        <TouchableOpacity
          style={[modalStyles.cta, { backgroundColor: colors.purple }]}
          activeOpacity={0.7}
          onPress={() => onAction(insight.action)}
        >
          <Text style={[Typography.button, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
            {actionConfig.label}
          </Text>
        </TouchableOpacity>
      )}

      <View style={{ height: sh(8) }} />
    </ScrollView>
  );
}

const modalStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(12),
    marginBottom: sh(16),
  },
  icon: {
    width: ms(40),
    height: ms(40),
    borderRadius: ms(10),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...Typography.h3,
    flex: 1,
    lineHeight: ms(24, 0.3),
  },
  description: {
    ...Typography.bodySmall,
    lineHeight: ms(23, 0.3),
    marginBottom: sh(20),
  },
  // Matches refreshBtn / Generate primary actions (pill, padding, typography on children)
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: sw(8),
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.full,
    alignSelf: 'stretch',
    marginTop: sh(14),
  },
  aiNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: sw(10),
    paddingVertical: sh(10),
    paddingHorizontal: sw(12),
    borderRadius: BorderRadius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: sh(14),
    marginBottom: sh(8),
  },
  aiNoteText: {
    ...Typography.captionSmall,
    flex: 1,
    lineHeight: ms(18, 0.3),
  },
});

function PatternClusterDetailContent({
  router,
  cluster,
  colors,
  subjectLabel,
  onDismiss,
}: {
  router: Router;
  cluster: ConceptClusterPattern;
  colors: ThemeColors;
  subjectLabel: string;
  onDismiss: () => void;
}) {
  const chapterLines = cluster.chapter_name_hints.filter(Boolean);
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      bounces={false}
      style={{ maxHeight: sh(520) }}
    >
      <View style={modalStyles.header}>
        <View style={[modalStyles.icon, { backgroundColor: colors.purpleDim }]}>
          <GitMerge size={ms(20)} color={colors.purple} weight="bold" />
        </View>
        <Text style={[modalStyles.title, { color: colors.primaryText }]}>{cluster.label}</Text>
      </View>
      <Text style={[modalStyles.description, { color: colors.secondaryText }]}>
        {cluster.evidence}
      </Text>
      <Text style={[Typography.overline, { color: colors.secondaryText, marginBottom: sh(6), letterSpacing: 0.85 }]}>
        {subjectLabel.toUpperCase()}
      </Text>
      {chapterLines.length > 0 ? (
        <View style={{ gap: sh(6), marginBottom: sh(16) }}>
          {chapterLines.map((line, i) => (
            <Text key={`${cluster.id}-ch-${i}`} style={[Typography.captionSmall, { color: colors.secondaryText }]}>
              · {line}
            </Text>
          ))}
        </View>
      ) : null}
      <TouchableOpacity
        style={[modalStyles.cta, { backgroundColor: colors.purple }]}
        activeOpacity={0.7}
        onPress={() => {
          onDismiss();
          router.push({
            pathname: '/(tabs)/(home)/study-flashcards',
            params: {
              subjectId: cluster.subject_id,
              focusIds: cluster.flashcard_ids.join(','),
            },
          } as any);
        }}
      >
        <Text style={[Typography.button, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
          Study these cards
        </Text>
      </TouchableOpacity>
      <View style={[modalStyles.aiNote, { borderColor: colors.border, backgroundColor: colors.card2 }]}>
        <Info size={ms(14)} color={colors.secondaryText} weight="regular" />
        <Text style={[modalStyles.aiNoteText, { color: colors.secondaryText }]}>
          AI-detected pattern — check your cards if something looks off.
        </Text>
      </View>
      <View style={{ height: sh(8) }} />
    </ScrollView>
  );
}

function PatternPaperDetailContent({
  router,
  theme,
  colors,
  onDismiss,
}: {
  router: Router;
  theme: PaperWeakThemePattern;
  colors: ThemeColors;
  onDismiss: () => void;
}) {
  const cfg = ACTION_KEY_MAP[theme.action_key as ActionKey];
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      bounces={false}
      style={{ maxHeight: sh(520) }}
    >
      <View style={modalStyles.header}>
        <View style={[modalStyles.icon, { backgroundColor: colors.orangeDim }]}>
          <Newspaper size={ms(20)} color={colors.orange} weight="bold" />
        </View>
        <Text style={[modalStyles.title, { color: colors.primaryText }]}>{theme.theme}</Text>
      </View>
      <Text style={[modalStyles.description, { color: colors.secondaryText }]}>{theme.evidence}</Text>
      {cfg && (
        <TouchableOpacity
          style={[modalStyles.cta, { backgroundColor: colors.purple }]}
          activeOpacity={0.7}
          onPress={() => {
            onDismiss();
            navigateInsightDestination(router, theme.action_key as ActionKey, theme.primary_subject_id);
          }}
        >
          <Text style={[Typography.button, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
            {cfg.label}
          </Text>
        </TouchableOpacity>
      )}
      <View style={[modalStyles.aiNote, { borderColor: colors.border, backgroundColor: colors.card2 }]}>
        <Info size={ms(14)} color={colors.secondaryText} weight="regular" />
        <Text style={[modalStyles.aiNoteText, { color: colors.secondaryText }]}>
          Based on your flagged chapters & paper notes — not examiner feedback.
        </Text>
      </View>
      <View style={{ height: sh(8) }} />
    </ScrollView>
  );
}

// ── Dashboard data computation ───────────────────────────────────────────────

interface DashboardData {
  readonly dayHours: readonly number[];
  readonly todayIndex: number;
}

function computeDashboardData(
  subjects: readonly { id: string; name: string; color_index?: number | null; custom_color?: string | null }[],
): DashboardData {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=Sun
  const todayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Mon=0

  const monday = new Date(now);
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  monday.setDate(now.getDate() - mondayOffset);
  monday.setHours(0, 0, 0, 0);

  const weekDayHours: number[] = [0, 0, 0, 0, 0, 0, 0];

  for (const subject of subjects) {
    const timers = cacheGet<TimerSession[]>(`timerSessions:${subject.id}`)?.data ?? [];
    for (const t of timers) {
      const sessionDate = new Date(t.started_at);
      if (sessionDate >= monday) {
        const day = sessionDate.getDay();
        const idx = day === 0 ? 6 : day - 1;
        const hours = t.duration_seconds / 3600;
        weekDayHours[idx] += hours;
      }
    }
  }

  return {
    dayHours: weekDayHours,
    todayIndex,
  };
}

/** Shared navigation resolver for checklist + pattern miners */
function navigateInsightDestination(
  router: Router,
  actionKey: ActionKey | undefined,
  subjectId: string | null,
): void {
  if (!actionKey) return;
  const config = ACTION_KEY_MAP[actionKey];
  if (!config) return;

  switch (config.route) {
    case 'study-flashcards':
    case 'study-learn':
    case 'study-match':
      if (subjectId) {
        router.push({
          pathname: `/(tabs)/(home)/${config.route}`,
          params: { subjectId },
        } as any);
      }
      break;
    case 'subject':
      if (subjectId) router.push(`/(tabs)/(home)/subject/${subjectId}`);
      break;
    case 'todays-plan':
      router.push('/(tabs)/(home)/todays-plan');
      break;
    case 'timer':
      router.push('/(tabs)/(timer)');
      break;
    case 'home':
      router.back();
      break;
  }
}

// ── Main screen ──────────────────────────────────────────────────────────────

export default function AIInsightsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();
  const { insights: rawInsights, patterns, loading, generating, error, generate } = useAIInsights();
  const { isPro, canGenerate: hasCredits, hasInsights: hasInsightsEntitlement } = useSubscription();
  const { subjects } = useSubjects();
  const { bootData } = useBoot();

  const [selectedInsight, setSelectedInsight] = useState<AIInsight | null>(null);
  const [pickedCluster, setPickedCluster] = useState<ConceptClusterPattern | null>(null);
  const [pickedPaperTheme, setPickedPaperTheme] = useState<PaperWeakThemePattern | null>(null);
  const [loadingMsgIndex, setLoadingMsgIndex] = useState(0);

  // Rotate loading messages while generating
  useEffect(() => {
    if (!generating) { setLoadingMsgIndex(0); return; }
    const id = setInterval(() => {
      setLoadingMsgIndex((prev) => (prev + 1) % INSIGHT_LOADING_MESSAGES.length);
    }, 2500);
    return () => clearInterval(id);
  }, [generating]);

  // Sparkle pulse animation
  const sparkleOpacity = useSharedValue(0.3);
  useEffect(() => {
    if (!generating) { sparkleOpacity.value = 0.3; return; }
    sparkleOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 800 }),
        withTiming(0.3, { duration: 800 }),
      ),
      -1,
      false,
    );
    return () => { sparkleOpacity.value = 0.3; };
  }, [generating, sparkleOpacity]);
  const sparkleStyle = useAnimatedStyle(() => ({ opacity: sparkleOpacity.value }));

  const insights = rawInsights ?? [];
  const sortedInsights = useMemo(
    () => [...insights].sort((a, b) => a.priority - b.priority),
    [insights],
  );
  const isEmpty = !loading && !generating && sortedInsights.length === 0;
  // Generating requires the Recall+ entitlement (free users can't generate
  // even if they have credits — insights are a paid feature). Pro users bypass
  // this; the server enforces the weekly cap.
  const canGenerate = isPro || (hasInsightsEntitlement && hasCredits);

  const dashboard = useMemo(() => computeDashboardData(subjects), [subjects, bootData]);

  const subjectNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of subjects) m.set(s.id, s.name);
    return m;
  }, [subjects]);

  const handleInsightPress = useCallback((insight: AIInsight) => {
    setSelectedInsight(insight);
  }, []);

  const handleCloseSheet = useCallback(() => {
    setSelectedInsight(null);
  }, []);

  const handleClosePatternSheet = useCallback(() => {
    setPickedCluster(null);
    setPickedPaperTheme(null);
  }, []);

  const handleAction = useCallback((action: AIInsight['action']) => {
    if (!action) return;
    const act = action as unknown as Record<string, unknown>;

    // Resolve action_key — new format or old format fallback
    let actionKey: ActionKey | undefined;
    if (act.action_key) {
      actionKey = act.action_key as ActionKey;
    } else if (act.target) {
      const targetMap: Record<string, ActionKey> = {
        subject: 'open_subject',
        chapter: 'study_chapter',
        flashcards: 'review_weak_cards',
      };
      actionKey = targetMap[act.target as string];
    }

    const config = actionKey ? ACTION_KEY_MAP[actionKey] : undefined;
    if (!config) return;

    // Resolve subject_id from new or old format
    const subjectId = (act.subject_id as string)
      ?? (act.params as Record<string, string> | undefined)?.subject_id
      ?? null;

    setSelectedInsight(null);

    navigateInsightDestination(router, actionKey, subjectId);
  }, [router]);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.offWhite }]}>
      {/* Header — same row pattern as insights-dashboard / credits */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
          style={styles.backButton}
        >
          <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Insights
        </Text>
        <View style={styles.backButton} />
      </View>

      {generating ? (
        <View
          style={[
            styles.generatingContainer,
            {
              paddingBottom: Math.max(insets.bottom, Spacing.sm),
              // Optical center toward full-screen midpoint (flex-only center sits below notch + header axis)
              transform: [{ translateY: -(insets.top * 0.35 + ms(30)) }],
            },
          ]}
        >
          <Animated.View style={sparkleStyle}>
            <Sparkle size={ms(48)} color={colors.purple} weight="fill" />
          </Animated.View>
          <Text style={[styles.generatingTitle, { color: colors.primaryText }]}>
            Shaping your insights
          </Text>
          <Text style={[styles.generatingSubtitle, { color: colors.secondaryText }]}>
            {INSIGHT_LOADING_MESSAGES[loadingMsgIndex]}
          </Text>
        </View>
      ) : loading ? (
        <View style={{ flex: 1, paddingHorizontal: sw(16), paddingTop: sh(16) }}>
          <SkeletonBox width="100%" height={ms(152)} borderRadius={BorderRadius.lg} style={{ marginBottom: sh(14) }} />
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBox key={i} width="100%" height={ms(92)} borderRadius={BorderRadius.md} style={{ marginBottom: sh(10) }} />
          ))}
        </View>
      ) : isEmpty ? (
        <View style={styles.emptyContainer}>
          <Sparkle size={ms(56)} color={colors.purple} weight="fill" />
          <Text style={styles.emptyTitle}>Ready when you are</Text>
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : (
            <Text style={styles.emptySubtitle}>
              Add subjects with flashcards or past papers, then tap generate — judgement-free pointers built from how you
              actually study.
            </Text>
          )}
          <TouchableOpacity
            style={[styles.refreshBtn, { backgroundColor: colors.purple }, !canGenerate && { opacity: 0.4 }]}
            activeOpacity={0.7}
            onPress={generate}
            disabled={!canGenerate || generating}
          >
            <ArrowsClockwise size={ms(18)} color="#FFFFFF" />
            <Text style={[Typography.button, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
              {isPro ? 'Generate insights' : 'Generate insights (2 credits)'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          onScroll={handleScroll}
          scrollEventThrottle={16}
        >
          {/* ── Error banner (when regeneration fails but cached insights exist) ── */}
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.visualsSection}>
            <View style={[styles.visualCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <WeeklyBarChart
                dayHours={dashboard.dayHours}
                todayIndex={dashboard.todayIndex}
                colors={colors}
              />
            </View>
          </View>

          <PatternMiningSection
            patterns={patterns}
            colors={colors}
            styles={styles}
            subjectNameById={subjectNameById}
            onOpenCluster={(c) => {
              setPickedPaperTheme(null);
              setPickedCluster(c);
            }}
            onOpenPaper={(t) => {
              setPickedCluster(null);
              setPickedPaperTheme(t);
            }}
          />

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>
              What to do next
            </Text>
          </View>

          <View style={styles.insightsList}>
            <View style={[styles.insightsRail, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {sortedInsights.map((insight, idx) => (
              <InsightRow
                key={insight.id}
                insight={insight}
                isLast={idx === sortedInsights.length - 1}
                onPress={() => handleInsightPress(insight)}
                colors={colors}
                styles={styles}
              />
            ))}
            </View>
          </View>

          <View style={styles.refreshSection}>
            <TouchableOpacity
              style={[styles.refreshBtn, { backgroundColor: colors.purple }, (!canGenerate || generating) && { opacity: 0.4 }]}
              activeOpacity={0.7}
              onPress={generate}
              disabled={!canGenerate || generating}
            >
              <ArrowsClockwise size={ms(18)} color="#FFFFFF" />
              <Text style={[Typography.button, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
                {isPro
                  ? 'Refresh insights'
                  : canGenerate
                    ? 'Refresh insights (2 credits)'
                    : 'No credits remaining'}
              </Text>
            </TouchableOpacity>
            {!isPro && !canGenerate && (
              <TouchableOpacity onPress={() => router.push('/(tabs)/settings/credits')} activeOpacity={0.7}>
                <Text style={[styles.refreshNote, { color: colors.purple }]} maxFontSizeMultiplier={1.3}>
                  Get Recall+
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ height: Math.max(bottomInset + sh(40), sh(112)) }} />
        </ScrollView>
      )}

      {/* ── Insight Detail Bottom Sheet ── */}
      <BottomSheet
        visible={selectedInsight !== null}
        onClose={handleCloseSheet}
      >
        {selectedInsight && (
          <InsightDetailContent insight={selectedInsight} colors={colors} onAction={handleAction} />
        )}
      </BottomSheet>

      <BottomSheet
        visible={pickedCluster !== null || pickedPaperTheme !== null}
        onClose={handleClosePatternSheet}
      >
        {pickedCluster && (
          <PatternClusterDetailContent
            router={router}
            cluster={pickedCluster}
            colors={colors}
            subjectLabel={
              subjectNameById.get(pickedCluster.subject_id)?.trim()
              ?? pickedCluster.subject_name_hint
            }
            onDismiss={handleClosePatternSheet}
          />
        )}
        {pickedPaperTheme && (
          <PatternPaperDetailContent
            router={router}
            theme={pickedPaperTheme}
            colors={colors}
            onDismiss={handleClosePatternSheet}
          />
        )}
      </BottomSheet>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },

    // ── Header — matches insights-dashboard / credits ──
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

    scroll: { flex: 1 },
    scrollContent: {},

    // ── Visuals Section ──
    visualsSection: {
      paddingHorizontal: Spacing.mld,
      paddingTop: sh(14),
      gap: sh(16),
    },
    visualCard: {
      borderRadius: BorderRadius.lg,
      padding: Spacing.md + Spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
    },

    // ── Section Header ──
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingHorizontal: Spacing.mld,
      paddingTop: Spacing.mld + Spacing.xs,
      paddingBottom: Spacing.smd,
    },
    sectionTitle: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.semiBold,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },

    patternSectionOuter: {
      paddingHorizontal: Spacing.mld,
      gap: sh(14),
      paddingBottom: Spacing.sm,
      paddingTop: sh(8),
    },
    patternBlockHeader: {
      gap: sh(5),
    },
    patternSectionSubtitle: {
      ...Typography.captionSmall,
      opacity: 0.95,
      lineHeight: ms(17, 0.3),
    },
    patternGroupCard: {
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      borderWidth: StyleSheet.hairlineWidth,
      gap: sh(12),
    },
    patternGroupLabel: {
      fontSize: ms(11, 0.3),
      fontFamily: FontFamily.bold,
      letterSpacing: 0.72,
      textTransform: 'uppercase',
    },
    patternEmptyLine: {
      ...Typography.captionSmall,
      lineHeight: ms(17, 0.3),
    },
    patternRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: sw(11),
      paddingVertical: sh(6),
    },
    patternIconBadge: {
      width: ms(36),
      height: ms(36),
      borderRadius: BorderRadius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    patternRowMid: {
      flex: 1,
      minWidth: 0,
      gap: sh(4),
    },
    patternRowTitle: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.semiBold,
      lineHeight: ms(20, 0.3),
    },
    patternRowMeta: {
      ...Typography.captionSmall,
      lineHeight: ms(16, 0.3),
    },
    patternPaperPillWrap: {
      marginTop: sh(6),
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: sw(8),
    },
    patternPaperPill: {
      paddingHorizontal: sw(10),
      paddingVertical: sh(5),
      borderRadius: BorderRadius.full,
    },
    patternPaperPillText: {
      fontSize: ms(11, 0.3),
      fontFamily: FontFamily.semiBold,
    },

    // ── Insights list ──
    insightsList: {
      paddingHorizontal: Spacing.mld,
    },
    insightsRail: {
      borderRadius: BorderRadius.lg,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
    },

    // ── Insight row (title only — full rationale in sheet) ──
    insightRow: {
      paddingVertical: sh(14),
      paddingHorizontal: sw(14),
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: sw(12),
    },
    insightIcon: {
      width: ms(36),
      height: ms(36),
      borderRadius: ms(10),
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    insightMid: {
      flex: 1,
      minWidth: 0,
      gap: sh(5),
    },
    insightPreview: {
      ...Typography.captionSmall,
      lineHeight: ms(17, 0.3),
      marginTop: sh(4),
      opacity: 0.92,
    },
    insightCat: {
      fontSize: ms(10, 0.3),
      fontFamily: FontFamily.bold,
      textTransform: 'uppercase',
      letterSpacing: 0.85,
    },
    insightTitle: {
      fontSize: ms(15, 0.3),
      fontFamily: FontFamily.semiBold,
      lineHeight: ms(21, 0.3),
    },

    // ── Refresh Section ──
    refreshSection: {
      paddingHorizontal: Spacing.mld,
      paddingTop: Spacing.lg,
      alignItems: 'center',
      gap: sh(8),
    },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: sw(8),
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.full,
      alignSelf: 'stretch',
    },
    refreshNote: {
      fontSize: ms(12, 0.3),
      fontFamily: FontFamily.medium,
    },

    // ── Generating State ──
    generatingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.md,
      paddingHorizontal: Spacing.xl,
    },
    generatingTitle: {
      ...Typography.h3,
      textAlign: 'center',
    },
    generatingSubtitle: {
      ...Typography.bodySmall,
      textAlign: 'center',
    },

    // ── Empty State ──
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.xl,
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginTop: sh(16),
      marginBottom: sh(8),
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      lineHeight: ms(20, 0.3),
      marginBottom: sh(24),
    },
    errorBanner: {
      backgroundColor: colors.orangeDim,
      borderRadius: BorderRadius.md,
      paddingVertical: sh(12),
      paddingHorizontal: sw(16),
      marginHorizontal: sw(16),
      marginBottom: sh(12),
    },
    errorBannerText: {
      ...Typography.bodySmall,
      color: colors.orange,
      textAlign: 'center',
      lineHeight: ms(20, 0.3),
    },
  });
