import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { computeBombshell, BombshellVariant } from '@/src/lib/bombshellStat';
import {
  BorderRadius,
  FontFamily,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const TOTAL_STEPS = 13;
const CURRENT_STEP = 6;
const NEXT_ROUTE = '/(auth)/onboarding/personalized-solution' as const;
const BACK_ROUTE = '/(auth)/onboarding/step5-revision' as const;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

// Timeline (ms from mount)
const T_GRID_START = 500;
const T_GRID_STAGGER = 60;
const T_GRID_DIM = 1300;
const T_GRID_DIM_MS = 500;
const T_NUMBER_START = 1500;
const T_NUMBER_MS = 1000;
const T_UNIT_LINE = 2600;
const T_BARS_CARD = 2900;
const T_BAR_LEFT = 3050;
const T_BAR_LEFT_MS = 500;
const T_BAR_RIGHT = 3350;
const T_BAR_RIGHT_MS = 700;
const T_SUPPORT = 4150;
const T_FOOTER = 4350;

const GRID_SQUARE_COUNT = 10;
const GRID_SQUARE_SIZE = ms(26);
const GRID_SQUARE_GAP = ms(6);

export default function BombshellScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const variant = useMemo(
    () => computeBombshell(data.revisionMethods, data.examFeeling),
    [data.revisionMethods, data.examFeeling],
  );

  const dimProgress = useSharedValue(0);
  const countValue = useSharedValue(0);
  const leftBarProgress = useSharedValue(0);
  const rightBarProgress = useSharedValue(0);

  useEffect(() => {
    dimProgress.value = withDelay(
      T_GRID_DIM,
      withTiming(1, { duration: T_GRID_DIM_MS, easing: EASE_OUT }),
    );
    countValue.value = withDelay(
      T_NUMBER_START,
      withTiming(variant.bigNumber, { duration: T_NUMBER_MS, easing: EASE_OUT }),
    );
    leftBarProgress.value = withDelay(
      T_BAR_LEFT,
      withTiming(variant.leftBar.pct / 100, {
        duration: T_BAR_LEFT_MS,
        easing: EASE_OUT,
      }),
    );
    rightBarProgress.value = withDelay(
      T_BAR_RIGHT,
      withTiming(variant.rightBar.pct / 100, {
        duration: T_BAR_RIGHT_MS,
        easing: EASE_OUT,
      }),
    );

    // Haptic tick as the number lands
    const hapticTimer = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {
        /* silently ignore unsupported platforms */
      });
    }, T_NUMBER_START + T_NUMBER_MS - 120);

    return () => clearTimeout(hapticTimer);
  }, [variant, dimProgress, countValue, leftBarProgress, rightBarProgress]);

  const animatedNumberProps = useAnimatedProps(
    () =>
      ({
        text: `${Math.round(countValue.value)}`,
      }) as never,
  );

  const leftBarStyle = useAnimatedStyle(() => ({
    width: `${leftBarProgress.value * 100}%`,
  }));

  const rightBarStyle = useAnimatedStyle(() => ({
    width: `${rightBarProgress.value * 100}%`,
  }));

  const handleBack = () => router.push(BACK_ROUTE);
  const handleContinue = () => router.push(NEXT_ROUTE);

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline={variant.headline}
      subtitle={variant.subtitle}
      onBack={handleBack}
      onContinue={handleContinue}
      continueLabel="Show me how"
    >
      <View style={styles.content}>
        {/* Chapter grid — 10 squares, forgottenCount fade + shrink */}
        <View style={styles.gridRow}>
          {Array.from({ length: GRID_SQUARE_COUNT }).map((_, index) => (
            <ChapterSquare
              key={index}
              index={index}
              isForgotten={index < variant.forgottenCount}
              dimProgress={dimProgress}
              colors={colors}
              styles={styles}
            />
          ))}
        </View>

        {/* Big count-up number */}
        <View style={styles.numberBlock}>
          <AnimatedTextInput
            animatedProps={animatedNumberProps}
            editable={false}
            defaultValue="0"
            underlineColorAndroid="transparent"
            pointerEvents="none"
            style={styles.bigNumber}
            accessibilityLabel={`${variant.bigNumber}`}
          />
          <Animated.Text
            entering={FadeInDown.duration(400).delay(T_UNIT_LINE).easing(EASE_OUT)}
            style={styles.unitLine}
          >
            {variant.unitLine}
          </Animated.Text>
        </View>

        {/* Retention comparison card */}
        <Animated.View
          entering={FadeInDown.duration(400).delay(T_BARS_CARD).easing(EASE_OUT)}
          style={styles.barsCard}
        >
          <View style={styles.barRow}>
            <Text style={styles.barLabel}>{variant.leftBar.label}</Text>
            <Text style={[styles.barPct, styles.barPctWeak]}>
              {variant.leftBar.pct}%
            </Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, styles.barFillWeak, leftBarStyle]} />
          </View>

          <View style={[styles.barRow, { marginTop: Spacing.md }]}>
            <Text style={styles.barLabel}>{variant.rightBar.label}</Text>
            <Text style={[styles.barPct, styles.barPctStrong]}>
              {variant.rightBar.pct}%
            </Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, styles.barFillStrong, rightBarStyle]} />
          </View>
        </Animated.View>

        {/* Support sentence */}
        <Animated.Text
          entering={FadeInDown.duration(400).delay(T_SUPPORT).easing(EASE_OUT)}
          style={styles.supportText}
        >
          {variant.supportText}
        </Animated.Text>

        {/* Ebbinghaus footer anchor */}
        <Animated.Text
          entering={FadeInDown.duration(400).delay(T_FOOTER).easing(EASE_OUT)}
          style={styles.footerText}
        >
          Based on the Ebbinghaus forgetting curve.
        </Animated.Text>
      </View>
    </OnboardingScreenWrapper>
  );
}

interface ChapterSquareProps {
  readonly index: number;
  readonly isForgotten: boolean;
  readonly dimProgress: ReturnType<typeof useSharedValue<number>>;
  readonly colors: ThemeColors;
  readonly styles: ReturnType<typeof createStyles>;
}

function ChapterSquare({
  index,
  isForgotten,
  dimProgress,
  styles,
}: ChapterSquareProps) {
  const dimStyle = useAnimatedStyle(() => {
    if (!isForgotten) {
      return { opacity: 1, transform: [{ scale: 1 }] };
    }
    return {
      opacity: interpolate(dimProgress.value, [0, 1], [1, 0.18]),
      transform: [{ scale: interpolate(dimProgress.value, [0, 1], [1, 0.88]) }],
    };
  });

  return (
    <Animated.View
      entering={FadeIn.duration(260).delay(T_GRID_START + index * T_GRID_STAGGER).easing(EASE_OUT)}
      style={[styles.square, dimStyle]}
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    content: {
      paddingTop: Spacing.md,
    },
    gridRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: GRID_SQUARE_GAP,
      marginBottom: Spacing.xl,
    },
    square: {
      width: GRID_SQUARE_SIZE,
      height: GRID_SQUARE_SIZE,
      borderRadius: BorderRadius.sm,
      backgroundColor: colors.accent,
    },
    numberBlock: {
      alignItems: 'center',
      marginBottom: Spacing.xl,
    },
    bigNumber: {
      ...Typography.display,
      color: colors.primaryText,
      textAlign: 'center',
      padding: 0,
      margin: 0,
      minWidth: ms(120),
    },
    unitLine: {
      ...Typography.bodyLead,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.sm,
    },
    barsCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.md,
      marginBottom: Spacing.md,
    },
    barRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: Spacing.sm,
    },
    barLabel: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      fontFamily: FontFamily.semiBold,
    },
    barPct: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.bold,
    },
    barPctWeak: {
      color: colors.red,
    },
    barPctStrong: {
      color: colors.green,
    },
    barTrack: {
      height: ms(10),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: BorderRadius.full,
    },
    barFillWeak: {
      backgroundColor: colors.red,
    },
    barFillStrong: {
      backgroundColor: colors.green,
    },
    supportText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      lineHeight: ms(20, 0.3),
      marginBottom: Spacing.smd,
    },
    footerText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      fontStyle: 'italic',
    },
  });
