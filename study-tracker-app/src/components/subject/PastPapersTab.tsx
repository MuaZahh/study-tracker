import React, { useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import {ClipboardText} from 'phosphor-react-native';
import { PastPaperItem } from './PastPaperItem';
import { PastPaper } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';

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

  const avgScore = useMemo(() => {
    if (pastPapers.length === 0) return 0;
    const total = pastPapers.reduce((sum, p) => sum + p.score, 0);
    return Math.round(total / pastPapers.length);
  }, [pastPapers]);

  const avgColor = avgScore >= 80 ? colors.green : avgScore >= 50 ? colors.orange : colors.red;

  const listHeader = useMemo(() => (
    <View style={styles.overviewHeader}>
      <View>
        <Text style={styles.overviewOverline}>PERFORMANCE OVERVIEW</Text>
        <Text style={styles.overviewTitle}>Exam History</Text>
      </View>
      <View style={styles.overviewScoreCol}>
        <Text style={styles.overviewScoreLabel}>Avg. Score</Text>
        <Text style={[styles.overviewScore, { color: avgColor }]}>{avgScore}%</Text>
      </View>
    </View>
  ), [avgScore, avgColor, styles]);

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
        <View style={styles.emptyIconCircle}>
          <ClipboardText size={ms(32)} color={colors.accent} weight="duotone" />
        </View>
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
      ListHeaderComponent={listHeader}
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
      paddingBottom: sh(90),
    },
    overviewHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      marginBottom: sh(16),
    },
    overviewOverline: {
      ...Typography.overline,
      color: colors.purple,
      marginBottom: sh(4),
    },
    overviewTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    overviewScoreCol: {
      alignItems: 'flex-end',
    },
    overviewScoreLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: sh(2),
    },
    overviewScore: {
      fontSize: ms(24, 0.3),
      fontFamily: FontFamily.bold,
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
