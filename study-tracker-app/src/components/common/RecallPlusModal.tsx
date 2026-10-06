import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { Sparkle, CheckCircle } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { Typography, FontFamily, ThemeColors, Spacing, BorderRadius } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import type { SubscriptionPlan } from '@/src/lib/revenueCatConfig';

interface RecallPlusModalProps {
  visible: boolean;
  onClose: () => void;
  onSubscribe: (plan: SubscriptionPlan) => void;
}

const BENEFITS = [
  '40 AI flashcard generations per month',
  '4 AI insights per week',
  'Cross-subject analysis',
  'Premium themes',
] as const;

export function RecallPlusModal({ visible, onClose, onSubscribe }: RecallPlusModalProps) {
  const { colors } = useTheme();
  const { prices } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>('monthly');
  const selectedPrice = selectedPlan === 'weekly' ? prices.weekly : prices.monthly;
  const periodLabel = selectedPlan === 'weekly' ? '/week' : '/month';

  const debouncedSubscribe = useDebouncePress(() => onSubscribe(selectedPlan));

  const renderPlanOption = (plan: SubscriptionPlan, label: string, priceString: string | null) => {
    const isSelected = selectedPlan === plan;
    return (
      <Pressable
        key={plan}
        onPress={() => setSelectedPlan(plan)}
        style={[styles.planOption, isSelected && styles.planOptionSelected]}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={`${label}${priceString ? `, ${priceString}` : ''}`}
      >
        <View style={styles.planOptionTopRow}>
          <Text style={styles.planLabel}>{label}</Text>
          {plan === 'monthly' && (
            <View style={styles.bestValuePill}>
              <Text style={styles.bestValueText}>Best value</Text>
            </View>
          )}
        </View>
        <View style={styles.planPriceRow}>
          <Text style={styles.planPrice}>{priceString ?? '—'}</Text>
          <Text style={styles.planPeriod}>{plan === 'weekly' ? '/week' : '/month'}</Text>
        </View>
      </Pressable>
    );
  };

  const footerNode = (
    <>
      <TouchableOpacity
        style={styles.subscribeButton}
        activeOpacity={0.7}
        onPress={debouncedSubscribe}
      >
        <Text style={styles.subscribeButtonText}>
          {selectedPrice
            ? `Subscribe — ${selectedPrice}${periodLabel}`
            : `Subscribe ${selectedPlan === 'weekly' ? 'Weekly' : 'Monthly'}`}
        </Text>
      </TouchableOpacity>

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
        <View style={styles.iconContainer}>
          <Sparkle size={ms(56, 0.3)} color={colors.purple} weight="fill" />
        </View>

        <Text style={styles.title}>Recall+</Text>
        <Text style={styles.subtitle}>Supercharge your study sessions</Text>

        <View style={styles.benefitsList}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefitRow}>
              <CheckCircle size={ms(20, 0.3)} color={colors.green} weight="fill" />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>

        <View style={styles.planRow}>
          {renderPlanOption('weekly', 'Weekly', prices.weekly)}
          {renderPlanOption('monthly', 'Monthly', prices.monthly)}
        </View>
      </View>
    </BottomSheet>
  );
}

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
    planRow: {
      flexDirection: 'row',
      alignSelf: 'stretch',
      gap: Spacing.smd,
      marginBottom: Spacing.sm,
    },
    planOption: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.smd,
    },
    planOptionSelected: {
      borderColor: colors.purple,
      borderWidth: 2,
    },
    planOptionTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.xs,
    },
    planLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
      fontFamily: FontFamily.bold,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    bestValuePill: {
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
    },
    bestValueText: {
      ...Typography.captionSmall,
      color: '#FFFFFF',
      fontFamily: FontFamily.bold,
      fontSize: 10,
    },
    planPriceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
    },
    planPrice: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    planPeriod: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginLeft: Spacing.xs,
    },
    subscribeButton: {
      alignSelf: 'stretch',
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.smd,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.sm,
    },
    subscribeButtonText: {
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
