import React, { useMemo, memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BookOpen } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Typography, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

export interface RevisionItem {
  id: string;
  sessionId: string;
  revisionId: string;
  subjectId: string;
  chapterId?: string;
  title: string;
  subject: string;
  iconColor: string;
  iconBg: string;
  completed: boolean;
  flashcardTotal?: number;
  flashcardMastered?: number;
  flashcardWeak?: number;
  flashcardUnseen?: number;
  totalTimesRevised?: number;
  lastRevisedDate?: string | null;
  /** History of past revisions (oldest → newest). true = completed, false = missed. */
  revisionHistory?: boolean[];
}

interface RevisionCardProps {
  items: RevisionItem[];
  onToggle?: (id: string) => void;
  flashcardCount?: number;
  onStudyFlashcards?: () => void;
  /** Use card2 bg for cards inside bottom sheets where card bg blends in */
  inSheet?: boolean;
}

function CheckIcon({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 13 13" fill="none">
      <Path d="M2 6.5L5 9.5L11 3" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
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

function formatLastRevised(dateStr: string | null | undefined): string {
  if (!dateStr) return 'First revision';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (dateStr === todayStr) return 'Revised today';
  const then = new Date(dateStr + 'T00:00:00');
  const diffDays = Math.round((now.getTime() - then.getTime()) / 86_400_000);
  if (diffDays === 1) return 'Last revised yesterday';
  if (diffDays < 7) return `Last revised ${diffDays}d ago`;
  if (diffDays < 30) return `Last revised ${Math.floor(diffDays / 7)}w ago`;
  return `Last revised ${Math.floor(diffDays / 30)}mo ago`;
}

// ── Mini timeline: 5 boxes showing last 5 scheduled revisions ────────────

const BOX_COUNT = 5;
const BOX_SIZE = 12;
const BOX_GAP = 4;

function RevisionTimeline({
  history,
  accentColor,
  borderColor,
}: {
  history: boolean[];
  accentColor: string;
  borderColor: string;
}) {
  // Take the last 5 entries (most recent on the right)
  const lastFive = history.length > BOX_COUNT
    ? history.slice(history.length - BOX_COUNT)
    : history;

  // Pad from the left with undefined (empty slots) if fewer than 5
  const boxes: Array<boolean | undefined> = [
    ...Array<undefined>(BOX_COUNT - lastFive.length).fill(undefined),
    ...lastFive,
  ];

  return (
    <View style={timelineStyles.row}>
      {boxes.map((status, i) => (
        <View
          key={i}
          style={[
            timelineStyles.box,
            status === true
              ? { backgroundColor: accentColor }
              : [timelineStyles.boxEmpty, { borderColor }],
          ]}
        />
      ))}
    </View>
  );
}

const timelineStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: BOX_GAP,
  },
  box: {
    width: BOX_SIZE,
    height: BOX_SIZE,
    borderRadius: 3,
  },
  boxEmpty: {
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
});

// ── Header ───────────────────────────────────────────────────────────────

export function RevisionCardHeader({
  items,
  selectedDate,
  canExpand = false,
  onViewAll,
}: {
  items: RevisionItem[];
  selectedDate?: string;
  canExpand?: boolean;
  onViewAll?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dateLabel = useMemo(() => selectedDate ? formatDateLabel(selectedDate) : "Today's Revisions", [selectedDate]);

  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{dateLabel}</Text>
      {canExpand && onViewAll && (
        <TouchableOpacity onPress={onViewAll} activeOpacity={0.7}>
          <Text style={styles.viewAllText}>VIEW ALL</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Card list ────────────────────────────────────────────────────────────

function RevisionCardComponent({ items, onToggle, inSheet = false }: RevisionCardProps & { selectedDate?: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const cardBg = inSheet ? colors.card2 : colors.card;

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No revisions on this day</Text>
      </View>
    );
  }

  return (
    <View style={styles.cardList}>
      {items.map((item) => {
        const history = item.revisionHistory ?? [];
        const timesRevised = item.totalTimesRevised ?? 0;
        const lastRevised = formatLastRevised(item.lastRevisedDate);

        return (
          <View
            key={item.id}
            style={[styles.card, { backgroundColor: cardBg }, item.completed && styles.cardCompleted]}
          >
            {/* Top row: icon + text + checkbox + chevron */}
            <View style={styles.cardRow}>
              <View style={[styles.iconCircle, { backgroundColor: item.iconBg }]}>
                <BookOpen size={ms(18)} color={item.iconColor} weight="fill" />
              </View>
              <View style={styles.textSection}>
                <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.itemSubtitle} numberOfLines={1}>
                  {item.subject.toUpperCase()}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => onToggle?.(item.id)}
                hitSlop={{ top: 11, bottom: 11, left: 11, right: 11 }}
                activeOpacity={0.7}
                accessibilityRole="checkbox"
                accessibilityLabel={item.completed ? 'Revision completed' : 'Mark revision complete'}
              >
                <View style={[styles.checkbox, item.completed && styles.checkboxChecked]}>
                  {item.completed && <CheckIcon color={colors.primaryText} />}
                </View>
              </TouchableOpacity>
            </View>

            {/* Bottom: centered revision history */}
            <View style={styles.bottomSection}>
              {history.length > 0 ? (
                <>
                  <View style={styles.timelineRow}>
                    <Text style={styles.timelineLabel}>REVISION HISTORY</Text>
                    <RevisionTimeline
                      history={history}
                      accentColor={item.iconColor}
                      borderColor={colors.border}
                    />
                    <Text style={styles.timelineCount}>{timesRevised}×</Text>
                  </View>
                  <Text style={styles.metaText}>{lastRevised}</Text>
                </>
              ) : (
                <Text style={styles.metaText}>First revision for this chapter</Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export const RevisionCard = memo(RevisionCardComponent);

// ── Styles ───────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Header
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: sh(14),
    },
    sectionTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    viewAllText: {
      ...Typography.overline,
      color: colors.purple,
      fontSize: ms(11, 0.3),
    },

    // Card list
    cardList: {
      gap: sh(10),
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: sw(16),
    },
    cardCompleted: {
      opacity: 0.4,
    },

    // Top row
    cardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
    },
    iconCircle: {
      width: ms(42, 0.3),
      height: ms(42, 0.3),
      borderRadius: ms(21, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
    textSection: {
      flex: 1,
      minWidth: 0,
    },
    itemTitle: {
      ...Typography.body,
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    itemSubtitle: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: sh(3),
      fontSize: ms(11, 0.3),
    },

    // Checkbox
    checkbox: {
      width: ms(22, 0.3),
      height: ms(22, 0.3),
      borderRadius: ms(6),
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },

    // Bottom section: centered
    bottomSection: {
      alignItems: 'center',
      marginTop: sh(14),
      paddingTop: sh(12),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border + '40',
      gap: sh(6),
    },
    timelineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(10),
    },
    timelineLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      fontSize: ms(9, 0.3),
    },
    timelineCount: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
    metaText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    // Empty state
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: sh(24),
    },
    emptyText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
  });
