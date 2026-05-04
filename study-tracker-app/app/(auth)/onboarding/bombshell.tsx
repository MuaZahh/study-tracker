import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { computeBombshell } from '@/src/lib/bombshellStat';
import {
  BorderRadius,
  FontFamily,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';
import { ms, SCREEN_WIDTH } from '@/src/constants/responsive';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 6;
const NEXT_ROUTE = '/(auth)/onboarding/demo-flashcards' as const;
const BACK_ROUTE = '/(auth)/onboarding/step5-revision' as const;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedLine = Animated.createAnimatedComponent(Line);

// Chart geometry — sized to the content column
const CHART_WIDTH = Math.min(SCREEN_WIDTH - Spacing.lg * 2, ms(340));
const CHART_HEIGHT = ms(160);
const PAD_X = ms(8);
const PAD_TOP = ms(12);
const PAD_BOTTOM = ms(16);
const CURVE_W = CHART_WIDTH - PAD_X * 2;
const CURVE_H = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

// Ebbinghaus-shaped cubic: steep drop then level off near the floor
const X_START = PAD_X;
const Y_START = PAD_TOP;
const X_END = PAD_X + CURVE_W;
const Y_END = PAD_TOP + CURVE_H * 0.9;
const CP1_X = PAD_X + CURVE_W * 0.12;
const CP1_Y = PAD_TOP + CURVE_H * 0.78;
const CP2_X = PAD_X + CURVE_W * 0.55;
const CP2_Y = PAD_TOP + CURVE_H * 0.92;
const CURVE_PATH = `M ${X_START},${Y_START} C ${CP1_X},${CP1_Y} ${CP2_X},${CP2_Y} ${X_END},${Y_END}`;

// strokeDasharray value large enough to comfortably cover the curve's arc length
const CURVE_DASH = CURVE_W * 1.6;

// Reference line for "with review" — sits near the top
const WITH_REVIEW_Y = PAD_TOP + CURVE_H * 0.08;

// Timeline (ms from mount) — retimed from ~4.7s → ~1.4s
const T_CURVE = 100;
const T_CURVE_MS = 700;
const T_NUMBER = 400;
const T_NUMBER_MS = 500;
const T_WITH_REVIEW = 800;
const T_BARS = 900;
const T_SUPPORT = 1050;
const T_FOOTER = 1200;

export default function BombshellScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const variant = useMemo(
    () => computeBombshell(data.revisionMethods, data.examFeeling, data.firstName),
    [data.revisionMethods, data.examFeeling],
  );

  const curveProgress = useSharedValue(0);
  const countValue = useSharedValue(0);
  const reviewOpacity = useSharedValue(0);
  const leftBarProgress = useSharedValue(0);
  const rightBarProgress = useSharedValue(0);

  useEffect(() => {
    curveProgress.value = withDelay(
      T_CURVE,
      withTiming(1, { duration: T_CURVE_MS, easing: EASE_OUT }),
    );
    countValue.value = withDelay(
      T_NUMBER,
      withTiming(variant.bigNumber, { duration: T_NUMBER_MS, easing: EASE_OUT }),
    );
    reviewOpacity.value = withDelay(
      T_WITH_REVIEW,
      withTiming(1, { duration: 220, easing: EASE_OUT }),
    );
    leftBarProgress.value = withDelay(
      T_BARS,
      withTiming(variant.leftBar.pct / 100, { duration: 500, easing: EASE_OUT }),
    );
    rightBarProgress.value = withDelay(
      T_BARS + 150,
      withTiming(variant.rightBar.pct / 100, { duration: 500, easing: EASE_OUT }),
    );

    // Haptic tick as the number lands
    const hapticTimer = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {
        /* silently ignore unsupported platforms */
      });
    }, T_NUMBER + T_NUMBER_MS - 80);

    return () => clearTimeout(hapticTimer);
  }, [variant, curveProgress, countValue, reviewOpacity, leftBarProgress, rightBarProgress]);

  const curveAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CURVE_DASH * (1 - curveProgress.value),
  }));

  const reviewLineAnimatedProps = useAnimatedProps(() => ({
    opacity: reviewOpacity.value,
  }));

  const reviewLabelStyle = useAnimatedStyle(() => ({
    opacity: reviewOpacity.value,
  }));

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

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline={variant.headline}
      subtitle={variant.subtitle}
      onBack={() => router.push(BACK_ROUTE)}
      onContinue={() => router.push(NEXT_ROUTE)}
      continueLabel="Show me how"
    >
      <View style={styles.content}>
        {/* Forgetting curve */}
        <View style={styles.chartWrap}>
          <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
            {/* "With review" reference line (dashed, green) */}
            <AnimatedLine
              x1={X_START}
              y1={WITH_REVIEW_Y}
              x2={X_END}
              y2={WITH_REVIEW_Y}
              stroke={colors.green}
              strokeWidth={2}
              strokeDasharray="4 6"
              animatedProps={reviewLineAnimatedProps}
            />
            {/* Main forgetting curve (red) */}
            <AnimatedPath
              d={CURVE_PATH}
              stroke={colors.red}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${CURVE_DASH} ${CURVE_DASH}`}
              animatedProps={curveAnimatedProps}
            />
          </Svg>

          {/* "With review" tag anchored to the dashed line */}
          <Animated.View style={[styles.reviewTag, reviewLabelStyle]} pointerEvents="none">
            <View style={[styles.reviewDot, { backgroundColor: colors.green }]} />
            <Text style={[styles.reviewTagText, { color: colors.green }]}>With review</Text>
          </Animated.View>

          {/* Axis labels */}
          <View style={styles.axisRow}>
            <Text style={styles.axisText}>Now</Text>
            <Text style={styles.axisText}>Tomorrow</Text>
          </View>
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
            entering={FadeInDown.duration(260).delay(T_NUMBER + T_NUMBER_MS - 100).easing(EASE_OUT)}
            style={styles.unitLine}
          >
            {variant.unitLine}
          </Animated.Text>
        </View>

        {/* Retention comparison card */}
        <Animated.View
          entering={FadeInDown.duration(300).delay(T_BARS).easing(EASE_OUT)}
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
          entering={FadeInDown.duration(300).delay(T_SUPPORT).easing(EASE_OUT)}
          style={styles.supportText}
        >
          {variant.supportText}
        </Animated.Text>

        {/* Ebbinghaus footer anchor */}
        <Animated.Text
          entering={FadeInDown.duration(300).delay(T_FOOTER).easing(EASE_OUT)}
          style={styles.footerText}
        >
          Based on the Ebbinghaus forgetting curve.
        </Animated.Text>
      </View>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    content: {
      paddingTop: Spacing.md,
    },
    chartWrap: {
      alignItems: 'center',
      marginBottom: Spacing.lg,
    },
    axisRow: {
      width: CHART_WIDTH,
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: PAD_X,
      marginTop: Spacing.xs,
    },
    axisText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    reviewTag: {
      position: 'absolute',
      top: WITH_REVIEW_Y - ms(10),
      right: PAD_X + Spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      paddingHorizontal: Spacing.sm,
      paddingVertical: ms(2),
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.full,
    },
    reviewDot: {
      width: ms(6),
      height: ms(6),
      borderRadius: ms(3),
    },
    reviewTagText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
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
