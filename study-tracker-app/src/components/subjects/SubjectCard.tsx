import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { Clock, CaretRight } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, ThemeColors, BorderRadius, FontFamily } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { resolveIcon } from '@/src/constants/icons';
import { Subject } from '@/src/types/database';

// Progress ring — tall, matches card height
const RING_SIZE = ms(72, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.42);
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

interface SubjectCardProps {
  subject: Subject;
  chaptersCompleted: number;
  chaptersTotal: number;
  hoursLogged: number;
  onPress: () => void;
  onLongPress?: () => void;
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
}: SubjectCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const colorEntry = resolveSubjectAccent(subject);
  const Icon = resolveIcon(subject.icon_name);
  const pct = chaptersTotal > 0 ? Math.round((chaptersCompleted / chaptersTotal) * 100) : 0;
  const progress = chaptersTotal > 0 ? chaptersCompleted / chaptersTotal : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
    >
      {/* Icon circle */}
      <View style={[styles.iconCircle, { backgroundColor: colorEntry.accent + '30' }]}>
        {Icon && <Icon size={ms(20)} color={colorEntry.accent} weight="fill" />}
      </View>

      {/* Name + time */}
      <View style={styles.textArea}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.3}>{subject.name}</Text>
        <View style={styles.timeRow}>
          <Clock size={ms(12)} color={colors.secondaryText} />
          <Text style={styles.timeText}>{formatHours(hoursLogged)}</Text>
        </View>
      </View>

      {/* Progress ring with % + fraction inside */}
      <View style={styles.ringWrapper}>
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <SvgCircle
            cx={RING_CX} cy={RING_CY} r={RING_R}
            fill="none" stroke={colors.track} strokeWidth={4}
          />
          {progress > 0 && (
            <SvgCircle
              cx={RING_CX} cy={RING_CY} r={RING_R}
              fill="none" stroke={colorEntry.accent} strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE} strokeDashoffset={dashOffset}
              rotation={-90} origin={`${RING_CX}, ${RING_CY}`}
            />
          )}
        </Svg>
        <View style={styles.ringCenter}>
          <Text style={[styles.ringPct, { color: colorEntry.accent }]}>{pct}%</Text>
          <Text style={styles.ringFraction}>{chaptersCompleted}/{chaptersTotal}</Text>
        </View>
      </View>

      {/* Chevron */}
      <CaretRight size={ms(16)} color={colors.secondaryText} weight="bold" />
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
    && prev.hoursLogged === next.hoursLogged;
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      paddingVertical: sh(16),
      paddingHorizontal: sw(16),
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(14),
    },

    // Icon
    iconCircle: {
      width: ms(44, 0.3),
      height: ms(44, 0.3),
      borderRadius: BorderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Name + time
    textArea: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      ...Typography.body,
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
      marginTop: sh(4),
    },
    timeText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    // Ring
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
    ringPct: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.bold,
      lineHeight: ms(16, 0.3),
    },
    ringFraction: {
      fontSize: ms(9, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.secondaryText,
      marginTop: sh(1),
    },
  });
