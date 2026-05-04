import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { CaretLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

interface OnboardingScreenWrapperProps {
  children: React.ReactNode;
  progress: number;
  headline: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  continueLoading?: boolean;
  onContinue: () => void;
  showSkip?: boolean;
  skipLabel?: string;
  onSkip?: () => void;
}

const BACK_ICON_SIZE = 20;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

export function OnboardingScreenWrapper({
  children,
  progress,
  headline,
  subtitle,
  showBack = true,
  onBack,
  continueLabel = 'Continue',
  continueDisabled = false,
  continueLoading = false,
  onContinue,
  showSkip = false,
  skipLabel = 'Skip',
  onSkip,
}: OnboardingScreenWrapperProps) {
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleBack = useDebouncePress(() => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  });

  const handleContinue = useDebouncePress(onContinue);
  const handleSkip = useDebouncePress(() => onSkip?.());

  return (
    <View style={[styles.container, { paddingBottom: bottomInset + Spacing.md }]}>
      {/* Top row: back chevron + progress bar */}
      <View style={styles.topRow}>
        {showBack ? (
          <>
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
              <OnboardingProgressBar progress={progress} />
            </View>
          </>
        ) : (
          <OnboardingProgressBar progress={progress} />
        )}
      </View>

      {/* Scrollable area: headline + subtitle + children all scroll together
          so dense content on small phones isn't squeezed into a tiny region. */}
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headlineArea}>
          <Text style={styles.headline}>{headline}</Text>
          {subtitle ? (
            <Text style={styles.subtitle}>{subtitle}</Text>
          ) : null}
        </View>
        {children}
      </KeyboardAwareScrollView>

      {/* Bottom area: Continue button + optional Skip */}
      <View style={styles.bottomArea}>
        <TouchableOpacity
          style={[
            styles.continueButton,
            continueDisabled && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={continueDisabled || continueLoading}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={continueLabel}
          testID="onboarding.button.continue"
        >
          {continueLoading ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.continueText}>{continueLabel}</Text>
          )}
        </TouchableOpacity>

        {showSkip && onSkip ? (
          <TouchableOpacity
            onPress={handleSkip}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            testID="onboarding.button.skip"
          >
            <Text style={styles.skipText}>{skipLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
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
      marginBottom: Spacing.lg,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    scrollView: {
      flex: 1,
      marginTop: Spacing.lg,
    },
    scrollContent: {
      flexGrow: 1,
    },
    bottomArea: {
      paddingTop: Spacing.md,
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    continueButtonDisabled: {
      opacity: 0.4,
    },
    continueText: {
      ...Typography.button,
      color: colors.accentText,
    },
    skipText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.smd,
    },
  });
