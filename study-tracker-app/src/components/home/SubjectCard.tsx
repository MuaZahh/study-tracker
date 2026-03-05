import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Spacing, ThemeColors } from '@/src/constants/theme';
import { useTheme } from '@/src/components/common/ThemeContext';
import { getIconForSubject } from '@/src/constants/icons';
import { Subject } from '@/src/types/database';
import { ms, sh, SCREEN_WIDTH, SCREEN_HEIGHT } from '@/src/constants/responsive';

export const CARD_WIDTH = SCREEN_WIDTH - 48;
export const CARD_HEIGHT = SCREEN_HEIGHT * 0.53;

const ICON_SIZE = ms(150);
const ICON_RADIUS = ms(30);
const RING_STROKE = 4;
const RING_GAP = 6; // gap between icon edge and ring
const RING_SIZE = ICON_SIZE + (RING_GAP + RING_STROKE) * 2;
const RING_RECT_SIZE = ICON_SIZE + RING_GAP * 2 + RING_STROKE;
const RING_RECT_RADIUS = ICON_RADIUS + RING_GAP + RING_STROKE / 2;
const RING_RECT_OFFSET = (RING_SIZE - RING_RECT_SIZE) / 2;

// Perimeter of the rounded rect for strokeDasharray
const STRAIGHT = (RING_RECT_SIZE - RING_RECT_RADIUS * 2) * 4;
const CORNERS = 2 * Math.PI * RING_RECT_RADIUS;
const RING_PERIMETER = STRAIGHT + CORNERS;

const ICON_COMPONENT_SIZE = ms(56);

const SPARKLE_CHARS = ['✦', '+', '·', '✧'] as const;

const SPARKLE_POSITIONS = [
  { top: -6, left: -6 },
  { top: -6, right: -6 },
  { bottom: -6, left: -6 },
  { bottom: -6, right: -6 },
] as const;

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(31, h) + s.charCodeAt(i) | 0;
  }
  return h;
}

function generateSparkles(name: string) {
  const h = hashString(name) >>> 0;
  return SPARKLE_POSITIONS.map((pos, i) => {
    const bits = (h >>> (i * 8)) & 0xFF;
    const charIdx = bits % SPARKLE_CHARS.length;
    const fontSize = ms(8 + (bits % 4));          // 8–11
    const opacity = 0.4 + ((bits % 31) / 100);    // 0.4–0.7
    return { char: SPARKLE_CHARS[charIdx], pos, fontSize, opacity, key: i };
  });
}

interface SubjectCardProps {
  subject: Subject;
  dueCount?: number;
  chapterProgress?: { completed: number; total: number };
  onPress: (subject: Subject) => void;
  onLongPress?: (subject: Subject) => void;
  cardHeight?: number;
}

export const SubjectCard = React.memo(function SubjectCard({ subject, dueCount, chapterProgress, onPress, onLongPress, cardHeight }: SubjectCardProps) {
  const IconComponent = useMemo(() => getIconForSubject(subject.name), [subject.name]);
  const sparkles = useMemo(() => generateSparkles(subject.name), [subject.name]);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const progress = chapterProgress && chapterProgress.total > 0
    ? chapterProgress.completed / chapterProgress.total
    : 0;
  const strokeDashoffset = RING_PERIMETER * (1 - progress);
  const showProgress = chapterProgress && chapterProgress.total > 0;

  return (
    <TouchableOpacity
      style={[styles.card, cardHeight != null && { height: cardHeight }]}
      activeOpacity={0.9}
      onLongPress={onLongPress ? () => onLongPress(subject) : undefined}
      delayLongPress={400}
    >
      {/* Icon with progress ring */}
      <View style={styles.ringWrapper}>
        {showProgress && (
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
            {/* Background track */}
            <Rect
              x={RING_RECT_OFFSET}
              y={RING_RECT_OFFSET}
              width={RING_RECT_SIZE}
              height={RING_RECT_SIZE}
              rx={RING_RECT_RADIUS}
              ry={RING_RECT_RADIUS}
              stroke={colors.border}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            {/* Progress arc */}
            <Rect
              x={RING_RECT_OFFSET}
              y={RING_RECT_OFFSET}
              width={RING_RECT_SIZE}
              height={RING_RECT_SIZE}
              rx={RING_RECT_RADIUS}
              ry={RING_RECT_RADIUS}
              stroke={colors.focusBlue}
              strokeWidth={RING_STROKE}
              fill="none"
              strokeDasharray={`${RING_PERIMETER}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </Svg>
        )}
        <View style={styles.iconWrapper}>
          <View style={styles.iconContainer}>
            <IconComponent size={ICON_COMPONENT_SIZE} color={colors.focusBlue} strokeWidth={1.5} />
          </View>
          {/* Sparkle particles */}
          {sparkles.map((s) => (
            <View key={s.key} style={[styles.sparkle, s.pos]}>
              <Text style={{ fontSize: s.fontSize, opacity: s.opacity, color: colors.focusBlue }}>{s.char}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Subject name — fixed height for 2 lines so button position is consistent */}
      <View style={styles.nameContainer}>
        <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit>{subject.name}</Text>
      </View>

      {/* Syllabus year badge */}
      {subject.syllabus_year && (
        <Text style={styles.syllabusYear}>Syllabus {subject.syllabus_year}</Text>
      )}

      {/* Chapter progress text */}
      {showProgress && (
        <Text style={styles.progressText}>
          {chapterProgress.completed}/{chapterProgress.total} chapters done
        </Text>
      )}

      {/* Focus Blue pill button */}
      <TouchableOpacity style={styles.button} onPress={() => onPress(subject)} activeOpacity={0.75}>
        <Text style={styles.buttonText}>
          {dueCount ? `Start Revision: ${dueCount} Topic${dueCount === 1 ? '' : 's'}` : "Let's go!"}
        </Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}, (prev, next) => {
  return (
    prev.subject.id === next.subject.id &&
    prev.subject.name === next.subject.name &&
    prev.subject.syllabus_year === next.subject.syllabus_year &&
    prev.dueCount === next.dueCount &&
    prev.chapterProgress?.completed === next.chapterProgress?.completed &&
    prev.chapterProgress?.total === next.chapterProgress?.total &&
    prev.cardHeight === next.cardHeight
  );
});

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.white,
      borderRadius: ms(20),
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: ms(Spacing.xl),
      paddingTop: sh(24),
      paddingBottom: 20,
      borderWidth: 1,
      borderColor: isDark ? colors.border : '#00000010',
    },
    ringWrapper: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: sh(24),
    },
    iconWrapper: {
      position: 'relative',
      overflow: 'visible',
    },
    sparkle: {
      position: 'absolute',
    },
    ringSvg: {
      position: 'absolute',
    },
    iconContainer: {
      width: ICON_SIZE,
      height: ICON_SIZE,
      borderRadius: ICON_RADIUS,
      backgroundColor: colors.focusBlue + '20',
      alignItems: 'center',
      justifyContent: 'center',
    },
    nameContainer: {
      height: ms(32) * 2, // fixed height for 2 lines
      justifyContent: 'center',
      marginBottom: sh(8),
    },
    name: {
      fontSize: ms(24),
      fontWeight: '800',
      color: colors.primaryText,
      textAlign: 'center',
      lineHeight: ms(32),
    },
    syllabusYear: {
      fontSize: ms(12),
      fontWeight: '500',
      color: colors.secondaryText,
      marginBottom: sh(4),
    },
    progressText: {
      fontSize: ms(14),
      fontWeight: '500',
      color: colors.secondaryText,
      marginBottom: sh(18),
    },
    button: {
      backgroundColor: colors.focusBlue,
      paddingVertical: sh(18),
      borderRadius: ms(12),
      width: '100%',
      alignItems: 'center',
      marginTop: sh(12),
      marginHorizontal: 16,
    },
    buttonText: {
      fontSize: ms(17),
      fontWeight: '600',
      color: '#FFFFFF',
      letterSpacing: 0.3,
    },
  });
