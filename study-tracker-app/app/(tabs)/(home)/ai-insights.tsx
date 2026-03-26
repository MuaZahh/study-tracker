import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import type { IconProps } from 'phosphor-react-native';
import {
  CaretLeft, CaretRight, ArrowsClockwise, Sparkle,
  Exam, ChartLineUp, Target, Lightbulb, Trophy,
} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAIInsights } from '@/src/lib/useAIInsights';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useBoot } from '@/src/lib/BootContext';
import { cacheGet } from '@/src/lib/dataCache';
import { supabase } from '@/src/lib/supabase';
import { SecureStorage } from '@/src/lib/secureStorage';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, FontFamily, ThemeColors, Spacing, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms, SCREEN_WIDTH } from '@/src/constants/responsive';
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
import type { TimerSession, Flashcard, PastPaper } from '@/src/types/database';

// ── Constants ────────────────────────────────────────────────────────────────

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const DEFAULT_WEEKLY_GOAL_HOURS = 10;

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

// ── Helper: get category color from insight ──────────────────────────────────

function getCategoryColor(insight: AIInsight, colors: ThemeColors): string {
  const config = CATEGORY_CONFIG[insight.category];
  return colors[config.colorKey] as string;
}

// ── Helper: get icon bg style class ──────────────────────────────────────────

function getIconBgColor(insight: AIInsight, colors: ThemeColors): string {
  const catColor = getCategoryColor(insight, colors);
  return catColor + '1F'; // ~12% opacity
}

// ── Triple Score Rings (SVG) ─────────────────────────────────────────────────

const RING_SIZE = ms(180);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_STROKE = ms(7);

interface RingConfig {
  readonly radius: number;
  readonly color: string;
  readonly percent: number;
}

function TripleRings({
  rings,
  centerScore,
  colors,
}: {
  rings: readonly [RingConfig, RingConfig, RingConfig];
  centerScore: number;
  colors: ThemeColors;
}) {
  return (
    <View style={{ width: RING_SIZE, height: RING_SIZE }}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        {rings.map((ring, i) => {
          const circ = 2 * Math.PI * ring.radius;
          const clamped = Math.max(0, Math.min(100, ring.percent));
          const offset = circ * (1 - clamped / 100);
          return (
            <React.Fragment key={i}>
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={ring.radius}
                fill="none"
                stroke={colors.track}
                strokeWidth={RING_STROKE}
              />
              {clamped > 0 && (
                <SvgCircle
                  cx={RING_CX}
                  cy={RING_CY}
                  r={ring.radius}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={RING_STROKE}
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  rotation={-90}
                  origin={`${RING_CX}, ${RING_CY}`}
                />
              )}
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={tripleRingStyles.centerOverlay}>
        <Text style={[tripleRingStyles.centerScore, { color: colors.primaryText }]}>
          {Math.round(centerScore)}
        </Text>
        <Text style={[tripleRingStyles.centerLabel, { color: colors.secondaryText }]}>
          Readiness
        </Text>
      </View>
    </View>
  );
}

const tripleRingStyles = StyleSheet.create({
  centerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerScore: {
    fontSize: ms(40, 0.3),
    fontFamily: FontFamily.extraBold,
    letterSpacing: -1,
    lineHeight: ms(48, 0.3),
  },
  centerLabel: {
    fontSize: ms(11, 0.3),
    fontFamily: FontFamily.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: sh(4),
  },
});

// ── Ring Legend Row ───────────────────────────────────────────────────────────

function RingLegend({
  dotColor,
  label,
  value,
  valueColor,
  colors,
}: {
  dotColor: string;
  label: string;
  value: string;
  valueColor: string;
  colors: ThemeColors;
}) {
  return (
    <View style={legendStyles.row}>
      <View style={legendStyles.labelRow}>
        <View style={[legendStyles.dot, { backgroundColor: dotColor }]} />
        <Text style={[legendStyles.label, { color: colors.secondaryText }]} numberOfLines={1}>{label}</Text>
      </View>
      <Text style={[legendStyles.value, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const legendStyles = StyleSheet.create({
  row: {
    flexDirection: 'column',
    gap: sh(1),
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(6),
  },
  dot: {
    width: ms(7),
    height: ms(7),
    borderRadius: ms(4),
  },
  label: {
    fontSize: ms(11, 0.3),
    fontFamily: FontFamily.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontSize: ms(18, 0.3),
    fontFamily: FontFamily.bold,
    letterSpacing: -0.5,
  },
});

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
          Weekly Study Hours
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
                    backgroundColor: isEmpty ? colors.card2 : colors.purple,
                    borderWidth: isToday && isEmpty ? 1 : 0,
                    borderColor: colors.purple + '66',
                    borderStyle: 'dashed',
                  },
                ]}
              />
              <Text
                style={[
                  barChartStyles.dayLabel,
                  { color: isToday ? colors.purple : colors.secondaryText },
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

// ── Subject Time Breakdown ───────────────────────────────────────────────────

interface SubjectHours {
  readonly name: string;
  readonly hours: number;
  readonly accentColor: string;
}

function SubjectBreakdown({
  subjects,
  colors,
}: {
  subjects: readonly SubjectHours[];
  colors: ThemeColors;
}) {
  const maxHours = Math.max(...subjects.map((s) => s.hours), 0.1);

  return (
    <View>
      <View style={subjectStyles.header}>
        <Text style={[subjectStyles.title, { color: colors.secondaryText }]}>
          Subject Breakdown
        </Text>
        <Text style={[subjectStyles.headerValue, { color: colors.primaryText }]}>
          This week
        </Text>
      </View>
      <View style={subjectStyles.list}>
        {subjects.map((subj) => {
          const pct = maxHours > 0 ? (subj.hours / maxHours) * 100 : 0;
          return (
            <View key={subj.name} style={subjectStyles.row}>
              <View style={[subjectStyles.dot, { backgroundColor: subj.accentColor }]} />
              <Text
                style={[subjectStyles.name, { color: colors.secondaryText }]}
                numberOfLines={1}
              >
                {subj.name}
              </Text>
              <View style={[subjectStyles.track, { backgroundColor: colors.card2 }]}>
                <View
                  style={[
                    subjectStyles.fill,
                    { width: `${pct}%`, backgroundColor: subj.accentColor },
                  ]}
                />
              </View>
              <Text
                style={[
                  subjectStyles.hrs,
                  { color: subj.hours > 0 ? subj.accentColor : colors.secondaryText },
                ]}
              >
                {subj.hours.toFixed(1)}h
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const subjectStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: sh(14),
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
  list: {
    gap: sh(10),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(10),
  },
  dot: {
    width: ms(8),
    height: ms(8),
    borderRadius: ms(4),
  },
  name: {
    fontSize: ms(13, 0.3),
    fontFamily: FontFamily.medium,
    width: sw(110),
  },
  track: {
    flex: 1,
    height: sh(6),
    borderRadius: ms(3),
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: ms(3),
  },
  hrs: {
    fontSize: ms(12, 0.3),
    fontFamily: FontFamily.semiBold,
    width: sw(36),
    textAlign: 'right',
  },
});

// ── Activity Heatmap ─────────────────────────────────────────────────────────

function ActivityHeatmap({
  dayHours,
  todayIndex,
  colors,
}: {
  dayHours: readonly number[];
  todayIndex: number;
  colors: ThemeColors;
}) {
  const maxHours = Math.max(...dayHours, 0.1);

  function getSquareColor(hours: number): string {
    if (hours <= 0) return colors.card2;
    const ratio = hours / maxHours;
    if (ratio < 0.25) return colors.purple + '2E'; // ~18%
    if (ratio < 0.5) return colors.purple + '59';  // ~35%
    if (ratio < 0.75) return colors.purple + '8C'; // ~55%
    return colors.purple + 'C7'; // ~78%
  }

  return (
    <View>
      <Text style={[heatmapStyles.title, { color: colors.secondaryText }]}>
        7-Day Activity
      </Text>
      <View style={heatmapStyles.days}>
        {dayHours.map((hours, i) => {
          const isToday = i === todayIndex;
          return (
            <View key={i} style={heatmapStyles.day}>
              <View
                style={[
                  heatmapStyles.square,
                  { backgroundColor: getSquareColor(hours) },
                  isToday && { borderWidth: 1.5, borderColor: colors.purple },
                ]}
              />
              <Text
                style={[
                  heatmapStyles.dayLabel,
                  { color: isToday ? colors.purple : colors.secondaryText },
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

const heatmapStyles = StyleSheet.create({
  title: {
    fontSize: ms(11, 0.3),
    fontFamily: FontFamily.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: sh(12),
  },
  days: {
    flexDirection: 'row',
    gap: sw(8),
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: sh(5),
  },
  square: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: ms(7),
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
  colors,
  styles,
}: {
  insight: AIInsight;
  onPress: () => void;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const config = CATEGORY_CONFIG[insight.category];
  const catColor = colors[config.colorKey] as string;
  const IconComponent = config.icon;

  return (
    <TouchableOpacity
      style={[styles.insightRow, { backgroundColor: colors.card }]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={[styles.insightIcon, { backgroundColor: catColor + '1F' }]}>
        <IconComponent size={ms(18)} color={catColor} weight="fill" />
      </View>
      <View style={styles.insightMid}>
        <Text style={[styles.insightTitle, { color: colors.primaryText }]} numberOfLines={1}>
          {insight.title}
        </Text>
      </View>
      {insight.highlight && (
        <Text style={[styles.insightNumber, { color: catColor }]}>
          {insight.highlight.value}
        </Text>
      )}
      <View style={styles.insightChevron}>
        <CaretRight size={ms(16)} color={colors.grayDark} weight="bold" />
      </View>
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
            <View style={{ width: '70%', height: numVal > 0 ? (numVal / maxVal) * sh(32) : sh(2), backgroundColor: numVal > 0 ? colors.purple : colors.track, borderRadius: 2, minHeight: sh(2) }} />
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
          {insight.title}
        </Text>
      </View>

      {/* Description */}
      <Text style={[modalStyles.description, { color: colors.secondaryText }]}>
        {insight.description}
      </Text>

      {/* Visual */}
      {insight.visual && <InsightVisualRenderer visual={insight.visual} colors={colors} />}

      {/* CTA */}
      {insight.action && actionConfig && (
        <TouchableOpacity
          style={[modalStyles.cta, { backgroundColor: colors.card2, borderColor: colors.border }]}
          activeOpacity={0.7}
          onPress={() => onAction(insight.action)}
        >
          <Text style={[modalStyles.ctaText, { color: colors.primaryText }]}>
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
  cta: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: sh(14),
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: sh(16),
  },
  ctaText: {
    ...Typography.bodyLead,
  },
});

// ── Dashboard data computation ───────────────────────────────────────────────

interface DashboardData {
  readonly readinessScore: number;
  readonly weeklyGoalHours: number;
  readonly weeklyGoalPct: number;
  readonly masteryPct: number;
  readonly dayHours: readonly number[];
  readonly todayIndex: number;
  readonly subjectHours: readonly SubjectHours[];
}

function computeDashboardData(
  subjects: readonly { id: string; name: string; color_index?: number | null; custom_color?: string | null }[],
  goalHours: number,
): DashboardData {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=Sun
  const todayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Mon=0

  // Get Monday of current week
  const monday = new Date(now);
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  monday.setDate(now.getDate() - mondayOffset);
  monday.setHours(0, 0, 0, 0);

  const weekDayHours: number[] = [0, 0, 0, 0, 0, 0, 0];
  const subjectHoursMap = new Map<string, number>();
  let totalFlashcards = 0;
  let strongFlashcards = 0;
  let totalPaperScore = 0;
  let paperCount = 0;

  for (const subject of subjects) {
    subjectHoursMap.set(subject.id, 0);

    // Timer sessions from cache
    const timers = cacheGet<TimerSession[]>(`timerSessions:${subject.id}`)?.data ?? [];
    for (const t of timers) {
      const sessionDate = new Date(t.started_at);
      if (sessionDate >= monday) {
        const day = sessionDate.getDay();
        const idx = day === 0 ? 6 : day - 1;
        const hours = t.duration_seconds / 3600;
        weekDayHours[idx] += hours;
        subjectHoursMap.set(subject.id, (subjectHoursMap.get(subject.id) ?? 0) + hours);
      }
    }

    // Flashcards from cache
    const flashcards = cacheGet<Flashcard[]>(`flashcards:${subject.id}`)?.data;
    if (flashcards) {
      totalFlashcards += flashcards.length;
      strongFlashcards += flashcards.filter((fc) => fc.confidence === 2).length;
    }

    // Past papers from cache
    const papers = cacheGet<PastPaper[]>(`pastPapers:${subject.id}`)?.data ?? [];
    for (const p of papers) {
      totalPaperScore += p.score;
      paperCount++;
    }
  }

  // Readiness: average past paper score, or flashcard mastery if no papers
  const masteryPct = totalFlashcards > 0
    ? Math.round((strongFlashcards / totalFlashcards) * 100)
    : 0;
  const readinessScore = paperCount > 0
    ? Math.round(totalPaperScore / paperCount)
    : masteryPct;

  // Weekly goal
  const weeklyGoalHours = weekDayHours.reduce((s, h) => s + h, 0);
  const weeklyGoalPct = Math.min(100, Math.round((weeklyGoalHours / goalHours) * 100));

  // Subject hours sorted descending
  const subjectHoursArr: SubjectHours[] = subjects
    .map((s) => ({
      name: s.name,
      hours: subjectHoursMap.get(s.id) ?? 0,
      accentColor: resolveSubjectAccent(s).accent,
    }))
    .sort((a, b) => b.hours - a.hours);

  return {
    readinessScore,
    weeklyGoalHours,
    weeklyGoalPct,
    masteryPct,
    dayHours: weekDayHours,
    todayIndex,
    subjectHours: subjectHoursArr,
  };
}

// ── Main screen ──────────────────────────────────────────────────────────────

export default function AIInsightsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { insights: rawInsights, generatedAt, loading, generating, error, generate } = useAIInsights();
  const { isPro, canGenerate: hasCredits, totalCredits, refreshCredits } = useSubscription();
  const { subjects } = useSubjects();
  const { session } = useAuth();
  const { bootData } = useBoot();

  const [selectedInsight, setSelectedInsight] = useState<AIInsight | null>(null);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(DEFAULT_WEEKLY_GOAL_HOURS);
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

  // Load weekly goal: SecureStorage first (instant), then Supabase in background
  useEffect(() => {
    (async () => {
      try {
        const cached = await SecureStorage.getItem('weekly_goal_hours');
        if (cached) setWeeklyGoalHours(parseInt(cached, 10) || DEFAULT_WEEKLY_GOAL_HOURS);
      } catch (err) {
        if (__DEV__) console.warn('[AIInsights] cached goal read failed:', err);
      }
    })();
    if (!session?.user?.id) return;
    (async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('weekly_goal_hours')
          .eq('id', session.user.id)
          .single();
        if (data?.weekly_goal_hours != null) {
          setWeeklyGoalHours(data.weekly_goal_hours);
          SecureStorage.setItem('weekly_goal_hours', String(data.weekly_goal_hours)).catch(() => {});
        }
      } catch (err) {
        if (__DEV__) console.warn('[AIInsights] goal fetch failed:', err);
      }
    })();
  }, [session?.user?.id]);

  const insights = rawInsights ?? [];
  const sortedInsights = useMemo(
    () => [...insights].sort((a, b) => a.priority - b.priority),
    [insights],
  );
  const isEmpty = !loading && !generating && sortedInsights.length === 0;
  const canGenerate = isPro || hasCredits;

  // Compute dashboard data from cache
  const dashboard = useMemo(() => computeDashboardData(subjects, weeklyGoalHours), [subjects, bootData, weeklyGoalHours]);

  // Updated ago
  const updatedAgo = useMemo(() => {
    if (!generatedAt) return null;
    const diffMs = Date.now() - new Date(generatedAt).getTime();
    const hours = Math.floor(diffMs / 3_600_000);
    if (hours < 1) return 'Updated just now';
    if (hours < 24) return `Updated ${hours}h ago`;
    return `Updated ${Math.floor(hours / 24)}d ago`;
  }, [generatedAt]);

  const handleInsightPress = useCallback((insight: AIInsight) => {
    setSelectedInsight(insight);
  }, []);

  const handleCloseSheet = useCallback(() => {
    setSelectedInsight(null);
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

    const { route } = config;

    switch (route) {
      case 'study-flashcards':
      case 'study-learn':
      case 'study-match':
        if (subjectId) {
          router.push({
            pathname: `/(tabs)/(home)/${route}`,
            params: { subjectId },
          } as any);
        }
        break;
      case 'subject':
        if (subjectId) {
          router.push(`/(tabs)/(home)/subject/${subjectId}`);
        }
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
  }, [router]);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.offWhite }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={12}
          activeOpacity={0.6}
          style={styles.backBtn}
        >
          <CaretLeft size={ms(22)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={[Typography.h2, { color: colors.primaryText }]}>AI Insights</Text>
          {updatedAgo && (
            <Text style={[Typography.captionSmall, { color: colors.secondaryText, marginTop: sh(1) }]}>
              {updatedAgo}
            </Text>
          )}
        </View>
        <View style={{ width: ms(36) }} />
      </View>

      {generating ? (
        <View style={styles.generatingContainer}>
          <View style={[styles.generatingCard, { backgroundColor: colors.card }]}>
            <Animated.View style={sparkleStyle}>
              <Sparkle size={ms(40)} color={colors.purple} weight="fill" />
            </Animated.View>
            <Text style={[styles.generatingTitle, { color: colors.primaryText }]}>
              Generating Insights...
            </Text>
            <Text style={[styles.generatingSubtitle, { color: colors.secondaryText }]}>
              {INSIGHT_LOADING_MESSAGES[loadingMsgIndex]}
            </Text>
            <ActivityIndicator
              size="small"
              color={colors.purple}
              style={styles.generatingSpinner}
            />
          </View>
        </View>
      ) : loading ? (
        <View style={{ flex: 1, paddingHorizontal: sw(16), paddingTop: sh(16) }}>
          <SkeletonBox width="100%" height={ms(180)} borderRadius={BorderRadius.xl} style={{ marginBottom: sh(12) }} />
          <SkeletonBox width="100%" height={ms(120)} borderRadius={BorderRadius.lg} style={{ marginBottom: sh(12) }} />
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBox key={i} width="100%" height={ms(52)} borderRadius={BorderRadius.md} style={{ marginBottom: sh(8) }} />
          ))}
        </View>
      ) : isEmpty ? (
        <View style={styles.emptyContainer}>
          <Sparkle size={ms(56)} color={colors.purple} weight="fill" />
          <Text style={styles.emptyTitle}>No AI Insights Yet</Text>
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : (
            <Text style={styles.emptySubtitle}>
              Add subjects with flashcards or past papers to get personalised insights.
            </Text>
          )}
          <TouchableOpacity
            style={[styles.refreshBtn, !canGenerate && { opacity: 0.4 }]}
            activeOpacity={0.7}
            onPress={generate}
            disabled={!canGenerate || generating}
          >
            <ArrowsClockwise size={ms(18)} color={colors.purple} />
            <Text style={styles.refreshBtnText}>
              {isPro ? 'Generate Insights' : 'Generate Insights (2 credits)'}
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
        >
          {/* ── Error banner (when regeneration fails but cached insights exist) ── */}
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          {/* ── Hero: Triple Rings ── */}
          <View style={[styles.heroCard, { backgroundColor: colors.card }]}>
            <View style={styles.ringRow}>
              <TripleRings
                rings={[
                  { radius: ms(82), color: colors.green, percent: dashboard.readinessScore },
                  { radius: ms(70), color: colors.breakBlue, percent: dashboard.weeklyGoalPct },
                  { radius: ms(58), color: colors.orange, percent: dashboard.masteryPct },
                ]}
                centerScore={dashboard.readinessScore}
                colors={colors}
              />
              <View style={styles.ringStats}>
                <RingLegend
                  dotColor={colors.green}
                  label="Exam Readiness"
                  value={`${dashboard.readinessScore}%`}
                  valueColor={colors.green}
                  colors={colors}
                />
                <RingLegend
                  dotColor={colors.breakBlue}
                  label="Weekly Goal"
                  value={`${dashboard.weeklyGoalHours.toFixed(1)} / ${weeklyGoalHours} hrs`}
                  valueColor={colors.breakBlue}
                  colors={colors}
                />
                <RingLegend
                  dotColor={colors.orange}
                  label="Avg Mastery"
                  value={`${dashboard.masteryPct}%`}
                  valueColor={colors.orange}
                  colors={colors}
                />
              </View>
            </View>
          </View>

          {/* ── Visual Cards Section ── */}
          <View style={styles.visualsSection}>
            {/* Weekly Bar Chart */}
            <View style={[styles.visualCard, { backgroundColor: colors.card }]}>
              <WeeklyBarChart
                dayHours={dashboard.dayHours}
                todayIndex={dashboard.todayIndex}
                colors={colors}
              />
            </View>

            {/* Subject Breakdown */}
            {dashboard.subjectHours.length > 0 && (
              <View style={[styles.visualCard, { backgroundColor: colors.card }]}>
                <SubjectBreakdown subjects={dashboard.subjectHours} colors={colors} />
              </View>
            )}

            {/* Activity Heatmap */}
            <View style={[styles.heatmapCard, { backgroundColor: colors.card }]}>
              <ActivityHeatmap
                dayHours={dashboard.dayHours}
                todayIndex={dashboard.todayIndex}
                colors={colors}
              />
            </View>
          </View>

          {/* ── Insights Section ── */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>
              Insights
            </Text>
            <View style={[styles.sectionCount, { backgroundColor: colors.card }]}>
              <Text style={[styles.sectionCountText, { color: colors.secondaryText }]}>
                {sortedInsights.length} new
              </Text>
            </View>
          </View>

          <View style={styles.insightsList}>
            {sortedInsights.map((insight) => (
              <InsightRow
                key={insight.id}
                insight={insight}
                onPress={() => handleInsightPress(insight)}
                colors={colors}
                styles={styles}
              />
            ))}
          </View>

          {/* ── Refresh Button ── */}
          <View style={styles.refreshSection}>
            <TouchableOpacity
              style={[styles.refreshBtn, (!canGenerate || generating) && { opacity: 0.4 }]}
              activeOpacity={0.7}
              onPress={generate}
              disabled={!canGenerate || generating}
            >
              <ArrowsClockwise size={ms(18)} color="#FFFFFF" />
              <Text style={styles.refreshBtnText}>
                {generating
                  ? 'Generating...'
                  : isPro
                    ? 'Refresh Insights'
                    : canGenerate
                      ? 'Refresh Insights (2 credits)'
                      : 'No credits remaining'}
              </Text>
            </TouchableOpacity>
            {!isPro && !canGenerate && (
              <TouchableOpacity onPress={() => router.push('/(tabs)/settings/credits')} activeOpacity={0.7}>
                <Text style={[styles.refreshNote, { color: colors.purple }]}>
                  Get Recall+
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ height: sh(120) }} />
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
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },

    // ── Header ──
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.mld,
      paddingTop: sh(12),
      paddingBottom: sh(12),
    },
    backBtn: {
      width: ms(36),
      height: ms(36),
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: ms(10),
    },
    headerText: {
      alignItems: 'center',
    },

    scroll: { flex: 1 },
    scrollContent: {},

    // ── Hero Ring Card ──
    heroCard: {
      marginHorizontal: Spacing.mld,
      borderRadius: BorderRadius.xl,
      paddingVertical: Spacing.lg + Spacing.xs,
      paddingHorizontal: Spacing.lg,
      marginTop: sh(8),
    },
    ringRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
    },
    ringStats: {
      flex: 1,
      gap: sh(12),
    },

    // ── Visuals Section ──
    visualsSection: {
      paddingHorizontal: Spacing.mld,
      paddingTop: sh(16),
      gap: sh(16),
    },
    visualCard: {
      borderRadius: BorderRadius.lg,
      padding: Spacing.md + Spacing.xs,
    },
    heatmapCard: {
      borderRadius: BorderRadius.lg,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md + Spacing.xs,
    },

    // ── Section Header ──
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.mld,
      paddingTop: Spacing.mld,
      paddingBottom: Spacing.smd,
    },
    sectionTitle: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.semiBold,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    sectionCount: {
      paddingVertical: sh(2),
      paddingHorizontal: sw(10),
      borderRadius: ms(10),
    },
    sectionCountText: {
      fontSize: ms(11, 0.3),
      fontFamily: FontFamily.medium,
    },

    // ── Insights List ──
    insightsList: {
      paddingHorizontal: Spacing.mld,
      gap: sh(6),
    },

    // ── Insight Row ──
    insightRow: {
      borderRadius: BorderRadius.md,
      paddingVertical: sh(14),
      paddingHorizontal: sw(16),
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
    },
    insightIcon: {
      width: ms(36),
      height: ms(36),
      borderRadius: ms(9),
      alignItems: 'center',
      justifyContent: 'center',
    },
    insightMid: {
      flex: 1,
      minWidth: 0,
    },
    insightTitle: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.semiBold,
      lineHeight: ms(18, 0.3),
    },
    insightNumber: {
      fontSize: ms(15, 0.3),
      fontFamily: FontFamily.bold,
      marginLeft: sw(4),
    },
    insightChevron: {
      marginLeft: sw(2),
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
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      alignSelf: 'stretch',
    },
    refreshBtnText: {
      ...Typography.button,
      color: '#FFFFFF',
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
      paddingHorizontal: Spacing.xl,
    },
    generatingCard: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.xxl,
      paddingHorizontal: Spacing.xl,
      borderRadius: BorderRadius.xl,
      width: '100%',
      gap: Spacing.sm,
    },
    generatingTitle: {
      ...Typography.h3,
      marginTop: Spacing.sm,
    },
    generatingSubtitle: {
      ...Typography.bodySmall,
      textAlign: 'center',
    },
    generatingSpinner: {
      marginTop: Spacing.md,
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
