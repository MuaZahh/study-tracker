# Flashcard Study Screen Redesign — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the tap-to-grade flashcard study UX with a Quizlet-inspired swipe-to-sort system featuring color-coded counters, swipe animations, an options sheet, and a redesigned completion screen.

**Architecture:** The 832-line `study-flashcards.tsx` monolith gets decomposed into focused components: a `SwipeableCard` (gesture + animation), `SortingCounters` (orange/green pills), `StudyOptionsSheet` (settings bottom sheet), and a redesigned `StudySummary` (3-tier CTAs). The existing data model, grading logic, and bulk-save remain unchanged — only the UI layer changes.

**Tech Stack:** React Native 0.81, Expo Router, Reanimated 4.1 (`useSharedValue`, `useAnimatedStyle`, `withSpring`, `withTiming`, `interpolate`), Gesture Handler 2.28 (`Gesture.Pan`, `GestureDetector`), phosphor-react-native icons, existing design tokens from `src/constants/theme.ts`.

---

## File Structure

| Action | File | Responsibility |
|--------|------|---------------|
| Create | `src/components/study/SwipeableCard.tsx` | Pan gesture, rotation, colored border, direction label, tap-to-flip, stacked card underneath |
| Create | `src/components/study/SortingCounters.tsx` | Orange/green pill badges with animated +1 |
| Create | `src/components/study/StudyOptionsSheet.tsx` | Bottom sheet: shuffle, card orientation, restart |
| Create | `src/components/study/StudySummary.tsx` | Completion screen: donut, motivational text, 3-tier CTAs |
| Modify | `app/(tabs)/(home)/study-flashcards.tsx` | Orchestrator: replace inline card/buttons/summary with new components |

All new files go in `src/components/study/` — a new directory for study-mode components (separating from `src/components/subject/` which is for subject-detail views).

---

## Task 1: Create SortingCounters Component

**Files:**
- Create: `src/components/study/SortingCounters.tsx`

This is the simplest component — pure display with animated +1. Build it first so it's ready when wiring the main screen.

- [ ] **Step 1: Create the component file**

```tsx
// src/components/study/SortingCounters.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  withDelay,
  runOnJS,
} from 'react-native-reanimated';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface SortingCountersProps {
  knowCount: number;
  learningCount: number;
}

export function SortingCounters({ knowCount, learningCount }: SortingCountersProps) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      {/* Left — Still Learning (orange) */}
      <View style={[styles.pill, { backgroundColor: colors.orangeDim }]}>
        <Text style={[styles.pillText, { color: colors.orange }]}>
          {learningCount}
        </Text>
      </View>

      {/* Right — Know (green) */}
      <View style={[styles.pill, { backgroundColor: colors.greenDim }]}>
        <Text style={[styles.pillText, { color: colors.green }]}>
          {knowCount}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      marginTop: Spacing.sm,
    },
    pill: {
      minWidth: ms(36),
      paddingHorizontal: Spacing.smd,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillText: {
      ...Typography.caption,
      fontFamily: FontFamily.bold,
    },
  });
```

- [ ] **Step 2: Verify it renders**

Import in `study-flashcards.tsx` temporarily above the progress bar to confirm it renders two colored pills:

```tsx
import { SortingCounters } from '@/src/components/study/SortingCounters';
// ... in JSX, after progressBarTrack:
<SortingCounters knowCount={knowCount} learningCount={learningCount} />
```

Run: `npx expo start --clear` and navigate to study flashcards. Confirm two pills (orange left, green right) appear below the progress bar.

- [ ] **Step 3: Commit**

```bash
git add src/components/study/SortingCounters.tsx
git commit -m "feat: add SortingCounters component (orange/green pill badges)"
```

---

## Task 2: Create SwipeableCard Component

**Files:**
- Create: `src/components/study/SwipeableCard.tsx`

This is the core interaction change. The card must:
- Support **tap to flip** (3D Y-axis rotation, existing spring animation)
- Support **horizontal pan gesture** for swiping left/right
- Show **rotation** (15-20deg) following finger
- Show **colored border** (orange left, green right) with opacity scaling
- Show **direction label** ("Know" / "Still Learning") on the card
- Show **next card underneath** (stacked deck)
- **Spring back** if swipe threshold not met
- **Animate out** and call `onSwipe(direction)` if threshold met
- Tap and pan must not conflict (tap = stationary, pan = horizontal movement)

- [ ] **Step 1: Create SwipeableCard with pan gesture + flip**

```tsx
// src/components/study/SwipeableCard.tsx
import React, { useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  runOnJS,
  Extrapolation,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sw, sh, SCREEN_WIDTH } from '@/src/constants/responsive';
import type { Flashcard } from '@/src/types/database';

// ── Constants ──
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.3;      // 30% of screen to commit
const SWIPE_VELOCITY_THRESHOLD = 500;              // Fast fling commits regardless of position
const SWIPE_OUT_DURATION = 250;                     // ms to animate card off screen
const MAX_ROTATION = 18;                            // degrees at full swipe
const CARD_OUT_X = SCREEN_WIDTH * 1.2;             // off-screen X position

// Dynamic text size (ported from existing code)
function dynamicTextStyle(length: number) {
  if (length <= 30) return { fontSize: ms(24, 0.3), lineHeight: ms(32, 0.3) };
  if (length <= 80) return { fontSize: ms(20, 0.3), lineHeight: ms(28, 0.3) };
  if (length <= 140) return { fontSize: ms(17, 0.3), lineHeight: ms(25, 0.3) };
  return {};
}

interface SwipeableCardProps {
  card: Flashcard;
  nextCard: Flashcard | null;     // card underneath (stacked deck visual)
  onSwipe: (correct: boolean) => void;
  cardOrientation: 'front' | 'back'; // which side is shown first
}

export function SwipeableCard({ card, nextCard, onSwipe, cardOrientation }: SwipeableCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // ── Animation values ──
  const translateX = useSharedValue(0);
  const spin = useSharedValue(0); // 0 = front, 1 = back
  const hasFlipped = useSharedValue(false);
  const isAnimatingOut = useSharedValue(false);

  // ── Cleanup: cancel animations on unmount ──
  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, []);

  // ── Flip logic ──
  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    hasFlipped.value = true;
    spin.value = withSpring(spin.value === 0 ? 1 : 0, { damping: 70, stiffness: 400 });
  }, []);

  // ── Handle swipe completion ──
  const handleSwipeComplete = useCallback((correct: boolean) => {
    onSwipe(correct);
  }, [onSwipe]);

  // ── Pan gesture ──
  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])  // Only activate after 15px horizontal movement (prevents conflict with tap)
    .failOffsetY([-10, 10])    // Fail if vertical movement detected first
    .onUpdate((e) => {
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (isAnimatingOut.value) return;

      const shouldSwipe =
        Math.abs(e.translationX) > SWIPE_THRESHOLD ||
        Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

      if (!shouldSwipe || !hasFlipped.value) {
        // Spring back
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
        return;
      }

      const direction = e.translationX > 0 ? 1 : -1; // 1 = right (know), -1 = left (learning)
      isAnimatingOut.value = true;

      translateX.value = withTiming(
        direction * CARD_OUT_X,
        { duration: SWIPE_OUT_DURATION, easing: Easing.bezier(0.23, 1, 0.32, 1) },
        () => {
          runOnJS(handleSwipeComplete)(direction === 1);
        }
      );
    });

  // ── Tap gesture (for flipping) ──
  const tapGesture = Gesture.Tap().onEnd(() => {
    flipCard();
  });

  // Exclusive: pan has priority (activates after 15px horizontal movement).
  // If pan stays undecided (tap-like touch), falls through to tap gesture.
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Animated styles ──

  // Main card: translateX + rotation
  const cardAnimatedStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      translateX.value,
      [-SCREEN_WIDTH * 0.5, 0, SCREEN_WIDTH * 0.5],
      [-MAX_ROTATION, 0, MAX_ROTATION],
      Extrapolation.CLAMP
    );
    return {
      transform: [
        { translateX: translateX.value },
        { rotate: `${rotation}deg` },
      ],
    };
  });

  // Front face 3D flip
  const frontFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Back face 3D flip
  const backFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden' as const,
    };
  });

  // Separate border overlays for smooth direction transitions
  const greenBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD], [0, 0.3, 0.8], Extrapolation.CLAMP);
    return {
      borderWidth: 3,
      borderColor: colors.green,
      opacity: Math.max(0, opacity),
    };
  });

  const orangeBorderStyle = useAnimatedStyle(() => {
    const opacity = interpolate(translateX.value, [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0], [0.8, 0.3, 0], Extrapolation.CLAMP);
    return {
      borderWidth: 3,
      borderColor: colors.orange,
      opacity: Math.max(0, opacity),
    };
  });

  // Direction label ("Know" / "Still Learning")
  const knowLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD * 0.6], [0, 0, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  const learningLabelStyle = useAnimatedStyle(() => {
    const opacity = interpolate(translateX.value, [-SWIPE_THRESHOLD * 0.6, -SWIPE_THRESHOLD * 0.3, 0], [1, 0, 0], Extrapolation.CLAMP);
    return { opacity };
  });

  // Hint text (tap to flip)
  const frontHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0, 0.3, 0.5], [1, 0, 0]),
  }));
  const backHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spin.value, [0.5, 0.7, 1], [0, 0, 1]),
  }));

  // Next card underneath (static, slightly scaled down)
  const nextCardStyle = useAnimatedStyle(() => {
    const scale = interpolate(
      Math.abs(translateX.value),
      [0, SWIPE_THRESHOLD],
      [0.95, 1],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale }] };
  });

  // ── Determine which content shows on front vs back ──
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const frontLabel = cardOrientation === 'front' ? 'FRONT' : 'BACK';
  const backLabel = cardOrientation === 'front' ? 'BACK' : 'FRONT';
  const showNoAnswer = !backContent.trim();

  return (
    <View style={styles.container}>
      {/* Next card (underneath, non-interactive) */}
      {nextCard && (
        <Animated.View style={[styles.card, styles.nextCard, nextCardStyle]}>
          <View style={styles.cardLabelRow}>
            <Text style={styles.cardSideLabel}>{frontLabel}</Text>
            <View style={styles.cardLabelDivider} />
          </View>
          <Text style={[styles.cardText, dynamicTextStyle(
            cardOrientation === 'front' ? nextCard.front.length : (nextCard.back || '').length
          )]} numberOfLines={3}>
            {cardOrientation === 'front' ? nextCard.front : (nextCard.back || nextCard.front)}
          </Text>
        </Animated.View>
      )}

      {/* Main card (swipeable + flippable) */}
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.cardOuter, cardAnimatedStyle]}>
          {/* Colored border overlays (separate for smooth direction transitions) */}
          <Animated.View style={[styles.borderOverlay, greenBorderStyle]} />
          <Animated.View style={[styles.borderOverlay, orangeBorderStyle]} />

          {/* Direction labels */}
          <Animated.View style={[styles.directionLabel, styles.directionLabelRight, knowLabelStyle]}>
            <Text style={[styles.directionLabelText, { color: colors.green }]}>Know</Text>
          </Animated.View>
          <Animated.View style={[styles.directionLabel, styles.directionLabelLeft, learningLabelStyle]}>
            <Text style={[styles.directionLabelText, { color: colors.orange }]}>Still Learning</Text>
          </Animated.View>

          {/* Front face */}
          <Animated.View style={[styles.card, styles.cardFront, frontFlipStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>{frontLabel}</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
              <Text style={[styles.cardText, dynamicTextStyle(frontContent.length)]}>{frontContent}</Text>
            </ScrollView>
          </Animated.View>

          {/* Back face */}
          <Animated.View style={[styles.card, styles.cardBack, backFlipStyle]}>
            <View style={styles.cardLabelRow}>
              <Text style={styles.cardSideLabel}>{backLabel}</Text>
              <View style={styles.cardLabelDivider} />
            </View>
            <ScrollView contentContainerStyle={styles.cardScrollContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
              {showNoAnswer ? (
                <Text style={styles.noAnswerText}>No answer added</Text>
              ) : (
                <Text style={[styles.cardText, dynamicTextStyle(backContent.length)]}>{backContent}</Text>
              )}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      {/* Tap hints */}
      <View style={styles.tapHintContainer}>
        <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, frontHintStyle]}>
          Tap card to reveal answer
        </Animated.Text>
        <Animated.Text style={[styles.tapHint, styles.tapHintAbsolute, backHintStyle]}>
          Swipe right for Know, left for Still Learning
        </Animated.Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    cardOuter: {
      flex: 1,
      maxWidth: '92%',
      width: '100%',
      alignSelf: 'center',
    },
    borderOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BorderRadius.xxl,
      zIndex: 10,
      pointerEvents: 'none',
    },
    directionLabel: {
      position: 'absolute',
      top: Spacing.xl,
      zIndex: 11,
      pointerEvents: 'none',
    },
    directionLabelRight: {
      right: Spacing.lg,
    },
    directionLabelLeft: {
      left: Spacing.lg,
    },
    directionLabelText: {
      ...Typography.h2,
      fontFamily: FontFamily.extraBold,
    },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xxl,
      paddingTop: Spacing.xl,
      paddingBottom: Spacing.lg,
      paddingHorizontal: Spacing.lg,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 8,
    },
    cardFront: {},
    cardBack: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
    },
    nextCard: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      maxWidth: '92%',
      alignSelf: 'center',
      opacity: 0.6,
    },
    cardLabelRow: {
      marginBottom: Spacing.smd,
    },
    cardSideLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },
    cardLabelDivider: {
      height: 1,
      backgroundColor: colors.border,
    },
    cardScrollContent: {
      flexGrow: 1,
      alignItems: 'flex-start',
    },
    cardText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'left',
      lineHeight: ms(24, 0.3),
    },
    noAnswerText: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'left',
    },
    tapHintContainer: {
      height: sh(20),
      marginTop: Spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tapHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    tapHintAbsolute: {
      position: 'absolute',
    },
  });
```

- [ ] **Step 2: Verify the component compiles**

Run: `cd study-tracker-app && npx tsc --noEmit`

Fix any type errors. Key things to check:
- `SCREEN_WIDTH` is exported from `src/constants/responsive.ts` (check with grep)
- `Extrapolation` is exported from `react-native-reanimated`

- [ ] **Step 3: Commit**

```bash
git add src/components/study/SwipeableCard.tsx
git commit -m "feat: add SwipeableCard component with swipe-to-sort and tap-to-flip"
```

---

## Task 3: Create StudyOptionsSheet Component

**Files:**
- Create: `src/components/study/StudyOptionsSheet.tsx`

Bottom sheet with shuffle toggle, card orientation segmented control, and restart action.

- [ ] **Step 1: Create the component**

```tsx
// src/components/study/StudyOptionsSheet.tsx
import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Shuffle, ArrowCounterClockwise } from 'phosphor-react-native';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

type CardOrientation = 'front' | 'back';

interface StudyOptionsSheetProps {
  visible: boolean;
  onClose: () => void;
  shuffled: boolean;
  onToggleShuffle: () => void;
  cardOrientation: CardOrientation;
  onChangeOrientation: (orientation: CardOrientation) => void;
  onRestart: () => void;
}

export function StudyOptionsSheet({
  visible,
  onClose,
  shuffled,
  onToggleShuffle,
  cardOrientation,
  onChangeOrientation,
  onRestart,
}: StudyOptionsSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Options</Text>

      {/* Shuffle toggle */}
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.iconButton, shuffled && { backgroundColor: colors.accentDim }]}
          onPress={onToggleShuffle}
          activeOpacity={0.7}
        >
          <Shuffle
            size={ms(22)}
            color={shuffled ? colors.accent : colors.secondaryText}
            weight={shuffled ? 'bold' : 'regular'}
          />
        </TouchableOpacity>
        <Text style={styles.rowLabel}>Shuffle</Text>
      </View>

      {/* Card Orientation */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>CARD ORIENTATION</Text>
        <Text style={styles.sectionHint}>Which side shows first</Text>
        <View style={styles.segmentedControl}>
          <TouchableOpacity
            style={[styles.segment, cardOrientation === 'front' && styles.segmentActive]}
            onPress={() => onChangeOrientation('front')}
            activeOpacity={0.7}
          >
            <Text style={[styles.segmentText, cardOrientation === 'front' && styles.segmentTextActive]}>
              Front
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segment, cardOrientation === 'back' && styles.segmentActive]}
            onPress={() => onChangeOrientation('back')}
            activeOpacity={0.7}
          >
            <Text style={[styles.segmentText, cardOrientation === 'back' && styles.segmentTextActive]}>
              Back
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Restart */}
      <TouchableOpacity style={styles.restartRow} onPress={onRestart} activeOpacity={0.7}>
        <ArrowCounterClockwise size={ms(18)} color={colors.orange} />
        <Text style={styles.restartText}>Restart Flashcards</Text>
      </TouchableOpacity>
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.lg,
    },
    iconButton: {
      width: ms(44),
      height: ms(44),
      borderRadius: ms(22),
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },
    section: {
      marginBottom: Spacing.lg,
    },
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },
    sectionHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.smd,
    },
    segmentedControl: {
      flexDirection: 'row',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: 3,
    },
    segment: {
      flex: 1,
      paddingVertical: Spacing.sm,
      alignItems: 'center',
      borderRadius: BorderRadius.sm,
    },
    segmentActive: {
      backgroundColor: colors.accent,
    },
    segmentText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    segmentTextActive: {
      color: colors.accentText,
      fontFamily: FontFamily.semiBold,
    },
    restartRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    restartText: {
      ...Typography.body,
      color: colors.orange,
      fontFamily: FontFamily.semiBold,
    },
  });
```

- [ ] **Step 2: Verify it compiles**

Run: `cd study-tracker-app && npx tsc --noEmit`

Check that `Shuffle` and `ArrowCounterClockwise` exist in phosphor-react-native. If not, use `ShuffleSimple` and `ArrowClockwise` respectively.

- [ ] **Step 3: Commit**

```bash
git add src/components/study/StudyOptionsSheet.tsx
git commit -m "feat: add StudyOptionsSheet with shuffle, orientation, restart"
```

---

## Task 4: Create StudySummary Component

**Files:**
- Create: `src/components/study/StudySummary.tsx`

Redesigned completion screen with:
- Varied motivational headlines
- Donut chart (ported from existing)
- "Known" (green) / "Still Learning" (orange) stat cards
- Three-tier CTA: "Review N weak terms" (primary) > "Restart" (secondary) > "Back to Subject" (tertiary)

- [ ] **Step 1: Create the component**

```tsx
// src/components/study/StudySummary.tsx
import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { ArrowCounterClockwise, Cards } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

// ── Donut constants ──
const DONUT_SIZE = ms(160);
const DONUT_STROKE = ms(14);
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_CX = DONUT_SIZE / 2;
const DONUT_CY = DONUT_SIZE / 2;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_R;

// ── Motivational messages ──
const ENCOURAGEMENT_HIGH = [
  "You're doing brilliantly! Keep it up!",
  "Outstanding! You've mastered almost everything.",
  "Incredible session — keep that momentum going!",
];
const ENCOURAGEMENT_MID = [
  "Good progress — review the tough terms soon.",
  "You're getting there! Focus on the weak spots.",
  "Solid effort — a quick review will lock it in.",
];
const ENCOURAGEMENT_LOW = [
  "Keep practising — you'll get there!",
  "Every session counts. Try reviewing the weak terms.",
  "Don't give up — repetition is the key to mastery.",
];

function pickEncouragement(pct: number): string {
  const pool = pct >= 80 ? ENCOURAGEMENT_HIGH : pct >= 50 ? ENCOURAGEMENT_MID : ENCOURAGEMENT_LOW;
  return pool[Math.floor(Math.random() * pool.length)];
}

interface StudySummaryProps {
  correct: number;
  weak: number;
  total: number;
  pct: number;
  saving: boolean;
  onSave: () => void;
  onRestart: () => void;
  onGoBack: () => void;
  onReviewWeak: () => void; // review only weak terms
}

export function StudySummary({
  correct, weak, total, pct, saving,
  onSave, onRestart, onGoBack, onReviewWeak,
}: StudySummaryProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const encouragement = useMemo(() => pickEncouragement(pct), [pct]);

  // Donut arcs
  const greenPortion = total > 0 ? correct / total : 0;
  const orangePortion = total > 0 ? weak / total : 0;
  const greenDashoffset = DONUT_CIRCUMFERENCE * (1 - greenPortion);
  const orangeDashoffset = DONUT_CIRCUMFERENCE * (1 - orangePortion);
  const orangeRotation = -90 + greenPortion * 360;

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Motivational headline */}
        <Text style={styles.headline}>{encouragement}</Text>

        {/* Donut chart */}
        <View style={styles.donutContainer}>
          <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
            <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.track} strokeWidth={DONUT_STROKE} />
            {greenPortion > 0 && (
              <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.green} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRCUMFERENCE} strokeDashoffset={greenDashoffset} rotation={-90} origin={`${DONUT_CX}, ${DONUT_CY}`} />
            )}
            {orangePortion > 0 && (
              <SvgCircle cx={DONUT_CX} cy={DONUT_CY} r={DONUT_R} fill="none" stroke={colors.orange} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRCUMFERENCE} strokeDashoffset={orangeDashoffset} rotation={orangeRotation} origin={`${DONUT_CX}, ${DONUT_CY}`} />
            )}
          </Svg>
          <View style={styles.donutCenter}>
            <Text style={styles.donutPct}>{pct}%</Text>
            <Text style={styles.donutSubtext}>correct</Text>
          </View>
        </View>

        {/* Stat cards */}
        <View style={styles.statCardsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.greenDim }]}>
            <Text style={styles.statCardLabel}>KNOWN</Text>
            <Text style={[styles.statCardValue, { color: colors.green }]}>{correct}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.orangeDim }]}>
            <Text style={styles.statCardLabel}>STILL LEARNING</Text>
            <Text style={[styles.statCardValue, { color: colors.orange }]}>{weak}</Text>
          </View>
        </View>
      </View>

      {/* 3-tier CTA hierarchy */}
      <View style={styles.actions}>
        {/* Primary: Save (always) or Review weak (if weak > 0) */}
        {weak > 0 ? (
          <>
            <TouchableOpacity style={styles.primaryBtn} onPress={onReviewWeak} activeOpacity={0.8}>
              <Cards size={ms(18)} color={colors.accentText} />
              <Text style={styles.primaryBtnText}>Review {weak} weak {weak === 1 ? 'term' : 'terms'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={onSave}
              disabled={saving}
              activeOpacity={0.8}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : (
                <Text style={styles.secondaryBtnText}>Save & Done</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={onSave}
            disabled={saving}
            activeOpacity={0.8}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={styles.primaryBtnText}>Save & Done</Text>
            )}
          </TouchableOpacity>
        )}

        {/* Tertiary: Restart */}
        <TouchableOpacity style={styles.restartBtn} onPress={onRestart} activeOpacity={0.7}>
          <ArrowCounterClockwise size={ms(14)} color={colors.secondaryText} />
          <Text style={styles.restartText}>Restart Flashcards</Text>
        </TouchableOpacity>

        {/* Quaternary: Discard */}
        <TouchableOpacity onPress={onGoBack} style={styles.discardBtn}>
          <Text style={styles.discardText}>Discard and go back</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
    },
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headline: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xl,
      lineHeight: ms(26, 0.3),
    },
    donutContainer: {
      width: DONUT_SIZE,
      height: DONUT_SIZE,
      marginBottom: Spacing.xl,
    },
    donutCenter: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donutPct: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    donutSubtext: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: -2,
    },
    statCardsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      width: '100%',
    },
    statCard: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.lg,
      gap: 4,
    },
    statCardLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
    },
    statCardValue: {
      ...Typography.h2,
      fontFamily: FontFamily.bold,
    },
    actions: {
      paddingBottom: Spacing.md,
      gap: Spacing.smd,
    },
    primaryBtn: {
      backgroundColor: colors.accent,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    primaryBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },
    secondaryBtn: {
      backgroundColor: colors.card,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    restartBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
      paddingVertical: Spacing.sm,
    },
    restartText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    discardBtn: {
      alignItems: 'center',
      paddingVertical: Spacing.xs,
    },
    discardText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
  });
```

- [ ] **Step 2: Verify it compiles**

Run: `cd study-tracker-app && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/study/StudySummary.tsx
git commit -m "feat: add StudySummary with motivational text, donut chart, 3-tier CTAs"
```

---

## Task 5: Wire Everything Into study-flashcards.tsx

**Files:**
- Modify: `app/(tabs)/(home)/study-flashcards.tsx`

This is the integration task. Replace inline card rendering and grade buttons with the new components.

- [ ] **Step 1: Add new state for options sheet and card orientation**

At the top of the component (around line 100), add:

```tsx
const [optionsVisible, setOptionsVisible] = useState(false);
const [cardOrientation, setCardOrientation] = useState<'front' | 'back'>('front');
const [shuffled, setShuffled] = useState(true); // deck is shuffled by default
```

- [ ] **Step 2: Add options gear icon to header**

Import `GearSix` from phosphor-react-native. Replace the empty spacer `<View style={{ width: ms(22) }} />` in the header with:

```tsx
<TouchableOpacity onPress={() => setOptionsVisible(true)} hitSlop={12} style={styles.headerBackBtn}>
  <GearSix size={24} color={colors.primaryText} />
</TouchableOpacity>
```

- [ ] **Step 3: Add restart and shuffle handlers**

```tsx
const handleRestart = useCallback(() => {
  const newDeck = shuffled ? buildDeck(deckRef.current.filter((c, i, arr) =>
    arr.findIndex(x => x.id === c.id) === i // deduplicate before rebuilding
  )) : buildDeck(deckRef.current.filter((c, i, arr) =>
    arr.findIndex(x => x.id === c.id) === i
  ));
  deckRef.current = newDeck;
  setDeck(newDeck);
  setCurrentIndex(0);
  setFlipped(false);
  setHasFlipped(false);
  setFinished(false);
  setKnowCount(0);
  setLearningCount(0);
  gradesRef.current = [];
  studiedCountRef.current = 0;
  progressAnim.value = newDeck.length > 0 ? 1 / newDeck.length : 0;
  setOptionsVisible(false);
}, [shuffled, progressAnim]);

const handleToggleShuffle = useCallback(() => {
  setShuffled(prev => !prev);
}, []);

const handleReviewWeak = useCallback(() => {
  // Build a new deck from only the weak-graded cards
  const weakIds = new Set(gradesRef.current.filter(g => g.confidence === 1).map(g => g.id));
  const weakCards = deckRef.current.filter(c => weakIds.has(c.id));
  const uniqueWeak = weakCards.filter((c, i, arr) => arr.findIndex(x => x.id === c.id) === i);
  // Use fisherYatesShuffle (not buildDeck) — all cards are already weak, no need to duplicate them
  const newDeck = fisherYatesShuffle(uniqueWeak);
  deckRef.current = newDeck;
  setDeck(newDeck);
  setCurrentIndex(0);
  setFlipped(false);
  setHasFlipped(false);
  setFinished(false);
  setKnowCount(0);
  setLearningCount(0);
  // Keep existing grades — new grades will update/overwrite
  studiedCountRef.current = 0;
  progressAnim.value = newDeck.length > 0 ? 1 / newDeck.length : 0;
}, [progressAnim]);
```

- [ ] **Step 4: Replace the gradeCard function to work with swipe**

The existing `gradeCard(correct: boolean)` function already handles all the grading logic. It just needs to be wired to the swipe callback. Keep it as-is but remove the `if (!hasFlipped) return;` guard since the SwipeableCard handles that internally.

Actually — the SwipeableCard already prevents swiping if not flipped (`hasFlipped.value` check). So update `gradeCard` to remove the React state `hasFlipped` dependency:

```tsx
// In gradeCard, remove:
// if (!hasFlipped) return;
// The SwipeableCard component handles this internally
```

Also remove `setHasFlipped(false)` from the advance logic — the new card component manages its own flip state.

- [ ] **Step 5: Replace the main study view JSX**

Replace the entire section from `{/* Card area */}` through `{/* Grading buttons */}` (approximately lines 478-543) with:

```tsx
{/* Sorting counters */}
<SortingCounters knowCount={knowCount} learningCount={learningCount} />

{/* Swipeable card */}
<SwipeableCard
  key={currentIndex} // Force remount on card change to reset gesture state
  card={card}
  nextCard={deck[currentIndex + 1] ?? null}
  onSwipe={gradeCard}
  cardOrientation={cardOrientation}
/>
```

Remove the old `gradeRow`, `gradeCircle`, `gradeWrong`, `gradeCorrect` styles.
Remove the `flipCard` callback and `frontAnimatedStyle`/`backAnimatedStyle`/`frontHintStyle`/`backHintStyle` animated styles.
Remove `hasFlipped` state.

- [ ] **Step 6: Replace summary screen with StudySummary**

Replace the entire `if (finished) { ... }` block (approximately lines 348-448) with:

```tsx
if (finished) {
  const { total, correct, weak, pct } = summaryStats;
  return (
    <SafeAreaView style={styles.container}>
      <StudySummary
        correct={correct}
        weak={weak}
        total={total}
        pct={pct}
        saving={saving}
        onSave={handleDone}
        onRestart={handleRestart}
        onGoBack={goBack}
        onReviewWeak={handleReviewWeak}
      />
    </SafeAreaView>
  );
}
```

- [ ] **Step 7: Add the options sheet at the bottom of the main return**

Just before `</SafeAreaView>` in the main study view return:

```tsx
<StudyOptionsSheet
  visible={optionsVisible}
  onClose={() => setOptionsVisible(false)}
  shuffled={shuffled}
  onToggleShuffle={handleToggleShuffle}
  cardOrientation={cardOrientation}
  onChangeOrientation={setCardOrientation}
  onRestart={handleRestart}
/>
```

- [ ] **Step 8: Update imports**

Add at the top of the file:

```tsx
import { GearSix } from 'phosphor-react-native';
import { SortingCounters } from '@/src/components/study/SortingCounters';
import { SwipeableCard } from '@/src/components/study/SwipeableCard';
import { StudySummary } from '@/src/components/study/StudySummary';
import { StudyOptionsSheet } from '@/src/components/study/StudyOptionsSheet';
```

Remove unused imports: `Check`, `X` (from phosphor), `ScrollView`.

Remove these state/animation variables from the orchestrator (now owned by SwipeableCard):
- `const [flipped, setFlipped]` state
- `const [hasFlipped, setHasFlipped]` state
- `const spin = useSharedValue(0)` shared value
- `frontAnimatedStyle`, `backAnimatedStyle`, `frontHintStyle`, `backHintStyle` animated styles
- `flipCard` callback
- The `useEffect(() => { return () => { cancelAnimation(spin); }; }, [spin]);` cleanup effect

In `gradeCard`, remove: `if (!hasFlipped) return;`, `setFlipped(false)`, `setHasFlipped(false)`, and `spin.value = 0;`.

- [ ] **Step 9: Clean up unused styles**

Remove from `createStyles`: `cardWrapper`, `cardContainer`, `card`, `cardFront`, `cardBack`, `cardLabelRow`, `cardSideLabel`, `cardLabelDivider`, `cardScrollContent`, `cardText`, `noAnswerText`, `tapHintContainer`, `tapHint`, `tapHintAbsolute`, `gradeRow`, `gradeCircle`, `gradeWrong`, `gradeCorrect`, and all summary-related styles (now in `StudySummary`).

- [ ] **Step 10: Type-check**

Run: `cd study-tracker-app && npx tsc --noEmit`

Fix any errors.

- [ ] **Step 11: Manual test on device/simulator**

1. Navigate to any subject → chapter → Study Flashcards
2. Verify: card appears with "Tap card to reveal answer" hint
3. Tap card → flips to back
4. Hint changes to "Swipe right for Know, left for Still Learning"
5. Swipe right → card flies out right with green border + "Know" label
6. Green counter increments, next card appears from underneath
7. Swipe left → card flies out left with orange border + "Still Learning" label
8. Orange counter increments
9. Tap gear → options sheet opens with shuffle toggle, orientation control, restart
10. Complete all cards → summary screen with donut + varied motivational text + "Review N weak terms" button
11. Test "Review weak terms" → only weak cards appear
12. Test "Restart" → all cards reset

- [ ] **Step 12: Commit**

```bash
git add app/(tabs)/(home)/study-flashcards.tsx
git commit -m "feat: wire swipe-to-sort, sorting counters, options sheet, redesigned summary"
```

---

## Task 6: Polish and Edge Cases

**Files:**
- Modify: `src/components/study/SwipeableCard.tsx`
- Modify: `app/(tabs)/(home)/study-flashcards.tsx`

- [ ] **Step 1: Handle single-card deck**

If deck has only 1 card, `nextCard` will be null. Verify the SwipeableCard renders cleanly without the underneath card. The component already handles this (`{nextCard && ...}`), but visually confirm.

- [ ] **Step 2: Handle "no answer" cards**

Cards where `back` is empty should still be flippable and show "No answer added" in italic gray. Verify swipe still works after flipping to an empty back.

- [ ] **Step 3: Handle rapid swiping**

Swipe quickly through 5+ cards. The `key={currentIndex}` on SwipeableCard forces a fresh mount each time, so gesture state resets cleanly. If there's a flash/flicker, consider using `Animated.View` opacity transition instead of remounting.

- [ ] **Step 4: Verify progress bar still works**

The progress bar animation should advance with each swipe. Since `gradeCard` still calls `progressAnim.value = withTiming(...)`, this should work unchanged.

- [ ] **Step 5: Verify cleanup save on unmount**

Press back/close mid-session. The existing cleanup effect should still fire and save partial grades.

- [ ] **Step 6: Commit final polish**

```bash
git add -u
git commit -m "fix: polish swipe edge cases and verify cleanup save"
```

---

## Summary of Changes

| Before | After |
|--------|-------|
| Tap ✓/✗ buttons to grade | Swipe right (Know) / left (Still Learning) |
| No sorting feedback | Orange + green pill counters with counts |
| Static card | Card rotates + colored border + direction label during swipe |
| Single card view | Next card visible underneath (stacked deck) |
| "Session Complete" title | Varied motivational headlines |
| "Save & Done" + "Discard" buttons | "Review N weak terms" > "Save & Done" > "Restart" > "Discard" |
| No settings | Gear icon → Options sheet (shuffle, orientation, restart) |
| 832-line monolith | ~400-line orchestrator + 4 focused components |
