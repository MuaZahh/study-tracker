import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Pressable, Easing } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { Clock, CalendarBlank, BookOpen } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Shadows, Typography, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// Progress ring constants
const RING_SIZE = ms(80, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.4);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

interface WeeklyAnalyticsCardProps {
  revisionsCompleted: number;
  revisionsTotal: number;
  daysActive: number;
  studyTimeSeconds: number;
  isVisible?: boolean;
}


function formatStudyTime(seconds: number): string {
  if (seconds === 0) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

export function WeeklyAnalyticsCard({ revisionsCompleted, revisionsTotal, daysActive, studyTimeSeconds, isVisible = false }: WeeklyAnalyticsCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const progress = revisionsTotal > 0 ? revisionsCompleted / revisionsTotal : 0;
  const targetOffset = CIRCUMFERENCE * (1 - progress);

  // Animate ring — from last-shown value to new target when page becomes visible
  const [dashOffset, setDashOffset] = useState(CIRCUMFERENCE);
  const animVal = useRef(new Animated.Value(CIRCUMFERENCE)).current;
  const lastShownTarget = useRef(CIRCUMFERENCE);
  const wasVisible = useRef(false);
  useEffect(() => {
    const id = animVal.addListener(({ value }) => setDashOffset(value));
    return () => animVal.removeListener(id);
  }, []);
  useEffect(() => {
    if (!isVisible) {
      wasVisible.current = false;
      return;
    }
    if (revisionsTotal === 0) return;
    const justBecameVisible = !wasVisible.current;
    wasVisible.current = true;

    if (justBecameVisible) {
      // Swipe to this page — animate from last shown position to current target
      animVal.setValue(lastShownTarget.current);
      Animated.timing(animVal, {
        toValue: targetOffset,
        duration: targetOffset === lastShownTarget.current ? 0 : 500,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: false,
      }).start(() => {
        lastShownTarget.current = targetOffset;
      });
    }
    // Data changed while visible — ignore (already showing correct value)
  }, [isVisible, revisionsCompleted, revisionsTotal]);

  return (
    <Pressable>
      {/* Top card — Revisions progress ring */}
      <View style={styles.topCard}>
        <View style={styles.topCardRow}>
          <View style={{ width: RING_SIZE, height: RING_SIZE }}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={colors.track}
                strokeWidth={5}
              />
              {revisionsTotal > 0 && (
                <SvgCircle
                  cx={RING_CX}
                  cy={RING_CY}
                  r={RING_R}
                  fill="none"
                  stroke={colors.green}
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  rotation={-90}
                  origin={`${RING_CX}, ${RING_CY}`}
                />
              )}
            </Svg>
            {/* Center percentage overlaid on ring */}
            <View style={styles.ringIconOverlay}>
              {revisionsCompleted > 0 && revisionsTotal > 0 && (
                <Text style={styles.ringPercent}>
                  {Math.round((revisionsCompleted / revisionsTotal) * 100)}%
                </Text>
              )}
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.topCardTitle}>Revisions</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: sh(4) }}>
              <Text style={styles.topCardSubHighlight}>{revisionsCompleted}</Text>
              <Text style={styles.topCardSub}> / {revisionsTotal} completed</Text>
            </View>
            <Text style={styles.topCardWeek}>this week</Text>
          </View>
        </View>
      </View>

      {/* Bottom row — two half-width cards */}
      <View style={styles.bottomRow}>
        {/* Study Time */}
        <View style={styles.halfCard}>
          <View style={styles.halfCardHeader}>
            <Clock size={12} color={colors.secondaryText} weight="regular" />
            <Text style={styles.halfCardLabel}>Study Time</Text>
          </View>
          <Text style={styles.halfCardValue}>{studyTimeSeconds > 0 ? formatStudyTime(studyTimeSeconds) : '0m'}</Text>
          <Text style={styles.halfCardWeek}>this week</Text>
        </View>

        {/* Days Active */}
        <View style={styles.halfCard}>
          <View style={styles.halfCardHeader}>
            <CalendarBlank size={12} color={colors.green} weight="regular" />
            <Text style={styles.halfCardLabel}>Days Active</Text>
          </View>
          <Text style={styles.halfCardValue}>{daysActive}<Text style={styles.halfCardValueSub}> / 7</Text></Text>
          <Text style={styles.halfCardWeek}>this week</Text>
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    topCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(14),
      marginBottom: sh(6),
      ...Shadows.card,
    },
    topCardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(16),
    },
    ringIconOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringPercent: {
      ...Typography.bodyLead,
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    topCardTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    topCardSub: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    topCardSubHighlight: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    topCardWeek: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: sh(4),
    },
    bottomRow: {
      flexDirection: 'row',
      gap: sw(6),
    },
    halfCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(12),
      ...Shadows.card,
    },
    halfCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
      marginBottom: sh(8),
    },
    halfCardLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    halfCardValue: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    halfCardValueSub: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    halfCardWeek: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: sh(3),
    },
  });
