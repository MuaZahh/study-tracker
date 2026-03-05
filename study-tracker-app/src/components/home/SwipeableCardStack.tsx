import React, { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  PanResponder,
  TouchableOpacity,
  LayoutChangeEvent,
} from 'react-native';
import { SubjectCard, CARD_HEIGHT, CARD_WIDTH } from './SubjectCard';
import { useTheme } from '@/src/components/common/ThemeContext';
import { ThemeColors } from '@/src/constants/theme';
import { Subject } from '@/src/types/database';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ms, sh, SCREEN_WIDTH } from '@/src/constants/responsive';

const TAB_BAR_HEIGHT = 60;
const CURVE_DIP = 34;
const TAB_WRAPPER_HEIGHT = CURVE_DIP + TAB_BAR_HEIGHT; // 94px

const SWIPE_VELOCITY = 0.5;
const CARD_GAP = sh(20);

interface SwipeableCardStackProps {
  subjects: Subject[];
  dueCountMap?: Map<string, number>;
  chapterProgressMap?: Map<string, { completed: number; total: number }>;
  onSelectSubject: (subject: Subject) => void;
  onLongPressSubject?: (subject: Subject) => void;
}

export const SwipeableCardStack = React.memo(function SwipeableCardStack({ subjects, dueCountMap, chapterProgressMap, onSelectSubject, onLongPressSubject }: SwipeableCardStackProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Measure container and subtract tab bar so card stops above it
  const insets = useSafeAreaInsets();
  const tabBarTotal = TAB_WRAPPER_HEIGHT + insets.bottom;

  const [containerHeight, setContainerHeight] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setContainerHeight(e.nativeEvent.layout.height);
  }, []);

  const cardHeight = containerHeight > 0
    ? containerHeight - tabBarTotal - (containerHeight * 0.05)
    : CARD_HEIGHT;
  const pageHeight = cardHeight + CARD_GAP;
  const swipeThreshold = cardHeight * 0.2;

  // Keep refs for PanResponder (created once, needs current values)
  const pageHeightRef = useRef(pageHeight);
  pageHeightRef.current = pageHeight;
  const swipeThresholdRef = useRef(swipeThreshold);
  swipeThresholdRef.current = swipeThreshold;

  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollYValue = useRef(0);
  const targetIndex = useRef(0);
  const isAnimating = useRef(false);
  const subjectsLenRef = useRef(subjects.length);
  subjectsLenRef.current = subjects.length;

  useEffect(() => {
    const id = scrollY.addListener(({ value }) => {
      scrollYValue.current = value;
    });
    return () => scrollY.removeListener(id);
  }, [scrollY]);

  useEffect(() => {
    if (targetIndex.current >= subjects.length && subjects.length > 0) {
      const newIdx = subjects.length - 1;
      targetIndex.current = newIdx;
      scrollY.setValue(-newIdx * pageHeightRef.current);
    }
  }, [subjects.length]);

  const snapTo = useCallback((index: number) => {
    isAnimating.current = true;
    targetIndex.current = index;
    Animated.timing(scrollY, {
      toValue: -index * pageHeightRef.current,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      isAnimating.current = false;
    });
  }, [scrollY]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        !isAnimating.current &&
        Math.abs(gs.dy) > 8 &&
        Math.abs(gs.dy) > Math.abs(gs.dx) * 1.2,

      onPanResponderGrant: () => {
        scrollY.stopAnimation();
        isAnimating.current = false;
      },

      onPanResponderMove: (_, gs) => {
        const idx = targetIndex.current;
        const len = subjectsLenRef.current;
        const base = -idx * pageHeightRef.current;
        let dy = gs.dy;
        if (dy < 0 && idx >= len - 1) dy *= 0.15;
        if (dy > 0 && idx <= 0) dy *= 0.15;
        scrollY.setValue(base + dy);
      },

      onPanResponderRelease: (_, gs) => {
        if (isAnimating.current) return;
        const idx = targetIndex.current;
        const len = subjectsLenRef.current;
        const threshold = swipeThresholdRef.current;

        const goingUp = gs.dy < -threshold || gs.vy < -SWIPE_VELOCITY;
        const goingDown = gs.dy > threshold || gs.vy > SWIPE_VELOCITY;

        if (goingUp && idx < len - 1) {
          snapTo(idx + 1);
        } else if (goingDown && idx > 0) {
          snapTo(idx - 1);
        } else {
          snapTo(idx);
        }
      },

      onPanResponderTerminate: () => {
        snapTo(targetIndex.current);
      },
    })
  ).current;

  if (subjects.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No subjects yet</Text>
        <Text style={styles.emptySubtext}>Tap + to add a subject</Text>
      </View>
    );
  }

  return (
    <View style={styles.container} onLayout={onLayout}>
      <View
        style={[styles.viewport, { height: cardHeight }]}
        {...panResponder.panHandlers}
      >
        <Animated.View
          style={[
            styles.cardColumn,
            { transform: [{ translateY: scrollY }] },
          ]}
        >
          {subjects.map((subject, i) => (
            <View key={subject.id} style={i > 0 ? { marginTop: CARD_GAP } : undefined} renderToHardwareTextureAndroid>
              <SubjectCard
                subject={subject}
                dueCount={dueCountMap?.get(subject.id) ?? 0}
                chapterProgress={chapterProgressMap?.get(subject.id)}
                onPress={onSelectSubject}
                onLongPress={onLongPressSubject}
                cardHeight={cardHeight}
              />
            </View>
          ))}
        </Animated.View>
      </View>

      <View style={[styles.dotsOverlay, { height: cardHeight }]} pointerEvents="box-none">
        <View style={styles.dotsContainer} pointerEvents="box-none">
          {subjects.map((_, i) => {
            const dotScale = scrollY.interpolate({
              inputRange: [-(i + 0.5) * pageHeight, -i * pageHeight, -(i - 0.5) * pageHeight],
              outputRange: [0.8, 1.25, 0.8],
              extrapolate: 'clamp',
            });
            const dotOpacity = scrollY.interpolate({
              inputRange: [-(i + 0.5) * pageHeight, -i * pageHeight, -(i - 0.5) * pageHeight],
              outputRange: [0.35, 1, 0.35],
              extrapolate: 'clamp',
            });
            return (
              <TouchableOpacity
                key={i}
                onPress={() => snapTo(i)}
                hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
                activeOpacity={0.6}
              >
                <Animated.View
                  style={[
                    styles.dot,
                    {
                      opacity: dotOpacity,
                      transform: [{ scale: dotScale }],
                    },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    viewport: {
      width: '100%',
      alignItems: 'center',
      overflow: 'hidden',
    },
    cardColumn: {
      width: '100%',
      alignItems: 'center',
    },
    dotsOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      zIndex: 50,
    },
    dotsContainer: {
      flex: 1,
      width: (SCREEN_WIDTH - CARD_WIDTH) / 2,
      justifyContent: 'center',
      alignItems: 'center',
      gap: ms(8),
    },
    dot: {
      width: ms(8),
      height: ms(8),
      borderRadius: ms(4),
      backgroundColor: colors.focusBlue,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      fontSize: ms(20),
      fontWeight: '600',
      color: colors.secondaryText,
      marginBottom: sh(8),
    },
    emptySubtext: {
      fontSize: ms(14),
      color: colors.secondaryText,
    },
  });
