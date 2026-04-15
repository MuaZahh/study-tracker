import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { refreshSignedUrl } from '@/src/services/imageUploadService';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  interpolate,
  runOnJS,
  Extrapolation,
  cancelAnimation,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, SCREEN_WIDTH } from '@/src/constants/responsive';
import type { Flashcard } from '@/src/types/database';

// ── Constants ──
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const SWIPE_VELOCITY = 600;
const MAX_ROTATION_RAD = Math.PI / 20; // ~9 degrees in radians
const CARD_OUT_X = SCREEN_WIDTH * 1.5;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const VISIBLE_CARDS = 3;

// Stack offsets — dramatic enough to be clearly visible
const STACK_SCALE_STEP = 0.08;  // each card is 8% smaller
const STACK_Y_STEP = sh(16);    // each card is 16px lower (scaled)
const STACK_OPACITY_STEP = 0.35; // each card is 35% more transparent

function dynamicFontSize(length: number) {
  if (length <= 20) return { fontSize: ms(28, 0.3), lineHeight: ms(38, 0.3) };
  if (length <= 50) return { fontSize: ms(22, 0.3), lineHeight: ms(32, 0.3) };
  if (length <= 100) return { fontSize: ms(18, 0.3), lineHeight: ms(26, 0.3) };
  if (length <= 200) return { fontSize: ms(16, 0.3), lineHeight: ms(24, 0.3) };
  return { fontSize: ms(15, 0.3), lineHeight: ms(22, 0.3) };
}

// ── SignedImage — auto-refreshes expired signed URLs on load failure ──

interface SignedImageProps {
  readonly url: string;
  readonly style: object;
  readonly resizeMode: 'contain' | 'cover' | 'stretch' | 'center';
}

function SignedImage({ url, style, resizeMode }: SignedImageProps) {
  const [imageUrl, setImageUrl] = useState(url);
  const [retried, setRetried] = useState(false);

  const handleError = useCallback(async () => {
    if (retried) return;
    setRetried(true);
    const fresh = await refreshSignedUrl(url);
    if (fresh) {
      setImageUrl(fresh);
    }
  }, [url, retried]);

  return (
    <Image
      source={{ uri: imageUrl }}
      style={style}
      resizeMode={resizeMode}
      onError={handleError}
    />
  );
}

// ══════════════════════════════════════════════════════════════════════════
// SingleCard — each card in the stack has its own shared values & gesture
// ══════════════════════════════════════════════════════════════════════════

interface SingleCardProps {
  card: Flashcard;
  index: number;
  activeIndex: SharedValue<number>;
  swipeProgress: SharedValue<number>;
  onSwipeComplete: (direction: number) => void;
  cardOrientation: 'front' | 'back';
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
  customContent?: React.ReactNode; // for summary card
}

function SingleCard({
  card, index, activeIndex, swipeProgress, onSwipeComplete, cardOrientation, colors, styles, customContent,
}: SingleCardProps) {
  // Each card owns its own gesture state
  const translateX = useSharedValue(0);
  const spin = useSharedValue(0);
  const isSummaryCard = !!customContent;
  const hasFlipped = useSharedValue(isSummaryCard); // summary card is immediately swipeable
  const isAnimatingOut = useSharedValue(false);
  const gestureActiveIndex = useSharedValue(0);

  React.useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(spin);
    };
  }, []);

  // Flip is purely shared value — 0 = front, 1 = back
  // NO React state. Both sides always rendered. Back overlays front with opacity.
  const flipCard = useCallback(() => {
    'worklet';
    if (isAnimatingOut.value) return;
    if (Math.floor(activeIndex.value) !== index) return;
    hasFlipped.value = true;
    spin.value = withTiming(spin.value < 0.5 ? 1 : 0, { duration: 200, easing: EASE_OUT });
  }, [index]);

  const inputRange = useMemo(() => [-SCREEN_WIDTH / 3, 0, SCREEN_WIDTH / 3], []);

  const rotate = useDerivedValue(() => {
    return interpolate(translateX.value, inputRange, [-MAX_ROTATION_RAD, 0, MAX_ROTATION_RAD], Extrapolation.CLAMP);
  });

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-20, 20])
    .onBegin(() => {
      gestureActiveIndex.value = Math.floor(activeIndex.value);
    })
    .onUpdate((e) => {
      if (gestureActiveIndex.value !== index) return;
      if (isAnimatingOut.value) return;
      translateX.value = e.translationX;
      swipeProgress.value = Math.min(1, Math.abs(e.translationX) / SWIPE_THRESHOLD);
    })
    .onFinalize((e) => {
      if (gestureActiveIndex.value !== index) return;
      if (isAnimatingOut.value) return;

      const dist = Math.abs(e.translationX);
      const vel = Math.abs(e.velocityX);
      const committed = dist > SWIPE_THRESHOLD || vel > SWIPE_VELOCITY;

      if (!committed) {
        translateX.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        swipeProgress.value = withTiming(0, { duration: 250, easing: EASE_OUT });
        return;
      }

      const dir = vel > SWIPE_VELOCITY && dist < SWIPE_THRESHOLD
        ? Math.sign(e.velocityX) : Math.sign(e.translationX);

      isAnimatingOut.value = true;
      const exitMs = vel > 1000 ? 150 : 250;

      translateX.value = withTiming(
        dir * CARD_OUT_X,
        { duration: exitMs, easing: EASE_OUT },
        () => {
          // Reset swipe progress and increment activeIndex on UI thread
          swipeProgress.value = 0;
          activeIndex.value = activeIndex.value + 1;
          // Notify JS thread for grading
          runOnJS(onSwipeComplete)(dir);
        }
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => { flipCard(); });
  const composedGesture = Gesture.Exclusive(panGesture, tapGesture);

  // ── Card position in stack ──
  // Back card animates LIVE during drag via swipeProgress
  const cardStyle = useAnimatedStyle(() => {
    const intActive = Math.floor(activeIndex.value);
    const diff = index - intActive;
    const visible = diff >= 0 && diff < VISIBLE_CARDS;
    const isNextCard = diff === 1;

    // Swiped cards or far-away cards: hidden
    if (!visible) {
      return {
        opacity: 0,
        zIndex: -index,
        transform: [{ scale: 0.8 }, { translateX: translateX.value }],
      };
    }

    // Active card (diff === 0): full size, no stack offset
    if (diff === 0) {
      return {
        opacity: 1,
        zIndex: -index,
        transform: [
          { rotate: `${rotate.value}rad` },
          { translateX: translateX.value },
        ],
      };
    }

    // ── Back cards: scale + translateY + opacity driven by swipeProgress ──
    const p = isNextCard ? swipeProgress.value : 0;

    // Rest position for this stack depth
    const restScale = 1 - STACK_SCALE_STEP * diff;
    const restY = diff * STACK_Y_STEP;
    const restOpacity = Math.max(0.3, 1 - STACK_OPACITY_STEP * diff);

    // Target position (active = full size)
    const activeScale = 1 - STACK_SCALE_STEP * (diff - 1);
    const activeY = (diff - 1) * STACK_Y_STEP;
    const activeOpacity = Math.max(0.3, 1 - STACK_OPACITY_STEP * (diff - 1));

    // Interpolate between rest and active based on swipe progress
    const scale = isNextCard
      ? interpolate(p, [0, 1], [restScale, activeScale], Extrapolation.CLAMP)
      : withTiming(restScale, { duration: 250, easing: EASE_OUT });

    const transY = isNextCard
      ? interpolate(p, [0, 1], [restY, activeY], Extrapolation.CLAMP)
      : withTiming(restY, { duration: 250, easing: EASE_OUT });

    const cardOpacity = isNextCard
      ? interpolate(p, [0, 1], [restOpacity, activeOpacity], Extrapolation.CLAMP)
      : withTiming(restOpacity, { duration: 250, easing: EASE_OUT });

    return {
      opacity: cardOpacity,
      zIndex: -index,
      transform: [
        { translateY: transY },
        { scale },
        { rotate: `${rotate.value}rad` },
        { translateX: translateX.value },
      ],
    };
  });

  // Flip styles
  // Back content overlays front — fades in when flipped, out when unflipped
  // Both always rendered. Back has solid bg so no see-through.
  const backOverlayStyle = useAnimatedStyle(() => ({
    opacity: spin.value,
  }));

  // Border
  const greenBorder = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.3, SWIPE_THRESHOLD], [0, 0.4, 1], Extrapolation.CLAMP)),
  }));
  const orangeBorder = useAnimatedStyle(() => ({
    opacity: Math.max(0, interpolate(translateX.value, [-SWIPE_THRESHOLD, -SWIPE_THRESHOLD * 0.3, 0], [1, 0.4, 0], Extrapolation.CLAMP)),
  }));

  // Labels
  const knowLabel = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, SWIPE_THRESHOLD * 0.4, SWIPE_THRESHOLD * 0.7], [0, 0, 1], Extrapolation.CLAMP),
  }));
  const learnLabel = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-SWIPE_THRESHOLD * 0.7, -SWIPE_THRESHOLD * 0.4, 0], [1, 0, 0], Extrapolation.CLAMP),
  }));

  // Content
  const frontContent = cardOrientation === 'front' ? card.front : (card.back || '');
  const backContent = cardOrientation === 'front' ? (card.back || '') : card.front;
  const frontImageUrl = cardOrientation === 'front' ? card.front_image_url : card.back_image_url;
  const backImageUrl = cardOrientation === 'front' ? card.back_image_url : card.front_image_url;
  const isSummary = !!customContent;

  // No labels on summary card — bottom hints handle it
  const showLabels = !isSummary;

  return (
    <GestureDetector gesture={composedGesture}>
      <Animated.View style={[styles.cardAbsolute, cardStyle]}>
        {/* Border */}
        <Animated.View style={[styles.borderWrap, { borderColor: colors.green }, greenBorder]} />
        <Animated.View style={[styles.borderWrap, { borderColor: isSummary ? colors.red : colors.orange }, orangeBorder]} />

        {/* Labels — only on flashcards, not summary */}
        {showLabels && (
          <>
            <Animated.View style={[styles.sideLabel, styles.labelRight, knowLabel]}>
              <Text style={[styles.labelText, { color: colors.green }]}>Know</Text>
            </Animated.View>
            <Animated.View style={[styles.sideLabel, styles.labelLeft, learnLabel]}>
              <Text style={[styles.labelText, { color: colors.orange }]}>Still learning</Text>
            </Animated.View>
          </>
        )}

        {isSummary ? (
          <View style={[styles.face, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }]}>
            {customContent}
          </View>
        ) : (
          <>
            {/* Front — always visible underneath */}
            <View style={styles.face}>
              <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                {frontImageUrl && (
                  <SignedImage url={frontImageUrl} style={styles.cardImage} resizeMode="contain" />
                )}
                <Text style={[styles.cardText, dynamicFontSize(frontContent.length)]}>{frontContent}</Text>
              </ScrollView>
            </View>

            {/* Back — overlays front, opacity driven by spin shared value */}
            {/* Has its own solid background so it fully covers the front when visible */}
            <Animated.View style={[styles.face, styles.backOverlay, backOverlayStyle]}>
              <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
                {backImageUrl && (
                  <SignedImage url={backImageUrl} style={styles.cardImage} resizeMode="contain" />
                )}
                {!backContent.trim()
                  ? <Text style={styles.noAnswer}>No answer added</Text>
                  : <Text style={[styles.cardText, dynamicFontSize(backContent.length)]}>{backContent}</Text>}
              </ScrollView>
            </Animated.View>
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// SwipeableCard — renders the card stack + hints
// ══════════════════════════════════════════════════════════════════════════

interface SummaryStats {
  total: number;
  correct: number;
  weak: number;
  pct: number;
}

interface SwipeableCardProps {
  deck: Flashcard[];
  currentIndex: number;
  finished: boolean;
  onSwipe: (correct: boolean) => void;
  cardOrientation: 'front' | 'back';
  summaryStats: SummaryStats;
  onSave: () => void;
  onRestart: () => void;
  onReviewWeak: () => void;
  saving: boolean;
}

// Donut ring constants
const DONUT_SIZE = ms(130);
const DONUT_STROKE = ms(10);
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_C = DONUT_SIZE / 2;
const DONUT_CIRC = 2 * Math.PI * DONUT_R;

// Summary card content — donut ring + stats + review weak button
function SummaryCardContent({ stats, colors, styles, onReviewWeak }: {
  stats: SummaryStats; colors: ThemeColors; styles: any; onReviewWeak: () => void;
}) {
  const encouragement = stats.pct === 100
    ? 'Perfect! You nailed every card.'
    : stats.pct >= 80
      ? 'Great session! Almost there.'
      : stats.pct >= 50
        ? 'Good progress — keep going!'
        : 'Keep at it — practice makes perfect.';

  const greenPortion = stats.total > 0 ? stats.correct / stats.total : 0;
  const orangePortion = stats.total > 0 ? stats.weak / stats.total : 0;
  const greenOffset = DONUT_CIRC * (1 - greenPortion);
  const orangeOffset = DONUT_CIRC * (1 - orangePortion);
  const orangeRot = -90 + greenPortion * 360;

  return (
    <View style={styles.summaryContent}>
      <Text style={styles.summaryHeadline}>{encouragement}</Text>

      {/* Donut ring */}
      <View style={styles.donutWrap}>
        <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
          <SvgCircle cx={DONUT_C} cy={DONUT_C} r={DONUT_R} fill="none" stroke={colors.track} strokeWidth={DONUT_STROKE} />
          {greenPortion > 0 && (
            <SvgCircle cx={DONUT_C} cy={DONUT_C} r={DONUT_R} fill="none" stroke={colors.green} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRC} strokeDashoffset={greenOffset} rotation={-90} origin={`${DONUT_C}, ${DONUT_C}`} />
          )}
          {orangePortion > 0 && (
            <SvgCircle cx={DONUT_C} cy={DONUT_C} r={DONUT_R} fill="none" stroke={colors.orange} strokeWidth={DONUT_STROKE} strokeLinecap="round" strokeDasharray={DONUT_CIRC} strokeDashoffset={orangeOffset} rotation={orangeRot} origin={`${DONUT_C}, ${DONUT_C}`} />
          )}
        </Svg>
        <View style={styles.donutCenter}>
          <Text style={styles.summaryPct}>{stats.pct}%</Text>
        </View>
      </View>

      {/* Stat badges */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryBadge, { backgroundColor: colors.greenDim }]}>
          <Text style={[styles.summaryBadgeNum, { color: colors.green }]}>{stats.correct}</Text>
          <Text style={[styles.summaryBadgeLabel, { color: colors.green }]}>Known</Text>
        </View>
        <View style={[styles.summaryBadge, { backgroundColor: colors.orangeDim }]}>
          <Text style={[styles.summaryBadgeNum, { color: colors.orange }]}>{stats.weak}</Text>
          <Text style={[styles.summaryBadgeLabel, { color: colors.orange }]}>Learning</Text>
        </View>
      </View>

      {/* Review weak button — only if there are weak cards */}
      {stats.weak > 0 && (
        <TouchableOpacity style={styles.reviewBtn} onPress={onReviewWeak} activeOpacity={0.7}>
          <Text style={[styles.reviewBtnText, { color: colors.accentText }]}>
            Review {stats.weak} weak {stats.weak === 1 ? 'card' : 'cards'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function SwipeableCard({
  deck, currentIndex, finished, onSwipe, cardOrientation,
  summaryStats, onSave, onRestart, onReviewWeak, saving,
}: SwipeableCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const activeIndex = useSharedValue(currentIndex);
  const swipeProgress = useSharedValue(0);

  React.useEffect(() => {
    activeIndex.value = currentIndex;
  }, [currentIndex]);

  const handleSwipeComplete = useCallback((direction: number) => {
    onSwipe(direction > 0);
  }, [onSwipe]);

  // Summary card swipe: right = save, left = restart
  const handleSummarySwipe = useCallback((direction: number) => {
    if (direction > 0) {
      onSave();
    } else {
      onRestart();
    }
  }, [onSave, onRestart]);

  const isOnSummary = finished;

  // Visible cards + summary card at the end
  const visibleSlice = deck.slice(currentIndex, currentIndex + VISIBLE_CARDS + 1);
  // How many deck cards are in the slice
  const deckCardsInSlice = visibleSlice.length;
  // Should the summary card be visible in the stack?
  const showSummaryInStack = currentIndex + VISIBLE_CARDS >= deck.length;

  return (
    <View style={styles.outer}>
      <View style={styles.cardArea}>
        {/* Summary card — sits at position deck.length in the stack */}
        {showSummaryInStack && (
          <SingleCard
            key="summary"
            card={{ id: '__summary__', front: '', back: '', chapter_id: '', subject_id: '', user_id: '', confidence: 0, times_studied: 0, correct_count: 0, wrong_count: 0, last_studied_at: null, created_at: '', source: 'manual' } as Flashcard}
            index={deck.length}
            activeIndex={activeIndex}
            swipeProgress={swipeProgress}
            onSwipeComplete={handleSummarySwipe}
            cardOrientation={cardOrientation}
            colors={colors}
            styles={styles}
            customContent={finished ? <SummaryCardContent stats={summaryStats} colors={colors} styles={styles} onReviewWeak={onReviewWeak} /> : undefined}
          />
        )}

        {/* Regular flashcards */}
        {visibleSlice.map((card, i) => {
          const absIndex = currentIndex + i;
          return (
            <SingleCard
              key={`${absIndex}-${card.id}`}
              card={card}
              index={absIndex}
              activeIndex={activeIndex}
              swipeProgress={swipeProgress}
              onSwipeComplete={handleSwipeComplete}
              cardOrientation={cardOrientation}
              colors={colors}
              styles={styles}
            />
          );
        }).reverse()}
      </View>

      {/* Bottom hints */}
      <View style={styles.bottom}>
        {isOnSummary ? (
          <View style={styles.hintSpread}>
            <Text style={[styles.dirText, { color: colors.red }]}>← Restart</Text>
            <Text style={[styles.dirText, { color: colors.green }]}>Save →</Text>
          </View>
        ) : (
          <View style={styles.hintCenter}>
            <Text style={styles.hintText}>Tap to flip</Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Styles
// ══════════════════════════════════════════════════════════════════════════

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outer: { flex: 1, paddingHorizontal: Spacing.md },
    cardArea: { flex: 1, marginTop: ms(16) },

    // Each card is absolutely positioned in cardArea
    cardAbsolute: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
    },

    face: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    backOverlay: {
      zIndex: 1, // always on top of front
    },

    borderWrap: {
      position: 'absolute',
      top: -3, left: -3, right: -3, bottom: -3,
      borderRadius: BorderRadius.xl + 3,
      borderWidth: 2,
      zIndex: 5,
      pointerEvents: 'none',
    },

    sideLabel: {
      position: 'absolute',
      top: '42%',
      zIndex: 6,
      pointerEvents: 'none',
    },
    labelRight: { right: Spacing.lg },
    labelLeft: { left: Spacing.lg },
    labelText: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.extraBold,
    },

    scroll: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.md,
    },
    cardImage: {
      width: '100%',
      height: sh(180),
      borderRadius: BorderRadius.lg,
      marginBottom: Spacing.smd,
    },
    cardText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'center',
    },
    noAnswer: {
      ...Typography.body,
      color: colors.gray,
      fontStyle: 'italic',
      textAlign: 'center',
    },

    // Summary card content
    summaryContent: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.lg,
    },
    summaryHeadline: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    donutWrap: {
      width: DONUT_SIZE,
      height: DONUT_SIZE,
      marginBottom: Spacing.lg,
    },
    donutCenter: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryPct: {
      fontSize: ms(36, 0.3),
      fontFamily: FontFamily.extraBold,
      color: colors.primaryText,
    },
    summaryRow: {
      flexDirection: 'row',
      gap: Spacing.smd,
      width: '100%',
    },
    summaryBadge: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.lg,
      gap: Spacing.xs,
    },
    summaryBadgeNum: {
      ...Typography.h2,
      fontFamily: FontFamily.bold,
    },
    summaryBadgeLabel: {
      ...Typography.captionSmall,
    },
    reviewBtn: {
      marginTop: Spacing.md,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.lg,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
      gap: Spacing.sm,
    },
    reviewBtnText: {
      ...Typography.button,
    },

    bottom: {
      height: sh(36),
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
    },
    hintText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    hintCenter: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    hintSpread: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.sm,
    },
    dirText: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
    },
  });
