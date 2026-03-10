import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, LayoutAnimation } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { CaretRight, CaretDown, Cards } from 'phosphor-react-native';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { Chapter } from '@/src/types/database';

interface ChapterItemProps {
  chapter: Chapter;
  isLogged: boolean;
  flashcardCount: number;
  onToggle: (id: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const ChapterItem = React.memo(function ChapterItem({
  chapter, isLogged, flashcardCount, onToggle, onLog, onFlashcards, onEdit, onDelete,
}: ChapterItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [expanded, setExpanded] = useState(false);

  const toggleExpanded = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => !prev);
  }, []);

  const showManageSheet = () => {
    alert('Manage Chapter', undefined, [
      { text: 'Edit Chapter', onPress: () => onEdit(chapter) },
      { text: 'Delete Chapter', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    alert(
      'Delete Chapter',
      `Are you sure you want to delete "${chapter.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(chapter.id) },
      ]
    );
  };

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onPress={toggleExpanded}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Collapsed header row */}
      <View style={styles.headerRow}>
        <Text style={styles.name} numberOfLines={1}>{chapter.name}</Text>
        {expanded ? (
          <CaretDown size={18} color={colors.secondaryText} />
        ) : (
          <CaretRight size={18} color={colors.secondaryText} />
        )}
      </View>

      {/* Expanded content */}
      {expanded && (
        <View style={styles.expandedContent}>
          {/* Status row */}
          <View style={styles.statusRow}>
            <TouchableOpacity
              style={styles.checkboxContainer}
              onPress={() => onToggle(chapter.id)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <View style={[styles.checkbox, chapter.topicals_completed && styles.checkboxChecked]}>
                {chapter.topicals_completed && (
                  <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                    <Path d="M2 6L5 9L10 3" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                )}
              </View>
            </TouchableOpacity>
            <Text style={styles.statusText}>
              {chapter.topicals_completed ? 'Topicals complete' : 'Topicals incomplete'}
            </Text>
          </View>

          {/* Metadata row */}
          <Text style={styles.metadataText}>
            Added {formatDate(chapter.created_at)}
            {isLogged && (
              <Text style={styles.loggedLabel}> · Logged</Text>
            )}
          </Text>

          {/* Flashcard count */}
          <Text style={styles.metadataText}>
            {flashcardCount} flashcard{flashcardCount !== 1 ? 's' : ''}
          </Text>

          {/* Action buttons row */}
          <View style={styles.actionRow}>
            {isLogged ? (
              <View style={styles.loggedChip}>
                <Text style={styles.loggedChipText}>Logged ✓</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.logBtn} onPress={() => onLog(chapter)}>
                <Text style={styles.logBtnText}>Log</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.flashcardsBtn} onPress={() => onFlashcards(chapter)}>
              <Cards size={16} color={colors.primaryText} />
              <Text style={styles.flashcardsBtnText}>Flashcards</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}, (prev, next) =>
  prev.chapter.id === next.chapter.id &&
  prev.chapter.name === next.chapter.name &&
  prev.chapter.topicals_completed === next.chapter.topicals_completed &&
  prev.chapter.created_at === next.chapter.created_at &&
  prev.isLogged === next.isLogged &&
  prev.flashcardCount === next.flashcardCount
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 16,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    name: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.sm,
    },
    expandedContent: {
      marginTop: Spacing.md,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    checkboxContainer: {
      marginRight: Spacing.sm,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.track,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },
    statusText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    metadataText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 4,
    },
    loggedLabel: {
      color: colors.accent,
    },
    actionRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: Spacing.sm,
    },
    logBtn: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accent,
    },
    logBtnText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
    loggedChip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accentDim,
    },
    loggedChipText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accent,
    },
    flashcardsBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
    },
    flashcardsBtnText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
