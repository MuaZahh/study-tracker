import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import {
  Clock,
  CaretRight,
} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, ThemeColors, Shadows, Spacing, BorderRadius, FontFamily } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { resolveIcon } from '@/src/constants/icons';
import { Subject } from '@/src/types/database';

// Progress ring constants — bigger ring, icon inside
const RING_SIZE = ms(100, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_STROKE = 5;
const RING_R = Math.round((RING_SIZE - RING_STROKE) / 2 * 0.85);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;


interface SubjectCardProps {
  subject: Subject;
  chaptersCompleted: number;
  chaptersTotal: number;
  hoursLogged: number;
  onPress: () => void;
  onLongPress?: () => void;
  isVisible?: boolean;
}

function formatHours(hours: number): string {
  if (hours === 0) return '0h';
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export const SubjectCard = React.memo(function SubjectCard({
  subject,
  chaptersCompleted,
  chaptersTotal,
  hoursLogged,
  onPress,
  onLongPress,
  isVisible = false,
}: SubjectCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const colorEntry = resolveSubjectAccent(subject);
  const subjectColor = { accent: colorEntry.accent, iconBg: colorEntry.bg };
  const Icon = resolveIcon(subject.icon_name);
  const progress = chaptersTotal > 0 ? chaptersCompleted / chaptersTotal : 0;
  const targetOffset = CIRCUMFERENCE * (1 - progress);
  const isComplete = chaptersTotal > 0 && chaptersCompleted === chaptersTotal;

  // Animate ring — only when screen becomes visible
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
    if (chaptersTotal === 0) {
      animVal.setValue(CIRCUMFERENCE);
      lastShownTarget.current = CIRCUMFERENCE;
      return;
    }
    const justBecameVisible = !wasVisible.current;
    wasVisible.current = true;
    if (justBecameVisible) {
      // Screen just became visible — animate from last shown position
      animVal.setValue(lastShownTarget.current);
      Animated.timing(animVal, {
        toValue: targetOffset,
        duration: targetOffset === lastShownTarget.current ? 0 : 400,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: false,
      }).start(() => {
        lastShownTarget.current = targetOffset;
      });
    } else if (targetOffset !== lastShownTarget.current) {
      // Data changed while screen is already visible — animate the delta
      Animated.timing(animVal, {
        toValue: targetOffset,
        duration: 400,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: false,
      }).start(() => {
        lastShownTarget.current = targetOffset;
      });
    }
  }, [isVisible, chaptersCompleted, chaptersTotal]);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
    >
      {/* Top info row — name, code, icon, chevron */}
      <View style={styles.infoRow}>
        <View style={[styles.iconBox, { backgroundColor: subjectColor.iconBg }]}>
          {Icon && <Icon size={16} color={subjectColor.accent} />}
        </View>
        <View style={styles.textArea}>
          <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">{subject.name}</Text>
          {subject.syllabus_year && (
            <Text style={styles.code}>{subject.syllabus_year}</Text>
          )}
        </View>
        <CaretRight size={16} color={colors.grayDark} />
      </View>

      {/* Inner stats card */}
      <View style={[styles.innerCard, { backgroundColor: subjectColor.iconBg }]}>
        <View style={styles.statsRow}>
          {/* Progress ring with book icon inside */}
          <View style={styles.ringContainer}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <SvgCircle
                cx={RING_CX}
                cy={RING_CY}
                r={RING_R}
                fill="none"
                stroke={subjectColor.accent + '26'}
                strokeWidth={RING_STROKE}
              />
              {chaptersCompleted > 0 && chaptersTotal > 0 && (
                <SvgCircle
                  cx={RING_CX}
                  cy={RING_CY}
                  r={RING_R}
                  fill="none"
                  stroke={subjectColor.accent}
                  strokeWidth={RING_STROKE}
                  strokeLinecap="round"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  rotation={-90}
                  origin={`${RING_CX}, ${RING_CY}`}
                />
              )}
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={[styles.ringPercent, { color: chaptersCompleted > 0 && chaptersCompleted === chaptersTotal ? subjectColor.accent : subjectColor.accent + '60' }]}>
                {chaptersTotal > 0 ? Math.round((chaptersCompleted / chaptersTotal) * 100) : 0}%
              </Text>
            </View>
          </View>

          {/* Stats rows */}
          <View style={styles.statsColumn}>
            <View style={styles.statRow}>
              <Icon size={14} color={subjectColor.accent} />
              <View>
                <Text style={styles.statLabel}>Chapters</Text>
                <Text style={styles.statValue}>
                  {chaptersCompleted} <Text style={styles.statDim}>of {chaptersTotal}</Text>
                </Text>
              </View>
            </View>
            <View style={styles.statRow}>
              <Clock size={14} color={subjectColor.accent} />
              <View>
                <Text style={styles.statLabel}>Time Logged</Text>
                <Text style={styles.statValue}>
                  {formatHours(hoursLogged)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}, (prev, next) => {
  return prev.subject.id === next.subject.id
    && prev.subject.name === next.subject.name
    && prev.subject.icon_name === next.subject.icon_name
    && prev.subject.color_index === next.subject.color_index
    && prev.subject.custom_color === next.subject.custom_color
    && prev.chaptersCompleted === next.chaptersCompleted
    && prev.chaptersTotal === next.chaptersTotal
    && prev.hoursLogged === next.hoursLogged
    && prev.isVisible === next.isVisible;
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      overflow: 'hidden',
      ...Shadows.card,
    },
    innerCard: {
      marginHorizontal: Spacing.sm,
      marginBottom: Spacing.sm,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.lg,
    },
    ringContainer: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringCenter: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringPercent: {
      fontSize: ms(22, 0.3),
      fontFamily: FontFamily.bold,
    },
    statsColumn: {
      flex: 1,
      gap: sw(10),
    },
    statRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(8),
    },
    statLabel: {
      fontSize: ms(12, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
    statValue: {
      fontSize: ms(21, 0.3),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    statDim: {
      fontSize: ms(16, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    iconBox: {
      width: ms(36, 0.3),
      height: ms(36, 0.3),
      borderRadius: ms(12),
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    textArea: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      fontSize: ms(17, 0.3),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    code: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginTop: sh(2),
    },
  });
