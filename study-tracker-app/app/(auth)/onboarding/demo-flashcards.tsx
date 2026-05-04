import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingProgressBar } from '@/src/components/onboarding/OnboardingProgressBar';
import { OnboardingDemoCard } from '@/src/components/onboarding/OnboardingDemoCard';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { SecureStorage } from '@/src/lib/secureStorage';
import { supabase } from '@/src/lib/supabase';
import { computeBombshell, BombshellVariant } from '@/src/lib/bombshellStat';
import {
  BorderRadius,
  Spacing,
  ThemeColors,
  Typography,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 7;
const NEXT_ROUTE = '/(auth)/onboarding/personalized-solution' as const;
const BACK_ROUTE = '/(auth)/onboarding/bombshell' as const;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
// Per-user SecureStorage key. On shared devices (e.g. sibling lending),
// user A's review prompt must not suppress user B's.
const REVIEW_FLAG_KEY_PREFIX = 'onboarding.reviewPrompted';
const REVIEW_DELAY_MS = 1200;
const BACK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

interface DemoCard {
  readonly front: string;
  readonly back: string;
}

interface CalloutContent {
  readonly headline: string;
  readonly micro: string;
}

// ─── Card content builders ─────────────────────────────────────────────

const STRUGGLE_LABELS: Record<string, string> = {
  procrastinate: 'Procrastination',
  forget_material: 'Forgetting what you studied',
  dont_know_where_to_start: 'Not knowing where to start',
  cant_stay_focused: 'Staying focused',
};

function lowerFirst(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

function parseStruggle(raw: string): string | null {
  if (raw === 'other') return null;
  if (raw.startsWith('other: ')) {
    const text = raw.slice(7).trim().slice(0, 60);
    return text.length > 0 ? text : null;
  }
  return STRUGGLE_LABELS[raw] ?? null;
}

function joinList(items: readonly string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return `${items[0]}.`;
  if (items.length === 2) return `${items[0]} and ${lowerFirst(items[1])}.`;
  const last = items[items.length - 1];
  const middle = items.slice(1, -1).map(lowerFirst).join(', ');
  return `${items[0]}, ${middle}, and ${lowerFirst(last)}.`;
}

function buildStruggleCard(struggles: readonly string[]): DemoCard {
  const parsed = struggles
    .map(parseStruggle)
    .filter((x): x is string => x !== null)
    .slice(0, 3);

  if (parsed.length === 0) {
    return {
      front: 'The #1 thing students say they struggle with?',
      back: 'Forgetting what they studied.',
    };
  }

  return {
    front: 'You said you struggle most with...',
    back: joinList(parsed),
  };
}

function buildBombshellCard(variant: BombshellVariant): DemoCard {
  const QUESTION_BY_VARIANT: Record<string, string> = {
    reread_dominant:
      'Using re-reading — how many out of 10 chapters get forgotten in a month?',
    no_method_dominant:
      'With no system — how many out of 10 chapters get forgotten in a month?',
    mixed_weak:
      'With your current mix — how many out of 10 re-read chapters still fade?',
    passive_only:
      'Watching videos — how many out of 10 ideas are gone within a week?',
    practice_only:
      'Practice alone — how many out of 10 still fade without review?',
    flashcards_only: 'Cards without spacing — how many out of 10 still fade?',
    mixed_strong: 'Without a review schedule — how many out of 10 still leak?',
    default: 'How many facts out of 10 are forgotten within 24 hours?',
  };

  return {
    front: QUESTION_BY_VARIANT[variant.key] ?? QUESTION_BY_VARIANT.default,
    back: `${variant.bigNumber} out of 10`,
  };
}

const MOTIVATION_LABELS: Record<string, string> = {
  family_proud: 'Making my family proud.',
  dream_uni: 'Getting into my dream uni.',
  prove_myself: 'Proving I can do it.',
  just_pass: 'Just passing.',
};

function buildMotivationCard(motivation: string | null): DemoCard {
  let back: string;
  if (!motivation) {
    back = 'Making this work.';
  } else if (motivation.startsWith('other: ')) {
    const text = motivation.slice(7).trim().slice(0, 80);
    back = text.length > 0 ? text : 'Making this work.';
  } else {
    back = MOTIVATION_LABELS[motivation] ?? 'Making this work.';
  }

  return {
    front: 'You said what keeps you going is...',
    back,
  };
}

function buildCallout(gotItCount: number, firstName: string | null): CalloutContent {
  const micro =
    "You just used active recall on 3 cards — in under a minute. That's Recall's entire engine.";
  const v = firstName ? `${firstName}, ` : '';
  const cap = (s: string) => (firstName ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  switch (gotItCount) {
    case 3:
      return {
        headline: firstName
          ? `3 out of 3, ${firstName} — you clearly know your stuff. Recall keeps it that way, exam after exam.`
          : '3 out of 3 — you clearly know your stuff. Recall keeps it that way, exam after exam.',
        micro,
      };
    case 2:
      return {
        headline: firstName
          ? `${firstName}, you just got 2 out of 3 right. Recall helps you get all three.`
          : 'You just got 2 out of 3 right. Recall helps you get all three.',
        micro,
      };
    case 1:
      return {
        headline: firstName
          ? `Tricky, right ${firstName}? Recall makes it click — card by card.`
          : 'Tricky, right? Recall makes it click — card by card.',
        micro,
      };
    default:
      return {
        headline: firstName
          ? `Brand new to this, ${firstName}? Perfect. That's exactly what Recall is for.`
          : "Brand new to this? Perfect. That's exactly what Recall is for.",
        micro,
      };
  }
}

// ─── Review prompt (dynamic require, graceful no-op) ───────────────────

async function maybeRequestReview(): Promise<void> {
  try {
    // Scope the review flag per-user so a sibling on a shared device still
    // gets their own prompt. SecureStore keys cannot contain ':' — use dot.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const flagKey = `${REVIEW_FLAG_KEY_PREFIX}.${user.id}`;

    const flagged = await SecureStorage.getItem(flagKey);
    if (flagged) return;

    // In production Metro bundles the package must be installed — the
    // try/catch around `require` only guards against API shape changes
    // (e.g. isAvailableAsync missing on older native modules), NOT module
    // absence. To install: `npx expo install expo-store-review`.
    let StoreReview: {
      isAvailableAsync?: () => Promise<boolean>;
      requestReview?: () => Promise<void>;
    } | null = null;
    try {
      StoreReview = require('expo-store-review');
    } catch {
      return;
    }
    if (!StoreReview?.isAvailableAsync || !StoreReview.requestReview) return;

    const available = await StoreReview.isAvailableAsync();
    if (!available) return;

    await SecureStorage.setItem(flagKey, '1');
    await StoreReview.requestReview();
  } catch {
    // Onboarding must never block on review — swallow all errors.
  }
}

// ─── Screen ────────────────────────────────────────────────────────────

export default function DemoFlashcardsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const variant = useMemo(
    () => computeBombshell(data.revisionMethods, data.examFeeling, data.firstName),
    [data.revisionMethods, data.examFeeling],
  );

  const deck: readonly DemoCard[] = useMemo(
    () => [
      buildStruggleCard(data.studyStruggles),
      buildBombshellCard(variant),
      buildMotivationCard(data.studyMotivation),
    ],
    [data.studyStruggles, data.studyMotivation, variant],
  );
  const totalCards = deck.length;

  const [cardIndex, setCardIndex] = useState(0);
  const [gotItCount, setGotItCount] = useState(0);
  const [isInCallout, setIsInCallout] = useState(false);
  const reviewFiredRef = useRef(false);

  const handleSwipe = useCallback(
    (correct: boolean) => {
      if (correct) setGotItCount((c) => c + 1);

      const nextIndex = cardIndex + 1;
      if (nextIndex >= totalCards) {
        setIsInCallout(true);
        return;
      }
      setCardIndex(nextIndex);
    },
    [cardIndex, totalCards],
  );

  // Fire review modal once after callout mounts
  useEffect(() => {
    if (!isInCallout || reviewFiredRef.current) return;
    reviewFiredRef.current = true;
    const timer = setTimeout(() => {
      void maybeRequestReview();
    }, REVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isInCallout]);

  const handleBack = useDebouncePress(() => router.push(BACK_ROUTE));
  const handleContinue = useDebouncePress(() => router.push(NEXT_ROUTE));

  const callout = useMemo(() => buildCallout(gotItCount, data.firstName), [gotItCount, data.firstName]);

  return (
    <View style={[styles.container, { paddingBottom: bottomInset + Spacing.md }]}>
      {/* Top row — matches every other onboarding screen */}
      <View style={styles.topRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={BACK_HIT_SLOP}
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

      {!isInCallout ? (
        <View style={styles.body}>
          {/* Minimal instruction block — matches the bombshell-style rhythm
              (overline + paragraph). No counter, no progress bar, no pills —
              they don't fit this screen's emotional beat and add clutter. */}
          <View style={styles.instructions}>
            <Text style={styles.overline}>YOUR TURN</Text>
            <Text style={styles.instructionText}>
              Swipe right if you know it. Swipe left if you&apos;re still learning.
            </Text>
          </View>

          {/* Single-card swipe, purpose-built for this screen. `key` forces
              a full remount per card so each card owns its own animated
              state — no stack coordination, no stale refs between cards. */}
          <OnboardingDemoCard
            key={cardIndex}
            front={deck[cardIndex].front}
            back={deck[cardIndex].back}
            onResolved={handleSwipe}
          />
        </View>
      ) : (
        <View style={styles.calloutContainer}>
          <View style={styles.calloutCenter}>
            <Animated.Text
              entering={FadeInDown.duration(420).easing(EASE_OUT)}
              style={styles.calloutHeadline}
            >
              {callout.headline}
            </Animated.Text>
            <Animated.Text
              entering={FadeInDown.duration(420).delay(180).easing(EASE_OUT)}
              style={styles.calloutMicro}
            >
              {callout.micro}
            </Animated.Text>
          </View>

          <Animated.View entering={FadeIn.duration(400).delay(380).easing(EASE_OUT)}>
            <TouchableOpacity
              onPress={handleContinue}
              style={styles.continueButton}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Continue"
              testID="demoFlashcards.button.continue"
            >
              <Text style={styles.continueText}>Let's keep going</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md,
    },
    progressBarArea: {
      flex: 1,
      marginLeft: Spacing.smd,
    },
    body: {
      flex: 1,
    },
    instructions: {
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.lg,
      paddingBottom: Spacing.smd,
    },
    overline: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    instructionText: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
    },
    calloutContainer: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.xl,
    },
    calloutCenter: {
      flex: 1,
      justifyContent: 'center',
    },
    calloutHeadline: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    calloutMicro: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    continueText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
