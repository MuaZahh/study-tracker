import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';
import { FileText, PlusCircle, PencilSimple, Trash } from 'phosphor-react-native';
import { PastPaper, SESSION_LABELS } from '@/src/types/database';

interface PastPaperItemProps {
  paper: PastPaper;
  onEdit: (paper: PastPaper) => void;
  onDelete: (id: string) => void;
  onAddNote?: (paper: PastPaper) => void;
  onViewNotes?: (paper: PastPaper) => void;
}

const SCORE_THRESHOLD_HIGH = 80;
const SCORE_THRESHOLD_MID = 50;

function getScoreColor(score: number, colors: ThemeColors): string {
  if (score >= SCORE_THRESHOLD_HIGH) return colors.green;
  if (score >= SCORE_THRESHOLD_MID) return colors.orange;
  return colors.red;
}

function getScoreLabel(score: number): string {
  if (score >= SCORE_THRESHOLD_HIGH) return 'EXCELLENT';
  if (score >= 60) return 'SOLID';
  if (score >= SCORE_THRESHOLD_MID) return 'FAIR';
  return 'REVIEW';
}

export const PastPaperItem = React.memo(function PastPaperItem({ paper, onEdit, onDelete, onAddNote, onViewNotes }: PastPaperItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const sessionLabel = SESSION_LABELS[paper.session];
  const header = `Paper ${paper.paperNumber} | ${sessionLabel} ${paper.year}`;
  const scoreColor = getScoreColor(paper.score, colors);

  const notes = paper.notes ?? [];
  const chapters = paper.difficultChapters;

  const showManageSheet = () => {
    alert('Manage Past Paper', undefined, [
      { text: 'Edit Past Paper', icon: PencilSimple, onPress: () => onEdit(paper) },
      { text: 'Delete Past Paper', icon: Trash, style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    alert(
      'Delete Past Paper',
      `This will permanently delete Paper ${paper.paperNumber} (${sessionLabel} ${paper.year}) including all notes and linked chapters. This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(paper.id) },
      ]
    );
  };

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.7}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Zone 1: Context overline — session + year */}
      <Text style={styles.overline}>{sessionLabel} {paper.year}</Text>

      {/* Zone 2: Title + hero score with label */}
      <View style={styles.heroRow}>
        <Text style={styles.title}>Paper {paper.paperNumber}</Text>
        <View style={styles.scoreCol}>
          <Text style={[styles.score, { color: scoreColor }]}>{paper.score}%</Text>
          <Text style={[styles.scoreLabel, { color: scoreColor }]}>{getScoreLabel(paper.score)}</Text>
        </View>
      </View>

      {/* Zone 3: Difficult chapters as outline chips */}
      {chapters.length > 0 && (
        <View style={styles.chipsRow}>
          {chapters.map((ch) => (
            <View key={ch.id} style={styles.chip}>
              <Text style={styles.chipText} numberOfLines={1}>{ch.name}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Zone 4: Action footer — notes */}
      <View style={styles.actionRow}>
        {notes.length > 0 ? (
          <TouchableOpacity
            onPress={() => onViewNotes?.(paper)}
            activeOpacity={0.6}
            style={styles.actionButton}
          >
            <FileText size={15} color={colors.accent} />
            <Text style={styles.actionLabel}>{notes.length} Note{notes.length !== 1 ? 's' : ''}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={() => onAddNote?.(paper)}
            activeOpacity={0.6}
            style={styles.actionButton}
          >
            <PlusCircle size={15} color={colors.gray} />
            <Text style={styles.actionLabelDim}>Add Note</Text>
          </TouchableOpacity>
        )}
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
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
      marginBottom: sh(10),
    },

    // Zone 1: Context
    overline: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },

    // Zone 2: Hero
    heroRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: Spacing.smd,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    scoreCol: {
      alignItems: 'flex-end',
    },
    score: {
      ...Typography.h2,
    },
    scoreLabel: {
      fontSize: ms(9, 0.3),
      fontFamily: FontFamily.bold,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginTop: sh(2),
    },

    // Zone 3: Chapter chips
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.sm,
      marginBottom: Spacing.smd,
    },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.full,
      paddingVertical: sh(4),
      paddingHorizontal: ms(12),
    },
    chipText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    // Zone 4: Actions
    actionRow: {
      flexDirection: 'row',
      gap: Spacing.lg,
      marginTop: Spacing.md,
    },
    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: Spacing.sm,
    },
    actionLabel: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accent,
    },
    actionLabelDim: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.medium,
      color: colors.gray,
    },
  });
