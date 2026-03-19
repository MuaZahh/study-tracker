import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, LayoutChangeEvent } from 'react-native';
import { CaretDown, CaretUp } from 'phosphor-react-native';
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

export const PastPaperItem = React.memo(function PastPaperItem({ paper, onEdit, onDelete, onAddNote, onViewNotes }: PastPaperItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const sessionLabel = SESSION_LABELS[paper.session];
  const header = `Paper ${paper.paperNumber} | ${sessionLabel} ${paper.year}`;
  const scoreColor = getScoreColor(paper.score, colors);

  const notes = paper.notes ?? [];
  const chapters = paper.difficultChapters;

  // Expandable difficult chapters — compare hidden full-height vs clamped height
  const [chaptersExpanded, setChaptersExpanded] = useState(false);
  const [chaptersTruncated, setChaptersTruncated] = useState(false);
  const fullHeight = React.useRef(0);
  const clampedHeight = React.useRef(0);
  const truncationLocked = React.useRef(false);

  const checkTruncation = () => {
    // Once we know it's truncated, lock it — expanding changes the clamped
    // height to match full height, but the text is still truncatable.
    if (truncationLocked.current) return;
    if (fullHeight.current > 0 && clampedHeight.current > 0) {
      const isTruncated = fullHeight.current > clampedHeight.current + 2;
      if (isTruncated) truncationLocked.current = true;
      setChaptersTruncated(isTruncated);
    }
  };

  const onFullLayout = (e: LayoutChangeEvent) => {
    fullHeight.current = e.nativeEvent.layout.height;
    checkTruncation();
  };

  const onClampedLayout = (e: LayoutChangeEvent) => {
    // Only measure clamped height when not expanded
    if (!chaptersExpanded) {
      clampedHeight.current = e.nativeEvent.layout.height;
      checkTruncation();
    }
  };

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
      `Delete ${header}?`,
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

      {/* Zone 2: Title + hero score */}
      <View style={styles.heroRow}>
        <Text style={styles.title}>Paper {paper.paperNumber}</Text>
        <Text style={[styles.score, { color: scoreColor }]}>{paper.score}%</Text>
      </View>

      {/* Zone 3: Difficult chapters (if any) — tap to expand if truncated */}
      {chapters.length > 0 && (
        <TouchableOpacity
          style={styles.chaptersSection}
          activeOpacity={chaptersTruncated ? 0.6 : 1}
          onPress={chaptersTruncated ? () => setChaptersExpanded((prev) => !prev) : undefined}
          disabled={!chaptersTruncated}
        >
          <View style={styles.chaptersHeaderRow}>
            <Text style={styles.chaptersLabel}>Difficult</Text>
            {chaptersTruncated && (
              chaptersExpanded
                ? <CaretUp size={12} color={colors.gray} />
                : <CaretDown size={12} color={colors.gray} />
            )}
          </View>
          {/* Hidden full-height text for measurement */}
          <Text
            style={[styles.chaptersText, styles.hiddenMeasure]}
            onLayout={onFullLayout}
          >
            {chapters.map((ch) => ch.name).join('  ·  ')}
          </Text>
          {/* Visible clamped text */}
          <Text
            style={styles.chaptersText}
            numberOfLines={chaptersExpanded ? undefined : 2}
            ellipsizeMode="tail"
            onLayout={onClampedLayout}
          >
            {chapters.map((ch) => ch.name).join('  ·  ')}
          </Text>
        </TouchableOpacity>
      )}

      {/* Zone 4: Action footer — notes */}
      <View style={styles.actionRow}>
        {notes.length > 0 && (
          <TouchableOpacity
            onPress={() => onViewNotes?.(paper)}
            activeOpacity={0.6}
            style={styles.actionButton}
          >
            <FileText size={15} color={colors.accent} />
            <Text style={styles.actionLabel}>Notes</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => onAddNote?.(paper)}
          activeOpacity={0.6}
          style={styles.actionButton}
        >
          <PlusCircle size={15} color={colors.gray} />
          <Text style={styles.actionLabelDim}>Add Note</Text>
        </TouchableOpacity>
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
      padding: Spacing.md,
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
    score: {
      ...Typography.h2,
    },

    // Zone 3: Chapters
    chaptersSection: {
      marginBottom: Spacing.smd,
      flexShrink: 1,
    },
    chaptersHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    chaptersLabel: {
      ...Typography.overline,
      color: colors.red,
    },
    chaptersText: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(20, 0.3),
    },
    hiddenMeasure: {
      position: 'absolute',
      opacity: 0,
      left: 0,
      right: 0,
    },

    // Zone 4: Actions
    actionRow: {
      flexDirection: 'row',
      gap: Spacing.lg,
      paddingTop: Spacing.smd,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: Spacing.xs,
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
