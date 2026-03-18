import React, { useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import {FileText} from 'phosphor-react-native';
import { PastPaperItem } from './PastPaperItem';
import { PastPaper } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';

interface PastPapersTabProps {
  pastPapers: PastPaper[];
  onEdit: (paper: PastPaper) => void;
  onDelete: (id: string) => void;
  onAddNote?: (paper: PastPaper) => void;
  onViewNotes?: (paper: PastPaper) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

export function PastPapersTab({ pastPapers, onEdit, onDelete, onAddNote, onViewNotes, onScroll }: PastPapersTabProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const renderPaper = useCallback(
    ({ item }: { item: PastPaper }) => (
      <PastPaperItem paper={item} onEdit={onEdit} onDelete={onDelete} onAddNote={onAddNote} onViewNotes={onViewNotes} />
    ),
    [onEdit, onDelete, onAddNote, onViewNotes]
  );

  const keyExtractor = useCallback((item: PastPaper) => item.id, []);

  if (pastPapers.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <FileText size={48} color={colors.secondaryText} />
        <Text style={styles.emptyTitle}>No Past Papers</Text>
        <Text style={styles.emptySubtitle}>Tap + to add your first paper</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={pastPapers}
      keyExtractor={keyExtractor}
      renderItem={renderPaper}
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
      padding: Spacing.md,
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
