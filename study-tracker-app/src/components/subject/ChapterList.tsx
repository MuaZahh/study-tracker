import React, { useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import {BookOpen} from 'phosphor-react-native';
import { ChapterItem } from './ChapterItem';
import { Chapter, StudySession } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface ChapterListProps {
  chapters: Chapter[];
  studySessions: StudySession[];
  todayLoggedChapterIds: Set<string>;
  flashcardCountMap: Map<string, number>;
  confidenceMap?: Map<string, number>;
  onToggle: (id: string) => void;
  onQuickLog: (chapterId: string, chapterName: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  headerComponent?: React.ReactElement | null;
}

export function ChapterList({ chapters, studySessions, todayLoggedChapterIds, flashcardCountMap, confidenceMap, onToggle, onQuickLog, onLog, onFlashcards, onEdit, onDelete, onScroll, headerComponent }: ChapterListProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const loggedChapterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const session of studySessions) {
      ids.add(session.chapter_id);
    }
    return ids;
  }, [studySessions]);

  const lastLoggedDateMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const session of studySessions) {
      const existing = map.get(session.chapter_id);
      if (!existing || session.study_date > existing) {
        map.set(session.chapter_id, session.study_date);
      }
    }
    return map;
  }, [studySessions]);

  const renderChapter = useCallback(
    ({ item }: { item: Chapter }) => (
      <ChapterItem
        chapter={item}
        isLogged={loggedChapterIds.has(item.id)}
        isLoggedToday={todayLoggedChapterIds.has(item.id)}
        lastLoggedDate={lastLoggedDateMap.get(item.id) ?? null}
        flashcardCount={flashcardCountMap.get(item.id) ?? 0}
        confidence={confidenceMap?.get(item.id) ?? null}
        onToggle={onToggle}
        onQuickLog={onQuickLog}
        onLog={onLog}
        onFlashcards={onFlashcards}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    ),
    [loggedChapterIds, todayLoggedChapterIds, lastLoggedDateMap, flashcardCountMap, onToggle, onQuickLog, onLog, onFlashcards, onEdit, onDelete]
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
      ListHeaderComponent={headerComponent}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
      removeClippedSubviews={true}
      maxToRenderPerBatch={10}
      windowSize={5}
      onScroll={onScroll}
      scrollEventThrottle={16}
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    list: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: sh(90),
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
