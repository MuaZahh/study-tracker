import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';
import {
  Calculator, Atom, FlaskConical, Leaf, BookOpen,
  Landmark, Globe, Monitor, TrendingUp, Pen,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors } from '@/src/constants/theme';
import { Subject } from '@/src/types/database';

// Color mapping per icon_name
const SUBJECT_COLORS: Record<string, { accent: string; iconBg: string }> = {
  Atom:         { accent: '#60A5FA', iconBg: '#1E2636' },
  FlaskConical: { accent: '#5EEAD4', iconBg: '#1E2627' },
  Calculator:   { accent: '#C084FC', iconBg: '#262230' },
  Leaf:         { accent: '#34D399', iconBg: '#1E2822' },
  BookOpen:     { accent: '#F59E0B', iconBg: '#282218' },
  Landmark:     { accent: '#F87171', iconBg: '#281818' },
  Globe:        { accent: '#38BDF8', iconBg: '#182028' },
  Monitor:      { accent: '#A78BFA', iconBg: '#1E1E30' },
  TrendingUp:   { accent: '#FB923C', iconBg: '#28201A' },
  Pen:          { accent: '#E879F9', iconBg: '#281828' },
};
const DEFAULT_COLOR = { accent: '#8B8FA0', iconBg: '#1E2030' };

const ICON_MAP: Record<string, LucideIcon> = {
  Calculator, Atom, FlaskConical, Leaf, BookOpen,
  Landmark, Globe, Monitor, TrendingUp, Pen,
};

// Progress ring constants
const RING_SIZE = 42;
const RING_CX = 21;
const RING_CY = 21;
const RING_R = 16;
const CIRCUMFERENCE = 2 * Math.PI * RING_R; // ≈ 100.5

interface SubjectCardProps {
  subject: Subject;
  chaptersCompleted: number;
  chaptersTotal: number;
  hoursLogged: number;
  onPress: () => void;
  onLongPress?: () => void;
}

export function SubjectCard({
  subject,
  chaptersCompleted,
  chaptersTotal,
  hoursLogged,
  onPress,
  onLongPress,
}: SubjectCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const subjectColor = SUBJECT_COLORS[subject.icon_name] ?? DEFAULT_COLOR;
  const Icon = ICON_MAP[subject.icon_name];
  const progress = chaptersTotal > 0 ? chaptersCompleted / chaptersTotal : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
    >
      {/* Icon box */}
      <View style={[styles.iconBox, { backgroundColor: subjectColor.iconBg }]}>
        {Icon && <Icon size={16} color={subjectColor.accent} strokeWidth={1.5} />}
      </View>

      {/* Text info */}
      <View style={styles.textArea}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>{subject.name}</Text>
          {subject.syllabus_year && (
            <Text style={styles.code}>{subject.syllabus_year}</Text>
          )}
        </View>
        <Text style={styles.stats} numberOfLines={1}>
          {chaptersTotal} chapter{chaptersTotal !== 1 ? 's' : ''} · {hoursLogged}h logged
        </Text>
      </View>

      {/* Progress ring area */}
      <View style={styles.progressArea}>
        <View style={styles.labels}>
          <Text style={styles.fraction}>{chaptersCompleted}/{chaptersTotal}</Text>
          <Text style={styles.chaptersLabel}>chapters</Text>
        </View>
        <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
          {/* Track */}
          <SvgCircle
            cx={RING_CX}
            cy={RING_CY}
            r={RING_R}
            fill="none"
            stroke={colors.track}
            strokeWidth={3}
          />
          {/* Progress arc */}
          {chaptersTotal > 0 && (
            <SvgCircle
              cx={RING_CX}
              cy={RING_CY}
              r={RING_R}
              fill="none"
              stroke={subjectColor.accent}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              rotation={-90}
              origin={`${RING_CX}, ${RING_CY}`}
            />
          )}
          {/* Book icon centered */}
          <Path
            d="M13 13h4.5a3 3 0 013 3v10.5a2 2 0 00-2-2H13z"
            stroke={subjectColor.accent}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            scale={0.67}
            translate={[RING_CX - 8, RING_CY - 8]}
          />
          <Path
            d="M29 13h-4.5a3 3 0 00-3 3v10.5a2 2 0 012-2H29z"
            stroke={subjectColor.accent}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            scale={0.67}
            translate={[RING_CX - 8, RING_CY - 8]}
          />
        </Svg>
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      padding: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.06)',
    },
    iconBox: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    textArea: {
      flex: 1,
      minWidth: 0,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 6,
    },
    name: {
      fontSize: 14,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flexShrink: 1,
    },
    code: {
      fontSize: 10,
      fontFamily: FontFamily.regular,
      color: colors.gray,
    },
    stats: {
      fontSize: 10,
      fontFamily: FontFamily.regular,
      color: colors.gray,
      marginTop: 2,
    },
    progressArea: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 0,
    },
    labels: {
      alignItems: 'flex-end',
    },
    fraction: {
      fontSize: 11,
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    chaptersLabel: {
      fontSize: 8,
      fontFamily: FontFamily.regular,
      color: colors.gray,
    },
  });
