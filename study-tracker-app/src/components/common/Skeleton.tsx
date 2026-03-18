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
import { Spacing, BorderRadius, Shadows } from '@/src/constants/theme';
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
  const opacity = useSharedValue(0.25);

  React.useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.5, { duration: 800, easing: Easing.inOut(Easing.ease) }),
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
          backgroundColor: colors.card2,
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
            <SkeletonBox width={sw(48)} height={ms(12)} borderRadius={4} style={{ marginTop: 4 }} />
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
            <View style={{ flex: 1 }} />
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
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
});

// ── HomeSkeleton ─────────────────────────────────────────────────────────────
// Matches: "Recall" title → CalendarStrip (7 day columns) → section header →
// RevisionCard (rows inside card) → WeeklyAnalytics card

const CIRCLE_SIZE = sw(42);

export function HomeSkeleton() {
  const { colors } = useTheme();

  return (
    <View style={homeStyles.container}>
      {/* Header — "Recall" title + streak pill */}
      <View style={homeStyles.header}>
        <SkeletonBox width={sw(110)} height={ms(32)} borderRadius={8} />
        <SkeletonBox width={sw(52)} height={ms(28)} borderRadius={14} />
      </View>

      {/* Calendar strip — 7 day columns (label + circle) matching CalendarStrip */}
      <View style={homeStyles.calendarRow}>
        {Array.from({ length: 7 }).map((_, i) => (
          <View key={i} style={homeStyles.dayColumn}>
            <SkeletonBox width={sw(24)} height={ms(11)} borderRadius={3} />
            <SkeletonBox
              width={CIRCLE_SIZE}
              height={CIRCLE_SIZE}
              borderRadius={CIRCLE_SIZE / 2}
              style={{ marginTop: sw(4) }}
            />
          </View>
        ))}
      </View>

      {/* Section header — "Today's Revisions" + count */}
      <View style={homeStyles.sectionHeader}>
        <SkeletonBox width={sw(150)} height={ms(18)} borderRadius={4} />
        <SkeletonBox width={sw(30)} height={ms(12)} borderRadius={3} />
      </View>

      {/* Progress bar */}
      <SkeletonBox width="100%" height={sh(4)} borderRadius={2} style={{ marginBottom: sh(14) }} />

      {/* Revision card — matches RevisionCard layout */}
      <View style={[homeStyles.revisionCard, { backgroundColor: colors.card }]}>
        {Array.from({ length: 4 }).map((_, i) => (
          <React.Fragment key={i}>
            <View style={homeStyles.revisionRow}>
              <SkeletonBox width={ms(34, 0.3)} height={ms(34, 0.3)} borderRadius={ms(10)} />
              <View style={homeStyles.revisionText}>
                <SkeletonBox
                  width={`${60 + (i % 3) * 12}%` as `${number}%`}
                  height={ms(14)}
                  borderRadius={4}
                />
                <SkeletonBox
                  width={`${35 + (i % 2) * 15}%` as `${number}%`}
                  height={ms(12)}
                  borderRadius={3}
                  style={{ marginTop: sh(4) }}
                />
              </View>
              <SkeletonBox width={ms(22, 0.3)} height={ms(22, 0.3)} borderRadius={ms(6)} />
            </View>
            {i < 3 && <View style={[homeStyles.divider, { backgroundColor: colors.track }]} />}
          </React.Fragment>
        ))}
      </View>

      {/* Weekly analytics section header */}
      <View style={[homeStyles.sectionHeader, { marginTop: sh(20) }]}>
        <SkeletonBox width={sw(130)} height={ms(18)} borderRadius={4} />
      </View>

      {/* Weekly analytics card */}
      <View style={[homeStyles.weeklyCard, { backgroundColor: colors.card }]}>
        <View style={homeStyles.weeklyRow}>
          <View style={{ flex: 1 }}>
            <SkeletonBox width={sw(80)} height={ms(12)} borderRadius={3} />
            <SkeletonBox width={sw(50)} height={ms(24)} borderRadius={6} style={{ marginTop: sh(6) }} />
          </View>
          <View style={{ flex: 1 }}>
            <SkeletonBox width={sw(80)} height={ms(12)} borderRadius={3} />
            <SkeletonBox width={sw(50)} height={ms(24)} borderRadius={6} style={{ marginTop: sh(6) }} />
          </View>
          <View style={{ flex: 1 }}>
            <SkeletonBox width={sw(60)} height={ms(12)} borderRadius={3} />
            <SkeletonBox width={sw(40)} height={ms(24)} borderRadius={6} style={{ marginTop: sh(6) }} />
          </View>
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
    marginBottom: sh(20),
  },
  calendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: sw(20),
  },
  dayColumn: {
    alignItems: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: sh(10),
  },
  revisionCard: {
    borderRadius: ms(18),
    paddingVertical: sh(6),
    ...Shadows.card,
  },
  revisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sw(12),
    paddingVertical: sh(12),
    paddingHorizontal: sw(14),
  },
  revisionText: {
    flex: 1,
    minWidth: 0,
  },
  divider: {
    height: 1,
    opacity: 0.5,
    marginHorizontal: sw(14),
  },
  weeklyCard: {
    borderRadius: ms(18),
    padding: Spacing.md,
    ...Shadows.card,
  },
  weeklyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
