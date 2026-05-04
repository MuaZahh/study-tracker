import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowsCounterClockwise,
  BookOpen,
  CalendarCheck,
  ChartLineUp,
  Lightning,
  ListChecks,
} from 'phosphor-react-native';
import type { IconProps } from 'phosphor-react-native';
import Animated, { FadeInDown, Easing } from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { OnboardingScreenWrapper } from '@/src/components/onboarding/OnboardingScreenWrapper';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import {
  Typography,
  Spacing,
  BorderRadius,
  ThemeColors,
  FontFamily,
} from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const TOTAL_STEPS = 15;
const CURRENT_STEP = 8;
// Positioned between demo-flashcards and step6-boards
const NEXT_ROUTE = '/(auth)/onboarding/step6-boards' as const;
const BACK_ROUTE = '/(auth)/onboarding/demo-flashcards' as const;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_MS = 380;
const STAGGER_MS = 80;

type PhosphorIcon = React.ComponentType<IconProps>;

interface SolutionItem {
  readonly Icon: PhosphorIcon;
  readonly title: string;
  readonly body: string;
  readonly key: string;
}

const STRUGGLE_SOLUTIONS: Record<string, SolutionItem> = {
  procrastinate: {
    key: 'procrastinate',
    Icon: CalendarCheck,
    title: 'Stay consistent',
    body: 'Daily revision plans keep you accountable, even on busy days.',
  },
  forget_material: {
    key: 'forget_material',
    Icon: ArrowsCounterClockwise,
    title: 'Actually remember',
    body: 'Spaced repetition surfaces what needs review before you forget it.',
  },
  dont_know_where_to_start: {
    key: 'dont_know_where_to_start',
    Icon: ListChecks,
    title: 'Always know what\'s next',
    body: "Recall shows you exactly what to study each session — no guesswork.",
  },
  cant_stay_focused: {
    key: 'cant_stay_focused',
    Icon: Lightning,
    title: 'Study in focused bursts',
    body: 'Short, structured sessions beat marathon cramming every time.',
  },
};

const MOTIVATION_SOLUTIONS: Record<string, SolutionItem> = {
  family_proud: {
    key: 'motivation_progress',
    Icon: ChartLineUp,
    title: 'See your progress',
    body: "Track every session and watch your understanding grow. You'll have something to show for it.",
  },
  dream_uni: {
    key: 'motivation_progress',
    Icon: ChartLineUp,
    title: 'Build toward your goal',
    body: 'Past paper analysis and progress tracking show you exactly where you stand.',
  },
  prove_myself: {
    key: 'motivation_progress',
    Icon: ChartLineUp,
    title: 'Prove it with data',
    body: "Every session logged, every chapter tracked. You'll see exactly how far you've come.",
  },
  just_pass: {
    key: 'motivation_focus',
    Icon: ListChecks,
    title: 'Focus on what matters',
    body: "Recall highlights the topics that matter most so you don't waste time on the wrong things.",
  },
};

const ALWAYS_SHOWN: SolutionItem = {
  key: 'always',
  Icon: BookOpen,
  title: 'Everything in one place',
  body: 'Subjects, chapters, flashcards, and past papers — all organised for you.',
};

function buildSolutionItems(
  struggles: readonly string[],
  motivation: string | null,
): readonly SolutionItem[] {
  const items: SolutionItem[] = [];
  const seenKeys = new Set<string>();

  // Add struggle-specific solutions (max 2)
  for (const struggle of struggles) {
    if (items.length >= 2) break;
    const solution = STRUGGLE_SOLUTIONS[struggle];
    if (solution && !seenKeys.has(solution.key)) {
      items.push(solution);
      seenKeys.add(solution.key);
    }
  }

  // Add motivation-specific solution if not already covered
  const rawMotivation = motivation?.startsWith('other: ') ? null : motivation;
  if (rawMotivation) {
    const solution = MOTIVATION_SOLUTIONS[rawMotivation];
    if (solution && !seenKeys.has(solution.key) && items.length < 3) {
      items.push(solution);
      seenKeys.add(solution.key);
    }
  }

  // Always show the general one
  if (!seenKeys.has(ALWAYS_SHOWN.key)) {
    items.push(ALWAYS_SHOWN);
  }

  return items;
}

export default function PersonalizedSolutionScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useOnboarding();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const items = useMemo(
    () => buildSolutionItems(data.studyStruggles, data.studyMotivation),
    [data.studyStruggles, data.studyMotivation],
  );

  return (
    <OnboardingScreenWrapper
      progress={CURRENT_STEP / TOTAL_STEPS}
      headline={data.firstName ? `Here's how Recall helps you, ${data.firstName}.` : "Here's how Recall helps you."}
      onBack={() => router.push(BACK_ROUTE as never)}
      onContinue={() => router.push(NEXT_ROUTE)}
      continueLabel="Set up my subjects"
    >
      <View style={styles.list}>
        {items.map(({ Icon, title, body, key }, index) => (
          <Animated.View
            key={key}
            entering={FadeInDown.duration(ENTER_MS).delay(index * STAGGER_MS).easing(EASE_OUT)}
            style={styles.item}
          >
            <View style={styles.iconWrap}>
              <Icon size={ms(20)} color={colors.primaryText} weight="fill" />
            </View>
            <View style={styles.textArea}>
              <Text style={styles.itemTitle}>{title}</Text>
              <Text style={styles.itemBody}>{body}</Text>
            </View>
          </Animated.View>
        ))}
      </View>
    </OnboardingScreenWrapper>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    list: {
      gap: Spacing.md,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: Spacing.smd,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
    },
    iconWrap: {
      width: ms(36),
      height: ms(36),
      borderRadius: BorderRadius.sm,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    textArea: {
      flex: 1,
    },
    itemTitle: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    itemBody: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      lineHeight: ms(18, 0.3),
    },
  });
