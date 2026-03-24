import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { Clock, CalendarBlank } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Typography, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// Ring constants
const RING_SIZE = ms(120, 0.35);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.42);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

interface WeeklyAnalyticsCardProps {
  revisionsCompleted: number;
  revisionsTotal: number;
  daysActive: number;
  studyTimeSeconds: number;
  lastWeekStudyTimeSeconds: number;
  weeklyGoalHours: number;
  isVisible?: boolean;
}

function formatHoursCompact(seconds: number): string {
  const h = seconds / 3600;
  if (h === 0) return '0';
  if (h >= 10) return Math.round(h).toString();
  return h.toFixed(1);
}

function WeeklyAnalyticsCard({
  revisionsCompleted,
  revisionsTotal,
  daysActive,
  studyTimeSeconds,
  lastWeekStudyTimeSeconds,
  weeklyGoalHours,
  isVisible = false,
}: WeeklyAnalyticsCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Ring shows revision completion
  const progress = revisionsTotal > 0 ? revisionsCompleted / revisionsTotal : 0;
  const pct = Math.round(progress * 100);
  const targetOffset = CIRCUMFERENCE * (1 - progress);

  // Animate ring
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
      animVal.setValue(lastShownTarget.current);
    }
    if (targetOffset !== lastShownTarget.current || justBecameVisible) {
      // Use ease-in-out when ring empties (going to zero), ease-out when filling
      const isEmpty = targetOffset >= CIRCUMFERENCE;
      Animated.timing(animVal, {
        toValue: targetOffset,
        duration: isEmpty ? 350 : 500,
        easing: isEmpty ? Easing.inOut(Easing.ease) : Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: false,
      }).start(() => {
        lastShownTarget.current = targetOffset;
      });
    }
  }, [isVisible, revisionsCompleted, revisionsTotal]);

  const studyHours = formatHoursCompact(studyTimeSeconds);

  return (
    <View style={styles.card}>
      <View style={styles.contentRow}>
        {/* Ring — revision completion */}
        <View style={styles.ringWrapper}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <SvgCircle
              cx={RING_CX} cy={RING_CY} r={RING_R}
              fill="none" stroke={colors.track} strokeWidth={5}
            />
            {revisionsTotal > 0 && (
              <SvgCircle
                cx={RING_CX} cy={RING_CY} r={RING_R}
                fill="none" stroke={colors.accent} strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE} strokeDashoffset={dashOffset}
                rotation={-90} origin={`${RING_CX}, ${RING_CY}`}
              />
            )}
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={styles.ringValue}>{pct}%</Text>
            <Text style={styles.ringLabel}>REVISIONS</Text>
          </View>
        </View>

        {/* Stats on the right */}
        <View style={styles.statsCol}>
          {/* Study Time */}
          <View style={styles.statRow}>
            <Clock size={ms(18)} color={colors.secondaryText} weight="regular" />
            <View>
              <Text style={styles.statLabel}>STUDY TIME</Text>
              <Text style={styles.statValue}>
                {studyHours}<Text style={styles.statUnit}>h / {weeklyGoalHours}h</Text>
              </Text>
            </View>
          </View>

          {/* Days Active */}
          <View style={styles.statRow}>
            <CalendarBlank size={ms(18)} color={colors.green} weight="regular" />
            <View>
              <Text style={styles.statLabel}>DAYS ACTIVE</Text>
              <Text style={styles.statValue}>
                {daysActive}<Text style={styles.statUnit}>/7 days</Text>
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const WeeklyAnalyticsCardMemo = React.memo(WeeklyAnalyticsCard);
export { WeeklyAnalyticsCardMemo as WeeklyAnalyticsCard };
export default WeeklyAnalyticsCardMemo;

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: sw(20),
    },
    contentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(24),
    },
    ringWrapper: {
      width: RING_SIZE,
      height: RING_SIZE,
    },
    ringCenter: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringValue: {
      fontSize: ms(26, 0.3),
      fontFamily: FontFamily.extraBold,
      color: colors.primaryText,
      letterSpacing: -0.5,
    },
    ringLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      fontSize: ms(9, 0.3),
      marginTop: sh(2),
    },
    statsCol: {
      flex: 1,
      gap: sh(24),
    },
    statRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: sw(10),
    },
    statLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      fontSize: ms(11, 0.3),
      marginBottom: sh(3),
    },
    statValue: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    statUnit: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.secondaryText,
    },
  });
