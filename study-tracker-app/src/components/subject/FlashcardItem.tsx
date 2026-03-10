import React, { useMemo } from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { Flashcard } from '@/src/types/database';

interface FlashcardItemProps {
  flashcard: Flashcard;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
}

const getConfidenceStyle = (confidence: number, colors: ThemeColors) => {
  switch (confidence) {
    case 1:
      return { bg: 'rgba(239, 68, 68, 0.15)', text: '#EF4444', label: 'Review' };
    case 2:
      return { bg: 'rgba(34, 197, 94, 0.15)', text: '#22C55E', label: 'Known' };
    default:
      return { bg: 'rgba(156, 163, 175, 0.15)', text: colors.gray, label: 'New' };
  }
};

export const FlashcardItem = React.memo(function FlashcardItem({
  flashcard, onEdit, onDelete,
}: FlashcardItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const confidence = getConfidenceStyle(flashcard.confidence, colors);

  const confirmDelete = () => {
    alert(
      'Delete Flashcard',
      'Delete this flashcard?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(flashcard.id) },
      ]
    );
  };

  const showManageSheet = () => {
    alert('Manage Flashcard', undefined, [
      { text: 'Edit Flashcard', onPress: () => onEdit(flashcard) },
      { text: 'Delete Flashcard', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.6}
      onPress={() => onEdit(flashcard)}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Confidence pill */}
      <View style={[styles.confidencePill, { backgroundColor: confidence.bg }]}>
        <Text style={[styles.confidenceText, { color: confidence.text }]}>
          {confidence.label}
        </Text>
      </View>

      {/* Text area */}
      <View style={styles.textContainer}>
        <Text style={styles.frontText} numberOfLines={1}>
          {flashcard.front}
        </Text>
        <Text style={styles.backPreview} numberOfLines={1}>
          {flashcard.back}
        </Text>
      </View>

      {/* Study count */}
      {flashcard.times_studied > 0 && (
        <Text style={styles.studyCount}>
          {'\u00D7'}{flashcard.times_studied}
        </Text>
      )}
    </TouchableOpacity>
  );
}, (prev, next) =>
  prev.flashcard.id === next.flashcard.id &&
  prev.flashcard.front === next.flashcard.front &&
  prev.flashcard.back === next.flashcard.back &&
  prev.flashcard.confidence === next.flashcard.confidence &&
  prev.flashcard.times_studied === next.flashcard.times_studied
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: Spacing.md,
      backgroundColor: 'transparent',
    },
    confidencePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      marginRight: Spacing.smd,
      minWidth: 48,
      alignItems: 'center',
    },
    confidenceText: {
      fontSize: 11,
      fontFamily: FontFamily.semiBold,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    textContainer: {
      flex: 1,
      minWidth: 0,
    },
    frontText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    backPreview: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      opacity: 0.6,
      marginTop: 2,
    },
    studyCount: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginLeft: Spacing.sm,
    },
  });
