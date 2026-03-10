import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Shadows, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import {FileText, PlusCircle} from 'phosphor-react-native';
import { PastPaper, SESSION_LABELS } from '@/src/types/database';

const MAX_VISIBLE_PILLS = 1;

interface PastPaperItemProps {
  paper: PastPaper;
  onEdit: (paper: PastPaper) => void;
  onDelete: (id: string) => void;
  onAddNote?: (paper: PastPaper) => void;
  onViewNotes?: (paper: PastPaper) => void;
}

export const PastPaperItem = React.memo(function PastPaperItem({ paper, onEdit, onDelete, onAddNote, onViewNotes }: PastPaperItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [expanded, setExpanded] = useState(false);

  const sessionLabel = SESSION_LABELS[paper.session];
  const header = `Paper ${paper.paperNumber} | ${sessionLabel} ${paper.year}`;
  const scoreColor = paper.score >= 70 ? colors.green : paper.score >= 40 ? colors.orange : colors.red;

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

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      <View style={styles.paperHeader}>
        <Text style={styles.header}>{header}</Text>
        <Text style={[styles.score, { color: scoreColor }]}>{paper.score}%</Text>
      </View>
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
    container: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 16,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
      ...Shadows.card,
    },
    paperHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    header: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
      marginRight: 12,
    },
    score: {
      ...Typography.h3,
      flexShrink: 0,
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
  });
