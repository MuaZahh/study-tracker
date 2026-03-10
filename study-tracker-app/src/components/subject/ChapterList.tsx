import React, { useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import {BookOpen} from 'phosphor-react-native';
import { ChapterItem } from './ChapterItem';
import { Chapter, StudySession } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface ChapterListProps {
  chapters: Chapter[];
  studySessions: StudySession[];
  flashcardCountMap: Map<string, number>;
  onToggle: (id: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

export function ChapterList({ chapters, studySessions, flashcardCountMap, onToggle, onLog, onFlashcards, onEdit, onDelete }: ChapterListProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const loggedChapterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const session of studySessions) {
      ids.add(session.chapter_id);
    }
    return ids;
  }, [studySessions]);

  const renderChapter = useCallback(
    ({ item }: { item: Chapter }) => (
      <ChapterItem
        chapter={item}
        isLogged={loggedChapterIds.has(item.id)}
        flashcardCount={flashcardCountMap.get(item.id) ?? 0}
        onToggle={onToggle}
        onLog={onLog}
        onFlashcards={onFlashcards}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    ),
    [loggedChapterIds, flashcardCountMap, onToggle, onLog, onFlashcards, onEdit, onDelete]
  );

  const keyExtractor = useCallback((item: Chapter) => item.id, []);

  if (chapters.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <BookOpen size={48} color={colors.secondaryText} />
        <Text style={styles.emptyTitle}>No Chapters</Text>
        <Text style={styles.emptySubtitle}>Tap + to add your first chapter</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={chapters}
      keyExtractor={keyExtractor}
      renderItem={renderChapter}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      bounces={false}
      removeClippedSubviews={true}
      maxToRenderPerBatch={10}
      windowSize={5}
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
