import React, { useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { CaretLeft, Cards, Sparkle } from 'phosphor-react-native';
import { FlashcardItem } from './FlashcardItem';
import { Flashcard } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

interface FlashcardListProps {
  flashcards: Flashcard[];
  chapterName: string;
  onBack: () => void;
  onAdd: () => void;
  onImport: () => void;
  onGenerate?: () => void;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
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

export function FlashcardList({ flashcards, chapterName, onBack, onAdd, onImport, onGenerate, onEdit, onDelete, onScroll }: FlashcardListProps) {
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
        <View style={styles.headerSectionEmpty}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <CaretLeft size={24} color={colors.primaryText} />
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
            {onGenerate && (
              <TouchableOpacity style={styles.generateButton} onPress={onGenerate} activeOpacity={0.8}>
                <Sparkle size={ms(14)} color={colors.purple} weight="fill" />
                <Text style={styles.generateButtonText}>Generate with AI</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }


  return (
    <View style={styles.wrapper}>
      <FlatList
        data={flashcards}
        keyExtractor={keyExtractor}
        renderItem={renderFlashcard}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
        onScroll={onScroll}
        scrollEventThrottle={16}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {/* Back arrow + chapter name */}
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <CaretLeft size={24} color={colors.primaryText} />
              </TouchableOpacity>
              <Text style={styles.headerTitle} numberOfLines={1}>{chapterName}</Text>
            </View>

            {/* Card count */}
            <Text style={styles.countText}>{countLabel}</Text>

            {/* Add + Import + Generate buttons */}
            <View style={styles.buttonRow}>
              <TouchableOpacity style={styles.addButton} onPress={onAdd} activeOpacity={0.8}>
                <Text style={styles.addButtonText}>Add</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.importButton} onPress={onImport} activeOpacity={0.8}>
                <Text style={styles.importButtonText}>Import CSV</Text>
              </TouchableOpacity>
              {onGenerate && (
                <TouchableOpacity style={styles.generateButton} onPress={onGenerate} activeOpacity={0.8}>
                  <Sparkle size={ms(14)} color={colors.purple} weight="fill" />
                  <Text style={styles.generateButtonText}>Generate with AI</Text>
                </TouchableOpacity>
              )}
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
    headerSectionEmpty: {
      paddingTop: Spacing.md,
      paddingBottom: Spacing.md,
      paddingHorizontal: Spacing.md,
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
      marginBottom: sh(2),
    },
    summaryText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    buttonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(8),
      marginTop: Spacing.xs,
    },
    addButton: {
      paddingHorizontal: sw(14),
      paddingVertical: sh(6),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accent,
    },
    addButtonText: {
      ...Typography.overline,
      color: colors.accentText,
    },
    importButton: {
      paddingHorizontal: sw(14),
      paddingVertical: sh(6),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
    },
    importButtonText: {
      ...Typography.overline,
      color: colors.primaryText,
    },
    generateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(4),
      paddingHorizontal: sw(14),
      paddingVertical: sh(6),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.purple + '15',
      borderWidth: 1,
      borderColor: colors.purple + '30',
    },
    generateButtonText: {
      ...Typography.overline,
      color: colors.purple,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(140),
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
