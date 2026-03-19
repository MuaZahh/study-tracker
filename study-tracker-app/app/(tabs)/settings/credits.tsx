import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CaretLeft,
  CheckCircle,
  Sparkle,
  Lightning,
  ArrowCounterClockwise,
} from 'phosphor-react-native';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  FontFamily,
  ThemeColors,
} from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

const FREE_GENERATION_LIMIT = 5;

// Derived from theme tokens — only purpleGlow and goldDim are local as they have no design-system token
const DERIVED_COLORS = {
  purpleGlow: '#8B5CF640',
  goldDim: '#F59E0B1A',
};

export default function CreditsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const {
    aiCredits,
    hasInsights,
    freeGenerationsUsed,
    freeGenerationsRemaining,
    purchaseCredits,
    purchaseInsights,
    restorePurchases,
  } = useSubscription();

  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handlePurchaseCredits = useCallback(
    async (pack: '50' | '100') => {
      setPurchasing(pack);
      try {
        await purchaseCredits(pack);
      } catch (err: any) {
        const message =
          err?.message === 'Purchases unavailable in Expo Go'
            ? 'In-app purchases are not available in Expo Go. Please use a development or production build.'
            : 'Something went wrong with the purchase. Please try again.';
        alert('Purchase Failed', message);
      } finally {
        setPurchasing(null);
      }
    },
    [purchaseCredits, alert],
  );

  const handlePurchaseInsights = useCallback(async () => {
    setPurchasing('insights');
    try {
      await purchaseInsights();
    } catch (err: any) {
      const message =
        err?.message === 'Purchases unavailable in Expo Go'
          ? 'In-app purchases are not available in Expo Go. Please use a development or production build.'
          : 'Something went wrong with the purchase. Please try again.';
      alert('Purchase Failed', message);
    } finally {
      setPurchasing(null);
    }
  }, [purchaseInsights, alert]);

  const handleRestore = useCallback(async () => {
    setRestoring(true);
    try {
      await restorePurchases();
      alert('Restored', 'Your purchases have been restored successfully.');
    } catch (err: any) {
      const message =
        err?.message === 'Purchases unavailable in Expo Go'
          ? 'Restore is not available in Expo Go. Please use a development or production build.'
          : 'Could not restore purchases. Please try again.';
      alert('Restore Failed', message);
    } finally {
      setRestoring(false);
    }
  }, [restorePurchases, alert]);

  const freeDots = Array.from({ length: FREE_GENERATION_LIMIT }, (_, i) => {
    const isFilled = i < FREE_GENERATION_LIMIT - freeGenerationsRemaining;
    return (
      <View
        key={i}
        style={[
          styles.dot,
          isFilled ? styles.dotFilled : styles.dotEmpty,
        ]}
      />
    );
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={ms(24)} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Credits & Purchases</Text>
        <View style={styles.backButton} />
      </View>

      <View style={styles.innerContent}>
        {/* Credits Balance Hero Card */}
        <View style={styles.heroCard}>
          <Sparkle size={ms(32)} color={colors.purple} weight="fill" />
          <Text style={styles.heroCreditsNumber}>{aiCredits}</Text>
          <Text style={styles.heroCreditsLabel}>AI Credits</Text>

          {freeGenerationsRemaining > 0 && (
            <>
              <View style={styles.heroDivider} />
              <Text style={styles.freeGenText}>
                {freeGenerationsRemaining} of {FREE_GENERATION_LIMIT} free this month
              </Text>
              <View style={styles.dotsRow}>{freeDots}</View>
            </>
          )}
        </View>

        {/* Credit Packs Section */}
        <Text style={styles.sectionLabel}>GET MORE CREDITS</Text>
        <View style={styles.packRow}>
          {/* Pack 1: 50 Credits */}
          <View style={styles.packCard}>
            <Text style={styles.packTitle}>50 Credits</Text>
            <Text style={styles.packPrice}>$2.99</Text>
            <Text style={styles.packSubtitle}>Best for light use</Text>
            <TouchableOpacity
              style={[styles.buyButton, purchasing !== null && { opacity: 0.4 }]}
              onPress={() => handlePurchaseCredits('50')}
              disabled={purchasing !== null}
              activeOpacity={0.7}
            >
              {purchasing === '50' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.buyButtonText}>Buy</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Pack 2: 100 Credits */}
          <View style={styles.packCard}>
            <View style={styles.popularBadge}>
              <Text style={styles.popularBadgeText}>POPULAR</Text>
            </View>
            <Text style={styles.packTitle}>100 Credits</Text>
            <Text style={styles.packPrice}>$4.99</Text>
            <Text style={styles.packSubtitleGold}>Best value</Text>
            <TouchableOpacity
              style={[styles.buyButton, purchasing !== null && { opacity: 0.4 }]}
              onPress={() => handlePurchaseCredits('100')}
              disabled={purchasing !== null}
              activeOpacity={0.7}
            >
              {purchasing === '100' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.buyButtonText}>Buy</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Advanced Insights Section */}
        <Text style={styles.sectionLabel}>ADVANCED INSIGHTS</Text>
        <View style={styles.insightsCard}>
          {hasInsights ? (
            <View style={styles.insightsUnlocked}>
              <CheckCircle size={ms(24)} color={colors.green} weight="fill" />
              <Text style={styles.insightsUnlockedText}>Unlocked</Text>
            </View>
          ) : (
            <View style={styles.insightsLocked}>
              <Lightning size={ms(28)} color={colors.purple} weight="fill" />
              <Text style={styles.insightsDescription}>
                Unlock cross-subject analytics
              </Text>
              <Text style={styles.insightsPrice}>$1.99 one-time</Text>
              <TouchableOpacity
                style={[styles.buyButton, purchasing !== null && { opacity: 0.4 }]}
                onPress={handlePurchaseInsights}
                disabled={purchasing !== null}
                activeOpacity={0.7}
              >
                {purchasing === 'insights' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.buyButtonText}>Unlock</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Restore Purchases */}
        <View style={styles.footer}>
          <TouchableOpacity
            onPress={handleRestore}
            disabled={restoring}
            activeOpacity={0.6}
            style={[styles.restoreButton, restoring && { opacity: 0.4 }]}
          >
            {restoring ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <>
                <ArrowCounterClockwise size={ms(14)} color={colors.gray} />
                <Text style={styles.restoreText}>Restore Purchases</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
    },
    backButton: {
      width: ms(44),
      height: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    innerContent: {
      flex: 1,
      paddingHorizontal: Spacing.md,
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },

    // Hero Card
    heroCard: {
      backgroundColor: colors.purpleDim,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: DERIVED_COLORS.purpleGlow,
      alignItems: 'center',
      paddingVertical: Spacing.xl,
      paddingHorizontal: Spacing.md,
      marginTop: Spacing.md,
    },
    heroCreditsNumber: {
      ...Typography.display,
      color: colors.primaryText,
      marginTop: Spacing.sm,
    },
    heroCreditsLabel: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    heroDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: DERIVED_COLORS.purpleGlow,
      alignSelf: 'stretch',
      marginHorizontal: Spacing.lg,
      marginVertical: Spacing.md,
    },
    freeGenText: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginBottom: Spacing.sm,
    },
    dotsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    dot: {
      width: ms(10),
      height: ms(10),
      borderRadius: ms(5),
    },
    dotFilled: {
      backgroundColor: colors.green,
    },
    dotEmpty: {
      backgroundColor: colors.track,
    },

    // Pack cards
    packRow: {
      flexDirection: 'row',
      gap: Spacing.smd,
    },
    packCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.purple + '40',
      alignItems: 'center',
      paddingVertical: Spacing.lg,
      paddingHorizontal: Spacing.md,
      overflow: 'hidden',
    },
    popularBadge: {
      position: 'absolute',
      top: Spacing.sm,
      right: Spacing.sm,
      backgroundColor: colors.orange,
      borderRadius: BorderRadius.full,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
    },
    popularBadgeText: {
      ...Typography.overline,
      color: colors.accentText,
    },
    packTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    packPrice: {
      ...Typography.h2,
      color: colors.purple,
      marginTop: Spacing.xs,
    },
    packSubtitle: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    packSubtitleGold: {
      ...Typography.captionSmall,
      color: colors.orange,
      marginTop: Spacing.xs,
    },
    buyButton: {
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.md,
      height: ms(48),
      minWidth: ms(100),
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.lg,
      marginTop: Spacing.smd,
      alignSelf: 'stretch',
    },
    buyButtonText: {
      ...Typography.button,
      color: colors.primaryText,
    },

    // Insights card
    insightsCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.purple + '40',
    },
    insightsUnlocked: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
      opacity: 0.6,
    },
    insightsUnlockedText: {
      ...Typography.body,
      color: colors.green,
    },
    insightsLocked: {
      alignItems: 'center',
      paddingVertical: Spacing.lg,
      paddingHorizontal: Spacing.md,
    },
    insightsDescription: {
      ...Typography.body,
      color: colors.primaryText,
      textAlign: 'center',
      marginTop: Spacing.sm,
    },
    insightsPrice: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },

    // Footer
    footer: {
      marginTop: Spacing.xl,
      alignItems: 'center',
      paddingBottom: Spacing.lg,
    },
    restoreButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    restoreText: {
      ...Typography.bodySmall,
      color: colors.gray,
    },
  });
