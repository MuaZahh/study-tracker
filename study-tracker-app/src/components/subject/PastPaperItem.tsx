import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { FileText, PlusCircle } from 'phosphor-react-native';
import { PastPaper, SESSION_LABELS } from '@/src/types/database';

const MAX_VISIBLE_PILLS = 1;

interface PastPaperItemProps {
  paper: PastPaper;
  onEdit: (paper: PastPaper) => void;
  onDelete: (id: string) => void;
  onAddNote?: (paper: PastPaper) => void;
  onViewNotes?: (paper: PastPaper) => void;
}

function getScoreStyle(score: number): { bg: string; text: string; label: string } {
  if (score >= 75) return { bg: 'rgba(34,197,94,0.15)', text: '#22C55E', label: `${score}%` };
  if (score >= 50) return { bg: 'rgba(245,158,11,0.15)', text: '#F59E0B', label: `${score}%` };
  return { bg: 'rgba(239,68,68,0.15)', text: '#EF4444', label: `${score}%` };
}

export const PastPaperItem = React.memo(function PastPaperItem({ paper, onEdit, onDelete, onAddNote, onViewNotes }: PastPaperItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [expanded, setExpanded] = useState(false);

  const sessionLabel = SESSION_LABELS[paper.session];
  const title = `Paper ${paper.paperNumber} \u2014 ${sessionLabel}`;
  const header = `Paper ${paper.paperNumber} | ${sessionLabel} ${paper.year}`;
  const scoreStyle = getScoreStyle(paper.score);

  const notes = paper.notes ?? [];
  const chapters = paper.difficultChapters;
  const hasOverflow = chapters.length > MAX_VISIBLE_PILLS;
  const visibleChapters = expanded ? chapters : chapters.slice(0, MAX_VISIBLE_PILLS);

  const showManageSheet = () => {
    alert('Manage Past Paper', undefined, [
      { text: 'Edit Past Paper', onPress: () => onEdit(paper) },
      { text: 'Delete Past Paper', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    alert(
      'Delete Past Paper',
      `Delete ${header}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(paper.id) },
      ]
    );
  };

  // Build metadata items for the second row
  const metaItems: string[] = [];
  if (chapters.length > 0) {
    metaItems.push(`${chapters.length} difficult chapter${chapters.length !== 1 ? 's' : ''}`);
  }
  if (notes.length > 0) {
    metaItems.push(`${notes.length} note${notes.length !== 1 ? 's' : ''}`);
  }

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.7}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Top row: title + score badge */}
      <View style={styles.topRow}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <View style={[styles.scoreBadge, { backgroundColor: scoreStyle.bg }]}>
          <Text style={[styles.scoreBadgeText, { color: scoreStyle.text }]}>{scoreStyle.label}</Text>
        </View>
      </View>

      {/* Second row: year + metadata */}
      <View style={styles.metaRow}>
        <Text style={styles.yearText}>{paper.year}</Text>
        {metaItems.map((item, i) => (
          <React.Fragment key={item}>
            <Text style={styles.metaDot}>{'\u00B7'}</Text>
            <Text style={styles.metaText}>{item}</Text>
          </React.Fragment>
        ))}
      </View>

      {/* Difficult chapters pills */}
      {chapters.length > 0 && (
        <View style={styles.difficultRow}>
          <Text style={styles.difficultLabel}>Difficult:</Text>
          <View style={styles.pillsWrap}>
            {visibleChapters.map((ch) => (
              <View key={ch.id} style={styles.pill}>
                <Text style={styles.pillText} numberOfLines={1}>{ch.name}</Text>
              </View>
            ))}
            {hasOverflow && (
              <TouchableOpacity
                style={styles.pill}
                onPress={() => setExpanded((prev) => !prev)}
                activeOpacity={0.6}
              >
                <Text style={styles.pillText}>{expanded ? 'Show less' : `+${chapters.length - MAX_VISIBLE_PILLS}`}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Notes row */}
      <View style={styles.notesRow}>
        <View style={styles.notesLabelRow}>
          <Text style={styles.notesLabel}>My Notes</Text>
          {notes.length > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{notes.length}</Text>
            </View>
          )}
        </View>
        <View style={styles.noteIcons}>
          {notes.length > 0 && (
            <TouchableOpacity onPress={() => onViewNotes?.(paper)} activeOpacity={0.6} style={styles.iconHit}>
              <FileText size={16} color={colors.accent} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => onAddNote?.(paper)} activeOpacity={0.6} style={styles.iconHit}>
            <PlusCircle size={16} color={colors.accent} />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}, (prev, next) => {
  return (
    prev.paper.id === next.paper.id &&
    prev.paper.score === next.paper.score &&
    prev.paper.session === next.paper.session &&
    prev.paper.year === next.paper.year &&
    prev.paper.paperNumber === next.paper.paperNumber &&
    prev.paper.difficultChapters.length === next.paper.difficultChapters.length &&
    (prev.paper.notes ?? []).length === (next.paper.notes ?? []).length
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 14,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
    },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    title: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
      marginRight: 12,
    },
    scoreBadge: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 6,
      flexShrink: 0,
    },
    scoreBadgeText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 10,
    },
    yearText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.bold,
      color: colors.secondaryText,
    },
    metaDot: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginHorizontal: 6,
    },
    metaText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    difficultRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: 4,
    },
    difficultLabel: {
      ...Typography.overline,
      color: colors.grayDark,
      marginRight: 6,
      marginTop: 3,
    },
    pillsWrap: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
    },
    pill: {
      backgroundColor: colors.redDim,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    pillText: {
      ...Typography.caption,
      fontSize: 10,
      color: colors.red,
    },
    notesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.04)',
    },
    notesLabelRow: {
      flexDirection: 'row' as const,
      alignItems: 'center',
      gap: 6,
    },
    notesLabel: {
      ...Typography.caption,
      color: colors.gray,
    },
    countBadge: {
      backgroundColor: colors.card2,
      borderRadius: 999,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    countBadgeText: {
      ...Typography.caption,
      color: colors.primaryText,
    },
    noteIcons: {
      flexDirection: 'row' as const,
      gap: 16,
    },
    iconHit: {
      padding: 4,
    },
  });
