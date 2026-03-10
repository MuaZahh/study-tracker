import React, { useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Cards } from 'phosphor-react-native';
import { FlashcardItem } from './FlashcardItem';
import { Flashcard } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface FlashcardListProps {
  flashcards: Flashcard[];
  onAdd: () => void;
  onImport: () => void;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
}

export function FlashcardList({ flashcards, onAdd, onImport, onEdit, onDelete }: FlashcardListProps) {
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

  if (flashcards.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Cards size={48} color={colors.secondaryText} />
        <Text style={styles.emptyTitle}>No flashcards yet</Text>
        <Text style={styles.emptySubtitle}>Add your own or import from CSV</Text>
        <View style={[styles.headerButtons, { marginTop: Spacing.lg }]}>
          <TouchableOpacity style={styles.addButton} onPress={onAdd} activeOpacity={0.8}>
            <Text style={styles.addButtonText}>Add</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.importButton} onPress={onImport} activeOpacity={0.8}>
            <Text style={styles.importButtonText}>Import CSV</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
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
        <View style={styles.header}>
          <Text style={styles.countText}>{countLabel}</Text>
          <View style={styles.headerButtons}>
            <TouchableOpacity style={styles.addButton} onPress={onAdd} activeOpacity={0.8}>
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.importButton} onPress={onImport} activeOpacity={0.8}>
              <Text style={styles.importButtonText}>Import</Text>
            </TouchableOpacity>
          </View>
        </View>
      }
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    list: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: sh(140),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.md,
    },
    countText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
    headerButtons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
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
