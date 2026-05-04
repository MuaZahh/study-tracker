import React, { useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { Cards, Plus, Upload, Sparkle } from 'phosphor-react-native';
import { FlashcardItem } from './FlashcardItem';
import { Flashcard } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sw, sh, ms, SCREEN_HEIGHT } from '@/src/constants/responsive';

interface FlashcardListProps {
  flashcards: Flashcard[];
  chapterName: string;
  onAdd: () => void;
  onImport: () => void;
  onGenerate?: () => void;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}


export function FlashcardList({ flashcards, chapterName, onAdd, onImport, onGenerate, onEdit, onDelete, onScroll }: FlashcardListProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const bottomInset = useBottomObstructionInset();
  const styles = useMemo(() => createStyles(colors, bottomInset), [colors, bottomInset]);

  const showAddOptions = useCallback(() => {
    const buttons: Parameters<typeof alert>[2] = [
      { text: 'Add Flashcard', icon: Plus, onPress: onAdd },
      { text: 'Import CSV', icon: Upload, onPress: onImport },
      ...(onGenerate ? [{ text: 'Generate with AI', icon: Sparkle, onPress: onGenerate, color: colors.purple }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ];
    alert('Add Flashcards', undefined, buttons);
  }, [alert, onAdd, onImport, onGenerate, colors.purple]);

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

  const countLabel = useMemo(
    () => (flashcards.length === 1 ? '1 flashcard' : `${flashcards.length} flashcards`),
    [flashcards.length],
  );

  if (flashcards.length === 0) {
    return (
      <View style={styles.wrapper}>
        {/* Header — outside emptyContainer so it doesn't affect centering */}
        <View style={styles.headerSectionEmpty}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>{chapterName}</Text>
            </View>
            <TouchableOpacity onPress={showAddOptions} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.plusButton}>
              <Plus size={20} color={colors.primaryText} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Empty state — matches ChapterList/PastPapersTab vertical alignment */}
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Cards size={ms(32)} color={colors.accent} weight="duotone" />
          </View>
          <Text style={styles.emptyTitle}>No flashcards yet</Text>
          <Text style={styles.emptySubtitle} numberOfLines={2}>Tap + to add a flashcard, import from CSV, or generate with AI</Text>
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
            {/* Chapter name (centered) + plus button (absolute right) */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleWrap}>
                <Text style={styles.headerTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>{chapterName}</Text>
              </View>
              <TouchableOpacity onPress={showAddOptions} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.plusButton}>
                <Plus size={20} color={colors.primaryText} />
              </TouchableOpacity>
            </View>

            {/* Card count */}
            <Text style={styles.countText}>{countLabel}</Text>
          </View>
        }
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors, insetsBottom: number) =>
  StyleSheet.create({
    wrapper: {
      flex: 1,
    },
    list: {
      paddingHorizontal: Spacing.md,
      paddingBottom: Math.max(sh(140), insetsBottom + sh(80)),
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
      justifyContent: 'center',
      marginBottom: Spacing.sm,
      minHeight: sw(32),
      paddingHorizontal: Spacing.md,
    },
    headerTitleWrap: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: sw(32) + Spacing.sm,
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
    },
    plusButton: {
      position: 'absolute',
      right: 0,
      width: sw(32),
      height: sw(32),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    countText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
      marginBottom: sh(2),
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: Math.max(sh(100), SCREEN_HEIGHT * 0.15),
    },
    emptyIconCircle: {
      width: ms(64),
      height: ms(64),
      borderRadius: 9999,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginTop: 0,
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      textAlign: 'center',
      paddingHorizontal: Spacing.md,
    },
  });
