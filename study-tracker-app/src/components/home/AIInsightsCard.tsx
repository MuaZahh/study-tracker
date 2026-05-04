import React, { useMemo, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Sparkle, CaretRight } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { Typography, FontFamily, ThemeColors, BorderRadius, Spacing } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { AIInsight } from '@/src/types/aiInsights';

interface AIInsightsCardProps {
  insights: AIInsight[] | null;
  loading: boolean;
  error: string | null;
  generating: boolean;
  onGenerate: () => void;
  onViewAll: () => void;
  onGetRecallPlus: () => void;
}

export function AIInsightsCard({
  insights,
  loading,
  error,
  generating,
  onGenerate,
  onViewAll,
  onGetRecallPlus,
}: AIInsightsCardProps) {
  const { colors } = useTheme();
  const { isPro, canGenerate, hasInsights: hasInsightsEntitlement } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Cache-hit flag — renamed to avoid collision with the entitlement flag.
  const hasCachedInsights = !loading && insights && insights.length > 0;

  // Debounce navigation to prevent double-tap
  const lastTapRef = useRef(0);
  const guardedViewAll = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 500) return;
    lastTapRef.current = now;
    onViewAll();
  }, [onViewAll]);

  // ── Has cached insights: compact row ──
  if (hasCachedInsights) {
    return (
      <TouchableOpacity
        style={styles.compactCard}
        activeOpacity={0.7}
        onPress={guardedViewAll}
      >
        <View style={styles.sparkleCircle}>
          <Sparkle size={ms(18)} color={'#FFFFFF'} weight="fill" />
        </View>
        <Text style={styles.compactTitle}>AI Insights</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{insights!.length}</Text>
        </View>
        <CaretRight size={ms(16)} color={'#FFFFFF'} weight="bold" />
      </TouchableOpacity>
    );
  }

  // ── No entitlement + not Pro: Recall+ upsell only (no generate CTA) ──
  // Free users without the insights entitlement see the upsell directly —
  // generating is gated behind Recall+ regardless of credit balance.
  if (!hasInsightsEntitlement && !isPro) {
    return (
      <View style={styles.emptyCard}>
        <View style={styles.emptyHeader}>
          <Sparkle size={ms(18)} color={colors.purple} weight="fill" />
          <Text style={styles.emptyTitle}>AI Insights</Text>
        </View>
        <Text style={styles.emptyDescription}>
          Unlock personalised study recommendations powered by AI with Recall+.
        </Text>
        <TouchableOpacity style={styles.generateButton} activeOpacity={0.7} onPress={onGetRecallPlus}>
          <Text style={styles.generateButtonText}>Get Recall+</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Entitled (Pro or has insights entitlement): generate prompt ──
  return (
    <View style={styles.emptyCard}>
      <View style={styles.emptyHeader}>
        <Sparkle size={ms(18)} color={colors.purple} weight="fill" />
        <Text style={styles.emptyTitle}>AI Insights</Text>
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : (
        <Text style={styles.emptyDescription}>
          Get personalized study recommendations powered by AI.
        </Text>
      )}
      {generating ? (
        <TouchableOpacity style={[styles.generateButton, { opacity: 0.4 }]} disabled>
          <Text style={styles.generateButtonText}>Generating...</Text>
        </TouchableOpacity>
      ) : isPro ? (
        <TouchableOpacity style={styles.generateButton} activeOpacity={0.7} onPress={onGenerate}>
          <Text style={styles.generateButtonText}>Generate AI Insights</Text>
        </TouchableOpacity>
      ) : canGenerate ? (
        <TouchableOpacity style={styles.generateButton} activeOpacity={0.7} onPress={onGenerate}>
          <Text style={styles.generateButtonText}>Generate AI Insights</Text>
          <Text style={styles.creditsLabel}>(2 credits)</Text>
        </TouchableOpacity>
      ) : (
        <>
          <TouchableOpacity style={[styles.generateButton, { opacity: 0.4 }]} disabled>
            <Text style={styles.generateButtonText}>Not enough credits</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.upsellButton} activeOpacity={0.7} onPress={onGetRecallPlus}>
            <Text style={styles.upsellText}>Get Recall+</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // ── Compact row (has insights) ──
    compactCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      paddingHorizontal: sw(14),
      gap: sw(10),
    },
    sparkleCircle: {
      width: ms(32),
      height: ms(32),
      borderRadius: ms(16),
      backgroundColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    compactTitle: {
      ...Typography.button,
      color: '#FFFFFF',
      flex: 1,
    },
    countBadge: {
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderRadius: BorderRadius.full,
      paddingHorizontal: sw(8),
      paddingVertical: sh(2),
      minWidth: ms(24),
      alignItems: 'center',
    },
    countText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.bold,
      color: '#FFFFFF',
    },

    // ── Empty state (no insights) ──
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(16),
      borderWidth: 1,
      borderColor: colors.purple + '20',
    },
    emptyHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(8),
      marginBottom: sh(8),
    },
    emptyTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    emptyDescription: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginBottom: sh(16),
    },
    errorText: {
      ...Typography.bodySmall,
      color: colors.orange,
      marginBottom: sh(16),
    },
    generateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      gap: sw(6),
    },
    generateButtonText: {
      ...Typography.button,
      color: '#FFFFFF',
    },
    creditsLabel: {
      ...Typography.captionSmall,
      color: '#FFFFFF',
      opacity: 0.7,
    },
    upsellButton: {
      alignItems: 'center',
      paddingVertical: sh(10),
      marginTop: sh(8),
    },
    upsellText: {
      ...Typography.caption,
      color: colors.purple,
    },
  });
