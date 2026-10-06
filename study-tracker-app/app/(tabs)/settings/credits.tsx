import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Linking,
  Platform,
  RefreshControl,
} from 'react-native';
import type { SubscriptionPlan } from '@/src/lib/revenueCatConfig';
// SVG removed — credits use card layout now
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CaretLeft,
  SealCheck,
  Sparkle,
  ArrowCounterClockwise,
  Coins,
} from 'phosphor-react-native';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import {
  Typography,
  Spacing,
  BorderRadius,
  FontFamily,
  ThemeColors,
} from '@/src/constants/theme';
import { sw, ms, sh } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

const MONTHLY_FREE_CREDITS = 5;

const BENEFITS = [
  '40 AI flashcard generations/month',
  '4 AI insights per week',
  'Cross-subject analysis',
  'Premium themes',
] as const;

// (gauge removed — using card layout for credits)

export default function CreditsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const {
    aiCredits,
    purchasedCredits,
    totalCredits,
    isPro,
    proExpiresAt,
    willRenew,
    purchaseCredits,
    subscribe,
    restorePurchases,
    offering,
    isRevenueCatReady,
    revenueCatError,
    prices,
    refreshOfferings,
  } = useSubscription();

  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshOfferings();
    } finally {
      setRefreshing(false);
    }
  }, [refreshOfferings]);

  const handlePurchaseCredits = useDebouncePress(useCallback(
    async (pack: '50' | '100') => {
      setPurchasing(pack);
      try {
        await purchaseCredits(pack);
      } catch (err: any) {
        if (__DEV__) console.error('[handlePurchaseCredits] Error:', err?.message, err?.code, JSON.stringify(err));
        const message =
          err?.message === 'Purchases unavailable in Expo Go'
            ? 'In-app purchases are not available in Expo Go. Please use a development or production build.'
            : 'Purchase could not be completed. Please try again.';
        alert('Purchase Failed', message);
      } finally {
        setPurchasing(null);
      }
    },
    [purchaseCredits, alert],
  ));

  const handleSubscribe = useDebouncePress(useCallback(
    async (plan: SubscriptionPlan) => {
      setPurchasing(plan);
      try {
        await subscribe(plan);
      } catch (err: any) {
        const message =
          err?.message === 'Purchases unavailable in Expo Go'
            ? 'In-app purchases are not available in Expo Go. Please use a development or production build.'
            : 'Purchase could not be completed. Please try again.';
        alert('Purchase Failed', message);
      } finally {
        setPurchasing(null);
      }
    },
    [subscribe, alert],
  ));

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>('monthly');

  const handleRestore = useDebouncePress(useCallback(async () => {
    setRestoring(true);
    try {
      await restorePurchases();
      alert('Purchases Restored', 'Your purchases have been restored.');
    } catch (err: any) {
      const message =
        err?.message === 'Purchases unavailable in Expo Go'
          ? 'Restore is not available in Expo Go. Please use a development or production build.'
          : 'Could not restore purchases. Please try again.';
      alert('Restore Failed', message);
    } finally {
      setRestoring(false);
    }
  }, [restorePurchases, alert]));

  const formattedExpiry = useMemo(() => {
    if (!proExpiresAt) return null;
    const d = new Date(proExpiresAt);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }, [proExpiresAt]);

  const freeCredits = Math.min(aiCredits, MONTHLY_FREE_CREDITS);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="credits.button.back"
        >
          <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Credits & Purchases</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.xxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.secondaryText}
            colors={[colors.purple]}
          />
        }
      >
        {/* ── Banner Card ── */}
        <View style={styles.bannerCard}>
          <View style={styles.bannerTitleRow}>
            <Text style={styles.bannerTitle}>Recall+</Text>
            <Sparkle size={ms(20)} color={colors.purple} weight="fill" />
          </View>

          <View style={styles.benefitsList}>
            {BENEFITS.map((benefit) => (
              <View key={benefit} style={styles.benefitRow}>
                <SealCheck size={ms(20)} color={colors.green} weight="fill" />
                <Text style={styles.benefitText}>{benefit}</Text>
              </View>
            ))}
          </View>

          {/* Active state or subscribe CTA — inside the card */}
          {isPro ? (
            <View style={styles.activeSection}>
              <View style={styles.activePill}>
                <SealCheck size={ms(16)} color={colors.green} weight="fill" />
                <Text style={styles.activePillText}>Active</Text>
              </View>
              {formattedExpiry && (
                <Text style={styles.expiryText}>{willRenew ? 'Renews' : 'Expires'} {formattedExpiry}</Text>
              )}
              <TouchableOpacity
                style={styles.manageBtn}
                onPress={() => {
                  if (Platform.OS === 'android') {
                    Linking.openURL('https://play.google.com/store/account/subscriptions');
                  } else {
                    Linking.openURL('https://apps.apple.com/account/subscriptions');
                  }
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Manage subscription"
              >
                <Text style={styles.manageBtnText}>Manage Subscription</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.subscribeSection}>
              <View style={styles.planRow}>
                {(['weekly', 'monthly'] as const).map((plan) => {
                  const isSelected = selectedPlan === plan;
                  const priceString = plan === 'weekly' ? prices.weekly : prices.monthly;
                  const periodLabel = plan === 'weekly' ? '/week' : '/month';
                  const label = plan === 'weekly' ? 'Weekly' : 'Monthly';
                  return (
                    <Pressable
                      key={plan}
                      onPress={() => setSelectedPlan(plan)}
                      style={[styles.planOption, isSelected && styles.planOptionSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${label} plan${priceString ? `, ${priceString}` : ''}`}
                      testID={`credits.plan.${plan}`}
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
                        <Text style={styles.planPeriod}>{periodLabel}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <TouchableOpacity
                style={[styles.subscribeButton, (purchasing !== null || !offering) && { opacity: 0.4 }]}
                onPress={() => handleSubscribe(selectedPlan)}
                disabled={purchasing !== null || !offering}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Subscribe to Recall Plus"
                testID="credits.button.subscribe"
              >
                {purchasing === selectedPlan ? (
                  <ActivityIndicator size="small" color={colors.primaryText} />
                ) : (
                  <Text style={styles.subscribeButtonText}>
                    {offering
                      ? `Subscribe ${selectedPlan === 'weekly' ? 'Weekly' : 'Monthly'}`
                      : 'Loading...'}
                  </Text>
                )}
              </TouchableOpacity>
              {!offering && isRevenueCatReady && (
                <Text style={styles.offeringsError}>
                  {revenueCatError ?? 'Pricing could not load. Pull down to retry.'}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* ── Credits Section ── */}
        <Text style={styles.sectionLabel}>YOUR CREDITS</Text>
        <View style={styles.creditCard}>
          <View style={styles.creditRow}>
            <View style={styles.creditNumberWrap}>
              <Text style={styles.creditNumber}>{totalCredits}</Text>
            </View>
            <View style={styles.creditInfo}>
              <Text style={styles.creditInfoTitle}>Credits Available</Text>
              {!isPro && (
                <Text style={styles.creditDetail}>
                  {freeCredits} free + {purchasedCredits} purchased
                </Text>
              )}
              {isPro && (
                <View style={styles.unlimitedPill}>
                  <Sparkle size={ms(12)} color={colors.purple} weight="fill" />
                  <Text style={styles.unlimitedPillText}>Unlimited usage</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* ── Buy Credits ── */}
        <Text style={styles.sectionLabel}>BUY MORE CREDITS</Text>
        {!offering && isRevenueCatReady && (
          <Text style={styles.offeringsError}>
            {revenueCatError ?? 'Pricing could not load. Pull down to retry.'}
          </Text>
        )}
        <View style={styles.packRow}>
          <TouchableOpacity
            style={[styles.packCard, (purchasing !== null || !offering) && { opacity: 0.4 }]}
            onPress={() => handlePurchaseCredits('50')}
            disabled={purchasing !== null || !offering}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Buy 50 credits"
            testID="credits.button.buy-50"
          >
            <Coins size={ms(18)} color={colors.secondaryText} />
            <Text style={styles.packText}>50 Credits — <Text style={styles.packPriceHighlight}>{prices.credits50 ?? '...'}</Text></Text>
            {purchasing === '50' && <ActivityIndicator size="small" color={colors.purple} />}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.packCard, (purchasing !== null || !offering) && { opacity: 0.4 }]}
            onPress={() => handlePurchaseCredits('100')}
            disabled={purchasing !== null || !offering}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Buy 100 credits"
            testID="credits.button.buy-100"
          >
            <Coins size={ms(18)} color={colors.secondaryText} />
            <Text style={styles.packText}>100 Credits — <Text style={styles.packPriceHighlight}>{prices.credits100 ?? '...'}</Text></Text>
            {purchasing === '100' && <ActivityIndicator size="small" color={colors.purple} />}
          </TouchableOpacity>
        </View>

        {/* ── Footer ── */}
        <View style={styles.footer}>
          <TouchableOpacity
            onPress={handleRestore}
            disabled={restoring}
            activeOpacity={0.6}
            style={[styles.restoreButton, restoring && { opacity: 0.4 }]}
            accessibilityRole="button"
            accessibilityLabel="Restore purchases"
            testID="credits.button.restore"
          >
            {restoring ? (
              <ActivityIndicator size="small" color={colors.secondaryText} />
            ) : (
              <>
                <ArrowCounterClockwise size={ms(14)} color={colors.gray} />
                <Text style={styles.restoreText}>Restore Purchases</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.offWhite },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    },
    backButton: { width: ms(44), height: ms(44), alignItems: 'center', justifyContent: 'center' },
    headerTitle: { ...Typography.h3, color: colors.primaryText, textAlign: 'center', flex: 1 },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: Spacing.md },

    // ── Banner ──
    bannerCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      borderWidth: 1,
      borderColor: colors.purple + '30',
      padding: Spacing.lg,
      marginTop: Spacing.md,
    },
    bannerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(6),
      marginBottom: Spacing.lg,
    },
    bannerTitle: {
      ...Typography.h2,
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    benefitsList: { gap: sh(12) },
    benefitRow: { flexDirection: 'row', alignItems: 'center', gap: sw(10) },
    benefitText: { ...Typography.body, color: colors.primaryText },

    // ── Active state (inside card) ──
    activeSection: {
      marginTop: Spacing.lg,
      paddingTop: Spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      alignItems: 'center',
      gap: sh(6),
    },
    activePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(6),
      backgroundColor: colors.greenDim,
      paddingHorizontal: Spacing.md,
      paddingVertical: sh(8),
      borderRadius: BorderRadius.full,
    },
    activePillText: {
      ...Typography.bodyLead,
      color: colors.green,
    },
    expiryText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    manageBtn: {
      marginTop: Spacing.smd,
      paddingVertical: Spacing.sm,
    },
    manageBtnText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accent,
    },

    // ── Subscribe state (inside card) ──
    subscribeSection: {
      marginTop: Spacing.lg,
      paddingTop: Spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      gap: sh(12),
    },
    planRow: {
      flexDirection: 'row',
      gap: Spacing.smd,
    },
    planOption: {
      flex: 1,
      backgroundColor: colors.card2,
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
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      height: ms(52),
      alignItems: 'center',
      justifyContent: 'center',
    },
    subscribeButtonText: { ...Typography.button, color: '#FFFFFF' },
    offeringsError: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: sh(4),
    },

    // ── Credits ──
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.xl,
      marginBottom: Spacing.sm,
    },
    creditCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
    },
    creditRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(16),
    },
    creditNumberWrap: {
      width: ms(72),
      height: ms(72),
      borderRadius: BorderRadius.lg,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    creditNumber: {
      ...Typography.h2,
      fontFamily: FontFamily.extraBold,
      color: colors.primaryText,
    },
    creditInfo: {
      flex: 1,
      gap: sh(6),
    },
    creditInfoTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    creditDetail: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    unlimitedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
    },
    unlimitedPillText: { ...Typography.captionSmall, color: colors.purple },

    // ── Credit Packs ──
    packRow: { gap: Spacing.sm },
    packCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(10),
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
    },
    packText: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },
    packPriceHighlight: {
      color: colors.purple,
    },

    // ── Footer ──
    footer: {
      marginTop: Spacing.xl,
      alignItems: 'center',
      paddingBottom: Spacing.lg,
    },
    restoreButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    restoreText: { ...Typography.bodySmall, color: colors.gray },
  });
