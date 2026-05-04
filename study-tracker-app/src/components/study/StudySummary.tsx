// src/components/study/StudySummary.tsx
import React, { useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { ArrowCounterClockwise, Cards } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

// ── Donut constants ──
const DONUT_SIZE = ms(160);
const DONUT_STROKE = ms(14);
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_CX = DONUT_SIZE / 2;
const DONUT_CY = DONUT_SIZE / 2;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_R;

// ── Motivational messages ──
const ENCOURAGEMENT_HIGH = [
  "You're doing brilliantly! Keep it up!",
  "Outstanding! You've mastered almost everything.",
  "Incredible session — keep that momentum going!",
];
const ENCOURAGEMENT_MID = [
  "Good progress — review the tough terms soon.",
  "You're getting there! Focus on the weak spots.",
  "Solid effort — a quick review will lock it in.",
];
const ENCOURAGEMENT_LOW = [
  "Keep practising — you'll get there!",
  "Every session counts. Try reviewing the weak terms.",
  "Don't give up — repetition is the key to mastery.",
];

const ENCOURAGEMENT_PERFECT = [
  "Perfect score! You've mastered everything!",
  "Flawless! Every single card nailed.",
  "100%! You know this inside and out.",
];

function pickEncouragement(pct: number): string {
  const pool = pct === 100 ? ENCOURAGEMENT_PERFECT : pct >= 80 ? ENCOURAGEMENT_HIGH : pct >= 50 ? ENCOURAGEMENT_MID : ENCOURAGEMENT_LOW;
  return pool[Math.floor(Math.random() * pool.length)];
}

interface StudySummaryProps {
  correct: number;
  weak: number;
  total: number;
  pct: number;
  saving: boolean;
  onSave: () => void;
  onRestart: () => void;
  onReviewWeak: () => void;
  showUpsellBanner?: boolean;
  onUpsellPress?: () => void;
}

export function StudySummary({
  correct, weak, total, pct, saving,
  onSave, onRestart, onReviewWeak,
  showUpsellBanner, onUpsellPress,
}: StudySummaryProps) {
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const encouragementRef = useRef<string | null>(null);
  if (encouragementRef.current === null) {
    encouragementRef.current = pickEncouragement(pct);
  }
  const encouragement = encouragementRef.current;
  const debouncedSave = useDebouncePress(onSave);
  const debouncedReviewWeak = useDebouncePress(onReviewWeak);
  const debouncedRestart = useDebouncePress(onRestart);

  // Donut arcs
  const greenPortion = total > 0 ? correct / total : 0;
  const orangePortion = total > 0 ? weak / total : 0;
  const greenDashoffset = DONUT_CIRCUMFERENCE * (1 - greenPortion);
  const orangeDashoffset = DONUT_CIRCUMFERENCE * (1 - orangePortion);
  const orangeRotation = -90 + greenPortion * 360;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottomInset, Spacing.md) }]}>
      {showUpsellBanner && onUpsellPress && (
        <TouchableOpacity style={styles.upsellBanner} onPress={onUpsellPress} activeOpacity={0.8}>
          <Text style={styles.upsellText}>Unlock unlimited AI with Recall+</Text>
        </TouchableOpacity>
      )}
      <View style={styles.content}>
        {/* Motivational headline */}
        <Text style={styles.headline}>{encouragement}</Text>

        {/* Donut chart */}
        <View style={styles.donutContainer}>
          <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
            <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.track} strokeWidth={DONUT_STROKE} />
            {greenPortion > 0 && (
              <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.green} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRCUMFERENCE} strokeDashoffset={greenDashoffset} rotation={-90} origin={`${DONUT_CX}, ${DONUT_CY}`} />
            )}
            {orangePortion > 0 && (
              <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.orange} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRCUMFERENCE} strokeDashoffset={orangeDashoffset} rotation={orangeRotation} origin={`${DONUT_CX}, ${DONUT_CY}`} />
            )}
          </Svg>
          <View style={styles.donutCenter}>
            <Text style={styles.donutPct}>{pct}%</Text>
            <Text style={styles.donutSubtext}>correct</Text>
          </View>
        </View>

        {/* Stat cards */}
        <View style={styles.statCardsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.greenDim }]}>
            <Text style={styles.statCardLabel}>KNOWN</Text>
            <Text style={[styles.statCardValue, { color: colors.green }]}>{correct}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.orangeDim }]}>
            <Text style={styles.statCardLabel}>STILL LEARNING</Text>
            <Text style={[styles.statCardValue, { color: colors.orange }]}>{weak}</Text>
          </View>
        </View>
      </View>

      {/* 3-tier CTA hierarchy */}
      <View style={styles.actions}>
        {/* Primary: Save (always) or Review weak (if weak > 0) */}
        {weak > 0 ? (
          <>
            <TouchableOpacity
              style={[styles.primaryBtn, saving && { opacity: 0.4 }]}
              onPress={debouncedReviewWeak}
              disabled={saving}
              activeOpacity={0.8}
            >
              <Cards size={ms(18)} color={colors.accentText} weight="fill" />
              <Text style={styles.primaryBtnText}>Review {weak} weak {weak === 1 ? 'term' : 'terms'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={debouncedSave}
              disabled={saving}
              activeOpacity={0.8}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : (
                <Text style={styles.secondaryBtnText}>Save & Done</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={debouncedSave}
            disabled={saving}
            activeOpacity={0.8}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={styles.primaryBtnText}>Save & Done</Text>
            )}
          </TouchableOpacity>
        )}

        {/* Tertiary: Restart */}
        <TouchableOpacity style={styles.restartBtn} onPress={debouncedRestart} activeOpacity={0.7}>
          <ArrowCounterClockwise size={ms(14)} color={colors.secondaryText} />
          <Text style={styles.restartText}>Restart Flashcards</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
    },
    upsellBanner: {
      backgroundColor: colors.purpleDim,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.smd,
      alignItems: 'center',
      marginBottom: Spacing.md,
    },
    upsellText: {
      ...Typography.caption,
      color: colors.purple,
    },
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headline: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xl,
      lineHeight: ms(26, 0.3),
    },
    donutContainer: {
      width: DONUT_SIZE,
      height: DONUT_SIZE,
      marginBottom: Spacing.xl,
    },
    donutCenter: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donutPct: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    donutSubtext: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: -2,
    },
    statCardsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      width: '100%',
    },
    statCard: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.lg,
      gap: Spacing.xs,
    },
    statCardLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
    },
    statCardValue: {
      ...Typography.h2,
      fontFamily: FontFamily.bold,
    },
    actions: {
      paddingBottom: Spacing.md,
      gap: Spacing.smd,
    },
    primaryBtn: {
      backgroundColor: colors.accent,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    primaryBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },
    secondaryBtn: {
      backgroundColor: colors.card,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    restartBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
      paddingVertical: Spacing.sm,
    },
    restartText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
  });
