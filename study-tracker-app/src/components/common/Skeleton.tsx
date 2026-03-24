import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Spacing, BorderRadius, Shadows, DarkColors } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// ── SkeletonBox ──────────────────────────────────────────────────────────────

interface SkeletonBoxProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function SkeletonBox({
  width,
  height,
  borderRadius = 8,
  style,
}: SkeletonBoxProps) {
  const { colors } = useTheme();
  const opacity = useSharedValue(0.4);

  React.useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.8, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.track,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

// ── SubjectDetailSkeleton ────────────────────────────────────────────────────
// Matches: header (back + title + add button) → tab bar → chapter rows

export function SubjectDetailSkeleton() {
  return (
    <View style={subjectStyles.container}>
      {/* Header row — matches styles.header in subject/[id].tsx */}
      <View style={subjectStyles.header}>
        <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} />
        <SkeletonBox width="55%" height={ms(24)} borderRadius={6} />
        <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={12} />
      </View>

      {/* Tab bar — 3 tabs with icons + labels */}
      <View style={subjectStyles.tabBar}>
        {Array.from({ length: 3 }).map((_, i) => (
          <View key={i} style={subjectStyles.tabItem}>
            <SkeletonBox width={ms(20)} height={ms(20)} borderRadius={4} />
            <SkeletonBox width={sw(48)} height={ms(12)} borderRadius={4} style={subjectStyles.tabLabel} />
          </View>
        ))}
      </View>
      <View style={subjectStyles.tabDivider} />

      {/* Chapter rows — checkbox + text + chevron, matching ChapterItem layout */}
      <View style={subjectStyles.rows}>
        {Array.from({ length: 7 }).map((_, i) => (
          <View key={i} style={subjectStyles.chapterCard}>
            <SkeletonBox width={ms(22, 0.3)} height={ms(22, 0.3)} borderRadius={ms(6, 0.3)} />
            <SkeletonBox
              width={`${55 + (i % 3) * 12}%` as `${number}%`}
              height={ms(15)}
              borderRadius={4}
              style={{ marginLeft: Spacing.sm }}
            />
            <View style={subjectStyles.flex1} />
            <SkeletonBox width={ms(16)} height={ms(16)} borderRadius={4} />
          </View>
        ))}
      </View>
    </View>
  );
}

const subjectStyles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    height: ms(44),
  },
  tabBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.sm,
  },
  tabItem: { alignItems: 'center' },
  tabLabel: { marginTop: 4 },
  flex1: { flex: 1 },
  tabDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  rows: {
    paddingHorizontal: Spacing.md,
    gap: sh(4),
  },
  chapterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: sh(14),
    paddingHorizontal: sw(14),
  },
});

// ── ManageSubjectsSkeleton ───────────────────────────────────────────────────
// Matches: StepProgressBar → header (title + subtitle) → subject list rows

export function ManageSubjectsSkeleton() {
  return (
    <View style={manageStyles.container}>
      {/* Step progress bar — 3 bars with labels */}
      <View style={manageStyles.progressSection}>
        <View style={manageStyles.labelsRow}>
          {['1. Boards', '2. Subjects', '3. Review'].map((_, i) => (
            <View key={i} style={manageStyles.labelWrapper}>
              <SkeletonBox width={sw(60)} height={ms(11)} borderRadius={3} />
            </View>
          ))}
        </View>
        <View style={manageStyles.tracksRow}>
          {Array.from({ length: 3 }).map((_, i) => (
            <View key={i} style={[manageStyles.trackSegment, i < 2 && { marginRight: 4 }]}>
              <SkeletonBox width="100%" height={3} borderRadius={1.5} />
            </View>
          ))}
        </View>
      </View>

      {/* Header */}
      <View style={manageStyles.header}>
        <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} style={{ marginBottom: Spacing.md }} />
        <SkeletonBox width="65%" height={ms(24)} borderRadius={6} />
        <SkeletonBox width="80%" height={ms(14)} borderRadius={4} style={{ marginTop: sh(8) }} />
      </View>

      {/* Subject rows */}
      <View style={manageStyles.list}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={manageStyles.row}>
            <SkeletonBox width={ms(20)} height={ms(20)} borderRadius={ms(6)} />
            <SkeletonBox
              width={`${50 + (i % 4) * 10}%` as `${number}%`}
              height={ms(15)}
              borderRadius={4}
              style={{ marginLeft: sw(12) }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const manageStyles = StyleSheet.create({
  container: { flex: 1 },
  progressSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  labelsRow: {
    flexDirection: 'row',
    marginBottom: Spacing.sm,
  },
  labelWrapper: { flex: 1, alignItems: 'center' },
  tracksRow: { flexDirection: 'row' },
  trackSegment: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  list: {
    paddingHorizontal: Spacing.lg,
    gap: sh(18),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: sh(10),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: DarkColors.accentDim,
  },
});

// ── HomeSkeleton ─────────────────────────────────────────────────────────────
// Matches current layout: Greeting → CalendarStrip → Weekly Analytics → Today's Revisions → AI Insights

const CARD_SIZE = ms(46, 0.3);
const RING_SIZE = ms(120, 0.35);

export function HomeSkeleton() {
  return (
    <View style={homeStyles.container}>
      {/* Greeting header + streak pill */}
      <View style={homeStyles.header}>
        <SkeletonBox width={sw(180)} height={ms(32)} borderRadius={8} />
        <SkeletonBox width={sw(56)} height={ms(32)} borderRadius={BorderRadius.md} />
      </View>

      {/* Calendar strip — 7 rounded square cards */}
      <View style={homeStyles.calendarRow}>
        {Array.from({ length: 7 }).map((_, i) => (
          <View key={i} style={homeStyles.dayColumn}>
            <SkeletonBox width={sw(24)} height={ms(11)} borderRadius={3} />
            <SkeletonBox
              width={CARD_SIZE}
              height={CARD_SIZE}
              borderRadius={BorderRadius.md}
              style={{ marginTop: sh(6) }}
            />
          </View>
        ))}
      </View>

      {/* Weekly Analytics section */}
      <SkeletonBox width={sw(160)} height={ms(24)} borderRadius={6} style={{ marginTop: sh(28), marginBottom: sh(12) }} />
      <View style={homeStyles.analyticsCard}>
        <View style={homeStyles.analyticsRow}>
          {/* Ring placeholder */}
          <SkeletonBox width={RING_SIZE} height={RING_SIZE} borderRadius={RING_SIZE / 2} />
          {/* Stats on right */}
          <View style={homeStyles.analyticsStats}>
            <SkeletonBox width={sw(90)} height={ms(10)} borderRadius={3} />
            <SkeletonBox width={sw(70)} height={ms(20)} borderRadius={5} style={{ marginTop: sh(4) }} />
            <SkeletonBox width={sw(90)} height={ms(10)} borderRadius={3} style={{ marginTop: sh(20) }} />
            <SkeletonBox width={sw(60)} height={ms(20)} borderRadius={5} style={{ marginTop: sh(4) }} />
          </View>
        </View>
      </View>

      {/* Today's Revisions section */}
      <SkeletonBox width={sw(170)} height={ms(24)} borderRadius={6} style={{ marginTop: sh(28), marginBottom: sh(14) }} />
      {Array.from({ length: 3 }).map((_, i) => (
        <View key={i} style={homeStyles.revisionCard}>
          <View style={homeStyles.revisionRow}>
            <SkeletonBox width={ms(42, 0.3)} height={ms(42, 0.3)} borderRadius={ms(21, 0.3)} />
            <View style={homeStyles.revisionText}>
              <SkeletonBox width={`${55 + (i % 3) * 15}%` as `${number}%`} height={ms(14)} borderRadius={4} />
              <SkeletonBox width={sw(60)} height={ms(10)} borderRadius={3} style={{ marginTop: sh(4) }} />
            </View>
            <SkeletonBox width={ms(22, 0.3)} height={ms(22, 0.3)} borderRadius={ms(6)} />
          </View>
        </View>
      ))}

      {/* AI Insights card */}
      <View style={[homeStyles.insightsCard, { marginTop: sh(28) }]}>
        <View style={homeStyles.insightsRow}>
          <SkeletonBox width={ms(32)} height={ms(32)} borderRadius={ms(16)} />
          <SkeletonBox width={sw(100)} height={ms(16)} borderRadius={4} />
        </View>
      </View>
    </View>
  );
}

const homeStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: sw(22),
    paddingTop: sh(16),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: sh(24),
  },
  calendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayColumn: {
    alignItems: 'center',
  },
  analyticsCard: {
    borderRadius: BorderRadius.xl,
    padding: sw(20),
  },
  analyticsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(24),
  },
  analyticsStats: {
    flex: 1,
  },
  revisionCard: {
    borderRadius: BorderRadius.xl,
    padding: sw(16),
    marginBottom: sh(10),
  },
  revisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(12),
  },
  revisionText: {
    flex: 1,
    minWidth: 0,
  },
  insightsCard: {
    borderRadius: BorderRadius.lg,
    padding: sw(14),
  },
  insightsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(10),
  },
});
