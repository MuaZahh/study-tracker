import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as Sentry from '@sentry/react-native';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInDown, Easing } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { CaretLeft, Check, X as XIcon, Sparkle } from 'phosphor-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { useAlert } from '@/src/components/common/AlertContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import {
  Typography,
  FontFamily,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import type { SubscriptionPlan } from '@/src/lib/revenueCatConfig';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 14;
const NEXT_ROUTE = '/(auth)/onboarding/step11-complete' as const;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const STAGGER_MS = 60;
const ENTER_MS = 350;

// Personalized subtitle based on quiz answers
function getPersonalizedSubtitle(struggles: string[], motivation: string | null): string {
  if (struggles.includes('forget_material')) {
    return 'You said you forget what you studied.\nRecall+ helps you remember.';
  }
  if (struggles.includes('procrastinate')) {
    return 'You said you procrastinate.\nRecall+ keeps you on track.';
  }
  if (struggles.includes('dont_know_where_to_start')) {
    return "Not sure where to start?\nRecall+ shows you exactly what to study next.";
  }
  if (struggles.includes('cant_stay_focused')) {
    return "Struggling to stay focused?\nRecall+ breaks it down into manageable sessions.";
  }
  if (motivation === 'family_proud') return 'Make them proud.\nRecall+ gives you the edge.';
  if (motivation === 'dream_uni') return 'Your dream uni is waiting.\nRecall+ gets you there.';
  if (motivation === 'prove_myself') return "Show them what you've got.\nRecall+ is your secret weapon.";
  return 'Get the tools to ace your exams.';
}

// Comparison table data
interface ComparisonRow {
  readonly label: string;
  readonly free: string | boolean;
  readonly plus: string | boolean;
}

const COMPARISON: readonly ComparisonRow[] = [
  { label: 'AI flashcard generations', free: '5/month', plus: '40/month' },
  { label: 'AI study insights', free: '5/month', plus: '4/week' },
  { label: 'Premium themes', free: false, plus: true },
  { label: 'Priority support', free: false, plus: true },
] as const;

export default function Step10PaywallScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();
  const { isPro, weeklyPackage, monthlyPackage, purchasePackage } = useSubscription();
  const { alert } = useAlert();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [purchasing, setPurchasing] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>('monthly');

  // Skip if already subscribed
  useEffect(() => {
    if (isPro) {
      router.replace(NEXT_ROUTE);
    }
  }, [isPro, router]);

  const selectedPackage = selectedPlan === 'weekly' ? weeklyPackage : monthlyPackage;
  const selectedPriceString = selectedPackage?.product?.priceString ?? null;
  const weeklyPriceString = weeklyPackage?.product?.priceString ?? null;
  const monthlyPriceString = monthlyPackage?.product?.priceString ?? null;

  // Detect a configured introductory free trial (App Store Connect / Play
  // Console → Subscription → Introductory offer → Free).
  // With no trial configured, introPrice is null → all copy stays as-is.
  const introOffer = useMemo(() => {
    const intro = selectedPackage?.product?.introPrice;
    if (!intro || intro.price !== 0) return null;
    const count = intro.periodNumberOfUnits ?? 7;
    const unit = (intro.periodUnit ?? 'DAY').toString().toLowerCase();
    return { count, unit };
  }, [selectedPackage]);

  // "7-day" for adjectival use ("Start 7-day free trial")
  const introAdjectival = introOffer ? `${introOffer.count}-${introOffer.unit}` : null;
  // "7 days" for prepositional use ("Free for 7 days")
  const introNoun = introOffer
    ? `${introOffer.count} ${introOffer.unit}${introOffer.count > 1 ? 's' : ''}`
    : null;

  const personalizedSubtitle = useMemo(
    () => getPersonalizedSubtitle(data.studyStruggles, data.studyMotivation),
    [data.studyStruggles, data.studyMotivation],
  );

  const comparisonRows = useMemo<readonly ComparisonRow[]>(
    () =>
      introAdjectival
        ? [
            { label: `${introAdjectival} free trial`, free: false, plus: true },
            ...COMPARISON,
          ]
        : COMPARISON,
    [introAdjectival],
  );

  const periodLabel = selectedPlan === 'weekly' ? '/week' : '/month';
  const periodNoun = selectedPlan === 'weekly' ? 'week' : 'month';

  const handleBack = useDebouncePress(() => {
    router.push('/(auth)/onboarding/commitment');
  });

  const handlePurchase = useCallback(async () => {
    if (!selectedPackage || purchasing) return;
    setPurchasing(true);
    try {
      await purchasePackage(selectedPackage);
    } catch (err: any) {
      const isCancelled = err?.userCancelled === true || err?.code === 'PURCHASE_CANCELLED_ERROR';
      if (!isCancelled) {
        Sentry.captureException(err, {
          tags: { location: 'step10.handlePurchase' },
          extra: { plan: selectedPlan },
        });
        alert('Purchase Failed', 'Something went wrong. Please try again.');
      }
    } finally {
      setPurchasing(false);
    }
  }, [selectedPackage, purchasing, purchasePackage, alert, selectedPlan]);

  const handleStartFree = useDebouncePress(() => {
    setPurchasing(false);
    router.push(NEXT_ROUTE);
  });

  if (isPro) return null;

  const fadeIn = (delay: number) =>
    FadeInDown.duration(ENTER_MS).delay(delay).easing(EASE_OUT);

  const renderPlanOption = (plan: SubscriptionPlan, label: string, priceString: string | null) => {
    const isSelected = selectedPlan === plan;
    return (
      <Pressable
        key={plan}
        onPress={() => setSelectedPlan(plan)}
        style={[styles.planOption, isSelected && styles.planOptionSelected]}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={`${label} plan${priceString ? `, ${priceString}` : ''}`}
        testID={`step10.plan.${plan}`}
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
          <Text style={styles.planPrice}>
            {priceString ?? '—'}
          </Text>
          <Text style={styles.planPeriod}>{plan === 'weekly' ? '/week' : '/month'}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingBottom: bottomInset + Spacing.md }]}>
      {/* Subtle purple glow at top */}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.purple + '0D', colors.purple + '05', 'transparent']}
        locations={[0, 0.4, 1]}
        style={styles.gradientBg}
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.7, y: 1 }}
      />

      {/* Top row: back chevron + progress bar */}
      <View style={styles.topRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="onboarding.button.back"
        >
          <CaretLeft size={20} color={colors.secondaryText} weight="bold" />
        </Pressable>
        <View style={styles.progressBarArea}>
          <OnboardingProgressBar progress={CURRENT_STEP / TOTAL_STEPS} />
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero section */}
        <Animated.View entering={fadeIn(0)} style={styles.heroArea}>
          <View style={styles.recallPlusBadge}>
            <Sparkle size={ms(16)} color="#FFFFFF" weight="fill" />
            <Text style={styles.recallPlusBadgeText}>Recall+</Text>
          </View>
          <Text style={styles.headline} maxFontSizeMultiplier={1.3}>Study smarter,{'\n'}not harder.</Text>
          <Text style={styles.personalizedSubtitle}>{personalizedSubtitle}</Text>
        </Animated.View>

        {/* Comparison table */}
        <Animated.View entering={fadeIn(STAGGER_MS * 2)} style={styles.comparisonCard}>
          {/* Header row */}
          <View style={styles.compHeaderRow}>
            <View style={styles.compLabelCol} />
            <Text style={styles.compHeaderFree}>Free</Text>
            <Text style={styles.compHeaderPlus}>Recall+</Text>
          </View>

          {/* Data rows */}
          {comparisonRows.map((row, i) => (
            <View
              key={row.label}
              style={[styles.compRow, i < comparisonRows.length - 1 && styles.compRowBorder]}
            >
              <Text style={styles.compLabel} numberOfLines={1}>{row.label}</Text>
              <View style={styles.compValueCol}>
                {typeof row.free === 'boolean' ? (
                  row.free ? (
                    <Check size={16} color={colors.green} weight="bold" />
                  ) : (
                    <XIcon size={16} color={colors.border} weight="bold" />
                  )
                ) : (
                  <Text style={styles.compValueFree}>{row.free}</Text>
                )}
              </View>
              <View style={styles.compValueCol}>
                {typeof row.plus === 'boolean' ? (
                  row.plus ? (
                    <Check size={16} color={colors.green} weight="bold" />
                  ) : (
                    <XIcon size={16} color={colors.border} weight="bold" />
                  )
                ) : (
                  <Text style={styles.compValuePlus}>{row.plus}</Text>
                )}
              </View>
            </View>
          ))}
        </Animated.View>

        {/* Plan picker */}
        <Animated.View entering={fadeIn(STAGGER_MS * 3)} style={styles.planArea}>
          <View style={styles.planRow}>
            {renderPlanOption('weekly', 'Weekly', weeklyPriceString)}
            {renderPlanOption('monthly', 'Monthly', monthlyPriceString)}
          </View>

          <Text style={styles.trustSignal}>
            {introOffer
              ? `${introNoun} free, then ${selectedPriceString ?? '—'} per ${periodNoun}. Cancel anytime.`
              : `Cancel anytime. No long-term commitment.`}
          </Text>
        </Animated.View>
      </ScrollView>

      {/* Bottom buttons — pinned outside ScrollView so always visible */}
      <Animated.View entering={fadeIn(STAGGER_MS * 5)} style={styles.bottomArea}>
        <TouchableOpacity
          style={[
            styles.primaryButton,
            (purchasing || !selectedPackage) && styles.buttonDisabled,
          ]}
          onPress={handlePurchase}
          disabled={purchasing || !selectedPackage}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Subscribe to Recall+"
          testID="step10.button.subscribe"
        >
          {purchasing ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.primaryButtonText} maxFontSizeMultiplier={1.3}>
              {introAdjectival
                ? `Start ${introAdjectival} free trial`
                : selectedPriceString
                ? `Start Recall+ — ${selectedPriceString}${periodLabel}`
                : selectedPackage
                ? 'Start Recall+'
                : 'Loading...'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={handleStartFree}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Continue for free"
          testID="step10.button.free"
        >
          <Text style={styles.secondaryButtonText} maxFontSizeMultiplier={1.3}>Continue for free</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
      paddingHorizontal: Spacing.lg,
    },
    gradientBg: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 300,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: Spacing.md,
    },
    progressBarArea: {
      flex: 1,
      marginLeft: Spacing.smd,
    },

    // Hero
    heroArea: {
      marginTop: Spacing.xl,
    },
    recallPlusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.xs,
      paddingHorizontal: Spacing.smd,
      alignSelf: 'flex-start',
      marginBottom: Spacing.md,
    },
    recallPlusBadgeText: {
      ...Typography.caption,
      color: '#FFFFFF',
      fontFamily: FontFamily.bold,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    personalizedSubtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
    },

    // Comparison table
    comparisonCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.md,
      marginTop: Spacing.xl,
    },
    compHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing.smd,
    },
    compLabelCol: {
      flex: 1,
    },
    compHeaderFree: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      width: 70,
      textAlign: 'center',
    },
    compHeaderPlus: {
      ...Typography.caption,
      color: colors.purple,
      fontFamily: FontFamily.bold,
      width: 70,
      textAlign: 'center',
    },
    compRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.smd,
    },
    compRowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    compLabel: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.sm,
    },
    compValueCol: {
      width: 70,
      alignItems: 'center',
      justifyContent: 'center',
    },
    compValueFree: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    compValuePlus: {
      ...Typography.caption,
      color: colors.primaryText,
      fontFamily: FontFamily.bold,
      textAlign: 'center',
    },

    scrollView: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'space-between',
    },

    // Plan picker
    planArea: {
      alignItems: 'stretch',
      marginTop: Spacing.xl,
      paddingBottom: Spacing.sm,
    },
    planRow: {
      flexDirection: 'row',
      gap: Spacing.smd,
      marginBottom: Spacing.smd,
    },
    planOption: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: Spacing.md,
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
    trustSignal: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.xs,
    },

    // Bottom buttons — pinned below scroll
    bottomArea: {
      gap: Spacing.smd,
      paddingTop: Spacing.md,
      zIndex: 2,
      elevation: 2,
    },
    primaryButton: {
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      ...Typography.button,
      color: '#FFFFFF',
    },
    secondaryButton: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryButtonText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    buttonDisabled: {
      opacity: 0.4,
    },
  });
