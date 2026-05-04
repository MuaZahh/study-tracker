import React, { useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import {ListChecks} from 'phosphor-react-native';
import { ChapterItem } from './ChapterItem';
import { Chapter, StudySession } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';

interface ChapterListProps {
  chapters: Chapter[];
  studySessions: StudySession[];
  todayLoggedChapterIds: Set<string>;
  flashcardCountMap: Map<string, number>;
  flashcardMasteryMap?: Map<string, number>;
  confidenceMap?: Map<string, number>;
  subjectAccentColor?: string;
  onToggle: (id: string) => void;
  onQuickLog: (chapterId: string, chapterName: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  headerComponent?: React.ReactElement | null;
}

export function ChapterList({ chapters, studySessions, todayLoggedChapterIds, flashcardCountMap, flashcardMasteryMap, confidenceMap, subjectAccentColor, onToggle, onQuickLog, onLog, onFlashcards, onEdit, onDelete, onScroll, headerComponent }: ChapterListProps) {
  const { colors } = useTheme();
  const bottomInset = useBottomObstructionInset();
  const styles = useMemo(() => createStyles(colors, bottomInset), [colors, bottomInset]);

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
        subjectAccentColor={subjectAccentColor}
        isLogged={loggedChapterIds.has(item.id)}
        isLoggedToday={todayLoggedChapterIds.has(item.id)}
        lastLoggedDate={lastLoggedDateMap.get(item.id) ?? null}
        flashcardCount={flashcardCountMap.get(item.id) ?? 0}
        flashcardMastered={flashcardMasteryMap?.get(item.id) ?? 0}
        confidence={confidenceMap?.get(item.id) ?? null}
        onToggle={onToggle}
        onQuickLog={onQuickLog}
        onLog={onLog}
        onFlashcards={onFlashcards}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    ),
    [loggedChapterIds, todayLoggedChapterIds, lastLoggedDateMap, flashcardCountMap, flashcardMasteryMap, subjectAccentColor, onToggle, onQuickLog, onLog, onFlashcards, onEdit, onDelete]
  );

  const keyExtractor = useCallback((item: Chapter) => item.id, []);

  if (chapters.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <ListChecks size={ms(32)} color={colors.accent} weight="duotone" />
        </View>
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

const createStyles = (colors: ThemeColors, insetsBottom: number) =>
  StyleSheet.create({
    list: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Math.max(sh(140), insetsBottom + sh(80)),
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(100),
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
    },
  });
