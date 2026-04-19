import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Sparkle, CheckCircle } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, ThemeColors, Spacing, BorderRadius } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

// ── Props ────────────────────────────────────────────────────────────────────

interface RecallPlusModalProps {
  visible: boolean;
  onClose: () => void;
  onSubscribe: (plan: 'monthly') => void;
}

// ── Benefits ─────────────────────────────────────────────────────────────────

const BENEFITS = [
  '40 AI flashcard generations/month',
  '4 AI insights per week',
  'Cross-subject analysis',
  'Premium themes',
] as const;

// ── Component ────────────────────────────────────────────────────────────────

export function RecallPlusModal({ visible, onClose, onSubscribe }: RecallPlusModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const debouncedSubscribe = useDebouncePress(() => onSubscribe('monthly'));

  const footerNode = (
    <>
      {/* Monthly button */}
      <TouchableOpacity
        style={styles.monthlyButton}
        activeOpacity={0.7}
        onPress={debouncedSubscribe}
      >
        <Text style={styles.monthlyButtonText}>Subscribe Monthly</Text>
      </TouchableOpacity>

      {/* Maybe Later link */}
      <TouchableOpacity
        style={styles.maybeLaterButton}
        activeOpacity={0.7}
        onPress={onClose}
      >
        <Text style={styles.maybeLaterText}>Maybe Later</Text>
      </TouchableOpacity>
    </>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} footer={footerNode}>
      <View style={styles.content}>
        {/* Hero icon */}
        <View style={styles.iconContainer}>
          <Sparkle size={ms(56, 0.3)} color={colors.purple} weight="fill" />
        </View>

        {/* Title */}
        <Text style={styles.title}>Recall+</Text>

        {/* Subtitle */}
        <Text style={styles.subtitle}>Supercharge your study sessions</Text>

        {/* Benefits */}
        <View style={styles.benefitsList}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefitRow}>
              <CheckCircle size={ms(20, 0.3)} color={colors.green} weight="fill" />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>

        {/* Pricing caption */}
        <Text style={styles.pricingCaption}>$1.99/month</Text>
      </View>
    </BottomSheet>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    content: {
      alignItems: 'center',
      paddingBottom: Spacing.sm,
    },
    iconContainer: {
      alignItems: 'center',
      marginBottom: Spacing.smd,
    },
    title: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xs,
    },
    subtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    benefitsList: {
      alignSelf: 'stretch',
      gap: Spacing.smd,
      marginBottom: Spacing.lg,
    },
    benefitRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
    },
    benefitText: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },
    pricingCaption: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    monthlyButton: {
      alignSelf: 'stretch',
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.smd,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.sm,
    },
    monthlyButtonText: {
      ...Typography.button,
      color: '#FFFFFF',
    },
    maybeLaterButton: {
      paddingVertical: Spacing.sm,
      alignItems: 'center',
    },
    maybeLaterText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
  });
