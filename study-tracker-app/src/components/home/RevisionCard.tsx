import React, { useMemo, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {BookOpen} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Shadows, Typography } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

export interface RevisionItem {
  id: string;
  sessionId: string;
  revisionId: string;
  subjectId: string;
  title: string;
  subject: string;
  iconColor: string;
  iconBg: string;
  completed: boolean;
}

interface RevisionCardProps {
  items: RevisionItem[];
  onToggle?: (id: string) => void;
  flashcardCount?: number;
  onStudyFlashcards?: () => void;
}

function CheckIcon({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 13 13" fill="none">
      <Path d="M2 6.5L5 9.5L11 3" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Single continuous progress bar that fills proportionally */
function ProgressBar({ completedCount, totalCount, trackColor, greenColor }: {
  completedCount: number;
  totalCount: number;
  trackColor: string;
  greenColor: string;
}) {
  const progress = totalCount > 0 ? completedCount / totalCount : 0;
  const fillAnim = useRef(new Animated.Value(0)).current;
  const lastShown = useRef(0);

  useEffect(() => {
    fillAnim.setValue(lastShown.current);
    Animated.timing(fillAnim, {
      toValue: progress,
      duration: progress === lastShown.current ? 0 : 400,
      useNativeDriver: true,
    }).start(() => {
      lastShown.current = progress;
    });
  }, [completedCount, totalCount]);

  return (
    <View style={{ height: 5, borderRadius: 2.5, backgroundColor: trackColor, overflow: 'hidden' }}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          right: 0,
          backgroundColor: greenColor,
          borderRadius: 2.5,
          transformOrigin: 'left',
          transform: [{ scaleX: fillAnim }],
        }}
      />
    </View>
  );
}

function formatDateLabel(dateStr: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;
  if (dateStr === todayStr) return "Today's Revisions";
  const date = new Date(dateStr + 'T00:00:00');
  const month = date.toLocaleDateString(undefined, { month: 'short' });
  return `${month} ${date.getDate()} Revisions`;
}

export function RevisionCardHeader({ items, selectedDate }: { items: RevisionItem[]; selectedDate?: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const completedCount = items.filter((i) => i.completed).length;
  const label = selectedDate ? formatDateLabel(selectedDate) : "Today's Revisions";

  return (
    <>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{label}</Text>
        {items.length > 0 && (
          <Text style={styles.sectionCount}>{completedCount} of {items.length}</Text>
        )}
      </View>
      {items.length > 0 && (
        <View style={styles.progressRow}>
          <ProgressBar
            completedCount={completedCount}
            totalCount={items.length}
            trackColor={colors.track}
            greenColor={colors.green}
          />
        </View>
      )}
    </>
  );
}

export function RevisionCard({ items, onToggle, flashcardCount = 0, onStudyFlashcards, selectedDate }: RevisionCardProps & { selectedDate?: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isToday = !selectedDate || selectedDate === (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>{isToday ? 'No revisions due today' : 'No revisions on this day'}</Text>
        <Text style={styles.emptySubtext}>{isToday ? "You're all caught up!" : 'Select another date'}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {items.map((item, i) => (
        <React.Fragment key={item.id}>
          <TouchableOpacity
            style={[styles.row, item.completed && styles.rowCompleted]}
            onPress={() => onToggle?.(item.id)}
            activeOpacity={0.7}
          >
            <View style={[styles.iconBox, { backgroundColor: item.iconBg }]}>
              <BookOpen size={18} color={item.iconColor} />
            </View>
            <View style={styles.textSection}>
              <Text
                style={[styles.itemTitle, item.completed && styles.titleCompleted]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
              <Text style={styles.itemSubtitle} numberOfLines={1}>
                {item.subject}
              </Text>
            </View>
            <View style={[styles.checkbox, item.completed && styles.checkboxChecked]}>
              {item.completed && <CheckIcon color={colors.green} />}
            </View>
          </TouchableOpacity>
          {i < items.length - 1 && <View style={styles.divider} />}
        </React.Fragment>
      ))}
      {flashcardCount > 0 && (
        <TouchableOpacity
          style={styles.flashcardLink}
          onPress={onStudyFlashcards}
          activeOpacity={0.7}
        >
          <Text style={styles.flashcardLinkText}>
            Study {flashcardCount} flashcard{flashcardCount !== 1 ? 's' : ''} →
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: sh(10),
    },
    sectionTitle: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    sectionCount: {
      ...Typography.captionSmall,
      color: colors.gray,
    },
    progressRow: {
      marginBottom: sh(14),
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: ms(18),
      paddingVertical: sh(6),
      ...Shadows.card,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
      paddingVertical: sh(12),
      paddingHorizontal: sw(14),
    },
    rowCompleted: {
      opacity: 0.45,
    },
    iconBox: {
      width: ms(34, 0.3),
      height: ms(34, 0.3),
      borderRadius: ms(10),
      alignItems: 'center',
      justifyContent: 'center',
    },
    textSection: {
      flex: 1,
      minWidth: 0,
    },
    itemTitle: {
      fontSize: ms(14, 0.3),
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    titleCompleted: {
      textDecorationLine: 'line-through',
      color: colors.gray,
    },
    itemSubtitle: {
      fontSize: ms(13, 0.3),
      fontFamily: FontFamily.medium,
      color: colors.secondaryText,
      marginTop: 2,
    },
    checkbox: {
      width: ms(22, 0.3),
      height: ms(22, 0.3),
      borderRadius: ms(6),
      borderWidth: 1.5,
      borderColor: colors.grayDark,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.greenDim,
      borderColor: colors.green,
    },
    divider: {
      height: 1,
      backgroundColor: colors.track,
      opacity: 0.5,
      marginHorizontal: sw(14),
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: sh(24),
    },
    emptyText: {
      ...Typography.caption,
      color: colors.gray,
    },
    emptySubtext: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginTop: 4,
      opacity: 0.7,
    },
    flashcardLink: {
      paddingHorizontal: sw(14),
      paddingVertical: sh(8),
    },
    flashcardLinkText: {
      ...Typography.captionSmall,
      color: colors.accent,
    },
  });
