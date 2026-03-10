import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import Svg, { Circle as SvgCircle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Shadows, Typography } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// Progress ring constants
const RING_SIZE = ms(60, 0.3);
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

function ClockIcon({ color }: { color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <SvgCircle cx={12} cy={12} r={10} stroke={color} strokeWidth={1.5} />
      <Path d="M12 6v6l4 2" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CalendarIcon({ color }: { color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={4} width={18} height={18} rx={2} stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M16 2v4" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M8 2v4" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M3 10h18" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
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
        duration: targetOffset === lastShownTarget.current ? 0 : 700,
        useNativeDriver: false,
      }).start(() => {
        lastShownTarget.current = targetOffset;
      });
    }
    // Data changed while visible — ignore (already showing correct value)
  }, [isVisible, revisionsCompleted, revisionsTotal]);

  return (
    <View>
      {/* Top card — Revisions progress ring */}
      <View style={styles.topCard}>
        <View style={styles.topCardRow}>
          <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
            <SvgCircle
              cx={RING_CX}
              cy={RING_CY}
              r={RING_R}
              fill="none"
              stroke={colors.track}
              strokeWidth={4}
            />
            {revisionsTotal > 0 && (
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={colors.green}
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                rotation={-90}
                origin={`${RING_CX}, ${RING_CY}`}
              />
            )}
            {/* Center book icon */}
            <Path
              d="M22 23h4a2.5 2.5 0 012.5 2.5v9a1.8 1.8 0 00-1.8-1.8H22z"
              stroke={colors.primaryText}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M38 23h-4a2.5 2.5 0 00-2.5 2.5v9a1.8 1.8 0 011.8-1.8H38z"
              stroke={colors.primaryText}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          <View>
            <Text style={styles.topCardTitle}>Revisions</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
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
            <ClockIcon color={colors.gray} />
            <Text style={styles.halfCardLabel}>Study Time</Text>
          </View>
          <Text style={styles.halfCardValue}>{studyTimeSeconds > 0 ? formatStudyTime(studyTimeSeconds) : '0m'}</Text>
          <Text style={styles.halfCardWeek}>this week</Text>
        </View>

        {/* Days Active */}
        <View style={styles.halfCard}>
          <View style={styles.halfCardHeader}>
            <CalendarIcon color={colors.green} />
            <Text style={styles.halfCardLabel}>Days Active</Text>
          </View>
          <Text style={styles.halfCardValue}>{daysActive}<Text style={styles.halfCardValueSub}> / 7</Text></Text>
          <Text style={styles.halfCardWeek}>this week</Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    topCard: {
      backgroundColor: colors.card,
      borderRadius: ms(18),
      padding: sw(14),
      marginBottom: sh(6),
      ...Shadows.card,
    },
    topCardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
    },
    topCardTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    topCardSub: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
    topCardSubHighlight: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    topCardWeek: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginTop: 4,
    },
    bottomRow: {
      flexDirection: 'row',
      gap: sw(6),
    },
    halfCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: ms(18),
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
      color: colors.gray,
    },
    halfCardValue: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    halfCardValueSub: {
      ...Typography.bodySmall,
      color: colors.gray,
    },
    halfCardWeek: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginTop: 3,
    },
  });
