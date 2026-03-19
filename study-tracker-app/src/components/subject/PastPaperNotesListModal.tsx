import React, { useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { PastPaper, PastPaperNote } from '@/src/types/database';

interface PastPaperNotesListModalProps {
  visible: boolean;
  paper: PastPaper | null;
  onSelectNote: (note: PastPaperNote) => void;
  onClose: () => void;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function PastPaperNotesListModal({
  visible,
  paper,
  onSelectNote,
  onClose,
}: PastPaperNotesListModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const notes = paper?.notes ?? [];

  useEffect(() => {
    if (visible && notes.length === 0) {
      onClose();
    }
  }, [visible, notes.length, onClose]);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Notes</Text>

      {notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No notes yet</Text>
        </View>
      ) : (
        <FlatList
          data={notes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.noteRow}
              onPress={() => onSelectNote(item)}
              activeOpacity={0.7}
            >
              <Text style={styles.noteTitle} numberOfLines={1}>
                {item.title || 'Untitled Note'}
              </Text>
              <Text style={styles.notePreview} numberOfLines={1}>
                {item.body}
              </Text>
              <Text style={styles.noteDate}>{formatDate(item.updated_at)}</Text>
            </TouchableOpacity>
          )}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
        />
      )}
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    noteRow: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.sm,
    },
    noteTitle: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    notePreview: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
    noteDate: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 4,
    },
    emptyContainer: {
      paddingVertical: Spacing.xxl,
      alignItems: 'center',
    },
    emptyText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
  });
