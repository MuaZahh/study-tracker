import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, Sparkle, Cards, Palette, Star } from 'phosphor-react-native';
import { PACKAGE_TYPE } from 'react-native-purchases';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

// ── Constants ────────────────────────────────────────────────────────────────

const TOTAL_STEPS = 11;
const CURRENT_STEP = 10;
const NEXT_ROUTE = '/(auth)/onboarding/step11-complete' as const;
const BACK_ICON_SIZE = 20;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const FEATURE_ICON_SIZE = 24;

// ── Feature list data ────────────────────────────────────────────────────────

interface FeatureRow {
  readonly id: string;
  readonly label: string;
  readonly iconType: 'sparkle' | 'cards' | 'palette' | 'star';
  readonly colorKey: 'purple' | 'secondaryText';
}

const FEATURES: readonly FeatureRow[] = [
  { id: 'insights', label: 'AI-powered study insights', iconType: 'sparkle', colorKey: 'purple' },
  { id: 'flashcards', label: '40 flashcard generations/month', iconType: 'cards', colorKey: 'purple' },
  { id: 'themes', label: 'Premium themes', iconType: 'palette', colorKey: 'secondaryText' },
  { id: 'support', label: 'Priority support', iconType: 'star', colorKey: 'secondaryText' },
] as const;

// ── Component ────────────────────────────────────────────────────────────────

export default function Step10PaywallScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isPro, offering, purchasePackage } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [purchasing, setPurchasing] = useState(false);

  // Skip if already subscribed
  useEffect(() => {
    if (isPro) {
      router.replace(NEXT_ROUTE);
    }
  }, [isPro, router]);

  // Find monthly package
  const monthlyPackage = useMemo(() => {
    if (!offering) return null;
    return (
      offering.availablePackages.find(
        (p) => p.packageType === PACKAGE_TYPE.MONTHLY,
      ) ??
      offering.availablePackages.find(
        (p) => p.product.identifier.startsWith('recall_plus_monthly'),
      ) ??
      null
    );
  }, [offering]);

  const priceString = monthlyPackage?.product?.priceString ?? null;
  const offeringsLoaded = offering !== null;

  const handleBack = useDebouncePress(() => {
    router.back();
  });

  const handlePurchase = useCallback(async () => {
    if (!monthlyPackage || purchasing) return;
    setPurchasing(true);
    try {
      await purchasePackage(monthlyPackage);
      // If purchase succeeds, isPro will update and useEffect will navigate
    } catch {
      // Purchase failed or cancelled — re-enable buttons
    } finally {
      setPurchasing(false);
    }
  }, [monthlyPackage, purchasing, purchasePackage]);

  const handleStartFree = useDebouncePress(() => {
    router.push(NEXT_ROUTE);
  });

  const renderFeatureIcon = useCallback(
    (feature: FeatureRow) => {
      const iconColor = colors[feature.colorKey];
      const props = { size: FEATURE_ICON_SIZE, weight: 'fill' as const, color: iconColor };

      switch (feature.iconType) {
        case 'sparkle':
          return <Sparkle {...props} />;
        case 'cards':
          return <Cards {...props} />;
        case 'palette':
          return <Palette {...props} />;
        case 'star':
          return <Star {...props} />;
      }
    },
    [colors],
  );

  // Don't render if already pro (will redirect)
  if (isPro) return null;

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: insets.bottom + Spacing.md },
      ]}
    >
      {/* Top row: back chevron + progress bar */}
      <View style={styles.topRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={BACK_HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="onboarding.button.back"
        >
          <CaretLeft
            size={BACK_ICON_SIZE}
            color={colors.secondaryText}
            weight="bold"
          />
        </Pressable>
        <View style={styles.progressBarWithBack}>
          <OnboardingProgressBar progress={CURRENT_STEP / TOTAL_STEPS} />
        </View>
      </View>

      {/* Headline */}
      <View style={styles.headlineArea}>
        <Text style={styles.headline}>Unlock the full experience.</Text>
      </View>

      {/* Content area */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Feature list */}
        <View style={styles.featureList}>
          {FEATURES.map((feature) => (
            <View key={feature.id} style={styles.featureRow}>
              {renderFeatureIcon(feature)}
              <Text style={styles.featureText}>{feature.label}</Text>
            </View>
          ))}
        </View>

        {/* Price display */}
        {priceString ? (
          <Text style={styles.priceText}>{priceString}/month</Text>
        ) : null}
      </ScrollView>

      {/* Bottom buttons */}
      <View style={styles.bottomArea}>
        {/* Primary CTA: Start Recall+ */}
        <TouchableOpacity
          style={[
            styles.primaryButton,
            (purchasing || !offeringsLoaded) && styles.buttonDisabled,
          ]}
          onPress={handlePurchase}
          disabled={purchasing || !offeringsLoaded}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Start Recall+"
          testID="step10.button.subscribe"
        >
          {purchasing || !offeringsLoaded ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.primaryButtonText}>Start Recall+</Text>
          )}
        </TouchableOpacity>

        {/* Secondary: Start free */}
        <TouchableOpacity
          style={[
            styles.secondaryButton,
            purchasing && styles.buttonDisabled,
          ]}
          onPress={handleStartFree}
          disabled={purchasing}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Start free"
          testID="step10.button.free"
        >
          <Text style={styles.secondaryButtonText}>Start free</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
      paddingHorizontal: Spacing.lg,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: Spacing.md,
    },
    progressBarWithBack: {
      flex: 1,
      marginLeft: Spacing.smd,
    },
    headlineArea: {
      marginTop: Spacing.lg,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    scrollView: {
      flex: 1,
      marginTop: Spacing.lg,
    },
    scrollContent: {
      flexGrow: 1,
    },
    featureList: {
      gap: Spacing.md,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
    },
    featureText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    priceText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      marginTop: Spacing.lg,
    },
    bottomArea: {
      paddingTop: Spacing.md,
      gap: Spacing.smd,
    },
    primaryButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      ...Typography.button,
      color: colors.accentText,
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
