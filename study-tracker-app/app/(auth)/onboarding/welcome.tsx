import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CaretLeft,
  BookOpenText,
  Lightning,
  ChartLineUp,
} from 'phosphor-react-native';
import Animated, { FadeInDown, Easing } from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { RecallLogo } from '@/src/components/common/RecallLogo';
import { setReturnAuthState } from '@/app/(auth)/auth';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_MS = 400;
const STAGGER_MS = 80;

const FEATURES = [
  {
    Icon: BookOpenText,
    label: 'Track every subject, chapter, and flashcard',
  },
  {
    Icon: Lightning,
    label: 'Know exactly what to revise next',
  },
  {
    Icon: ChartLineUp,
    label: 'See your progress build session by session',
  },
] as const;

export default function WelcomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useOnboarding();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleBack = () => {
    if (!data.isGoogleAuth) {
      setReturnAuthState('signUp');
    }
    router.replace('/(auth)/auth');
  };

  const handleGetStarted = () => {
    router.push('/(auth)/onboarding/step1-feeling');
  };

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Spacing.lg },
      ]}
    >
      {/* Back chevron — pinned at top */}
      <Pressable
        onPress={handleBack}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={styles.backButton}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        testID="welcome.button.back"
      >
        <CaretLeft size={20} color={colors.secondaryText} weight="bold" />
      </Pressable>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {/* Brand logo + headline */}
        <Animated.View
          entering={FadeInDown.duration(ENTER_MS).delay(0).easing(EASE_OUT)}
          style={styles.heroArea}
        >
          <RecallLogo size={28} />
          <Text style={styles.headline}>Study smarter,{'\n'}not harder.</Text>
          <Text style={styles.subheadline}>
            Built for students who want results, not just the feeling of studying.
          </Text>
        </Animated.View>

        {/* Feature list */}
        <Animated.View
          entering={FadeInDown.duration(ENTER_MS).delay(STAGGER_MS).easing(EASE_OUT)}
          style={styles.featureList}
        >
          {FEATURES.map(({ Icon, label }) => (
            <View key={label} style={styles.featureRow}>
              <View style={styles.featureIconWrap}>
                <Icon size={18} color={colors.primaryText} weight="fill" />
              </View>
              <Text style={styles.featureLabel}>{label}</Text>
            </View>
          ))}
        </Animated.View>
      </ScrollView>

      {/* CTA — pinned at bottom */}
      <Animated.View
        entering={FadeInDown.duration(ENTER_MS).delay(STAGGER_MS * 2).easing(EASE_OUT)}
      >
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleGetStarted}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Get started"
          testID="welcome.button.getStarted"
        >
          <Text style={styles.primaryButtonText}>Get Started</Text>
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
    backButton: {
      alignSelf: 'flex-start',
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    scrollContent: {
      flexGrow: 1,
      paddingTop: Spacing.md,
    },
    heroArea: {
      gap: Spacing.md,
    },
    headline: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    subheadline: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: 22,
    },
    featureList: {
      marginTop: Spacing.xl,
      gap: Spacing.md,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
    },
    featureIconWrap: {
      width: 36,
      height: 36,
      borderRadius: BorderRadius.sm,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    featureLabel: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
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
  });
