import React, { useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { ArrowLeft, Cards } from 'phosphor-react-native';
import { FlashcardItem } from './FlashcardItem';
import { Flashcard } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface FlashcardListProps {
  flashcards: Flashcard[];
  chapterName: string;
  onBack: () => void;
  onAdd: () => void;
  onImport: () => void;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
}

function computeConfidenceSummary(flashcards: Flashcard[]): { known: number; learning: number; unseen: number } {
  let known = 0;
  let learning = 0;
  let unseen = 0;
  for (const f of flashcards) {
    if (f.confidence === 2) known++;
    else if (f.confidence === 1) learning++;
    else unseen++;
  }
  return { known, learning, unseen };
}

export function FlashcardList({ flashcards, chapterName, onBack, onAdd, onImport, onEdit, onDelete }: FlashcardListProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const renderFlashcard = useCallback(
    ({ item }: { item: Flashcard }) => (
      <FlashcardItem
        flashcard={item}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    ),
    [onEdit, onDelete]
  );

  const keyExtractor = useCallback((item: Flashcard) => item.id, []);

  const countLabel = flashcards.length === 1 ? '1 flashcard' : `${flashcards.length} flashcards`;
  const summary = useMemo(() => computeConfidenceSummary(flashcards), [flashcards]);

  if (flashcards.length === 0) {
    return (
      <View style={styles.wrapper}>
        {/* Header */}
        <View style={styles.headerSection}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <ArrowLeft size={22} color={colors.primaryText} />
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>{chapterName}</Text>
          </View>
        </View>

        {/* Empty state */}
        <View style={styles.emptyContainer}>
          <Cards size={48} color={colors.secondaryText} />
          <Text style={styles.emptyTitle}>No flashcards yet</Text>
          <Text style={styles.emptySubtitle}>Create flashcards to study this chapter</Text>
          <View style={[styles.buttonRow, { marginTop: Spacing.lg }]}>
            <TouchableOpacity style={styles.addButton} onPress={onAdd} activeOpacity={0.8}>
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.importButton} onPress={onImport} activeOpacity={0.8}>
              <Text style={styles.importButtonText}>Import CSV</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  const summaryParts = [
    summary.known > 0 ? `${summary.known} known` : null,
    summary.learning > 0 ? `${summary.learning} learning` : null,
    summary.unseen > 0 ? `${summary.unseen} unseen` : null,
  ].filter(Boolean).join(' \u00B7 ');

  return (
    <View style={styles.wrapper}>
      <FlatList
        data={flashcards}
        keyExtractor={keyExtractor}
        renderItem={renderFlashcard}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        bounces={false}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {/* Back arrow + chapter name */}
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <ArrowLeft size={22} color={colors.primaryText} />
              </TouchableOpacity>
              <Text style={styles.headerTitle} numberOfLines={1}>{chapterName}</Text>
            </View>

            {/* Card count + confidence summary */}
            <Text style={styles.countText}>{countLabel}</Text>
            {summaryParts.length > 0 && (
              <Text style={styles.summaryText}>{summaryParts}</Text>
            )}

            {/* Add + Import buttons */}
            <View style={styles.buttonRow}>
              <TouchableOpacity style={styles.addButton} onPress={onAdd} activeOpacity={0.8}>
                <Text style={styles.addButtonText}>Add</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.importButton} onPress={onImport} activeOpacity={0.8}>
                <Text style={styles.importButtonText}>Import CSV</Text>
              </TouchableOpacity>
            </View>
          </View>
        }
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      flex: 1,
    },
    list: {
      paddingHorizontal: Spacing.md,
      paddingBottom: sh(140),
    },
    headerSection: {
      paddingTop: Spacing.md,
      paddingBottom: Spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
    },
    countText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
      marginBottom: 2,
    },
    summaryText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    buttonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: Spacing.xs,
    },
    addButton: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accent,
    },
    addButtonText: {
      ...Typography.overline,
      color: colors.accentText,
    },
    importButton: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
    },
    importButtonText: {
      ...Typography.overline,
      color: colors.primaryText,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(100),
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.secondaryText,
      marginTop: Spacing.md,
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
  });
