import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { Flashcard } from '@/src/types/database';

interface FlashcardItemProps {
  flashcard: Flashcard;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
}

export const FlashcardItem = React.memo(function FlashcardItem({
  flashcard, onEdit, onDelete,
}: FlashcardItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const confidenceDotColor = flashcard.confidence === 0
    ? colors.gray
    : flashcard.confidence === 1
      ? colors.orange
      : colors.green;

  const showManageSheet = () => {
    alert('Manage Flashcard', undefined, [
      { text: 'Edit Flashcard', onPress: () => onEdit(flashcard) },
      { text: 'Delete Flashcard', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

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

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      <View style={[styles.confidenceDot, { backgroundColor: confidenceDotColor }]} />
      <View style={styles.textContainer}>
        <Text style={styles.frontText} numberOfLines={2}>{flashcard.front}</Text>
        <Text style={styles.backPreview} numberOfLines={1}>{flashcard.back}</Text>
      </View>
    </TouchableOpacity>
  );
}, (prev, next) =>
  prev.flashcard.id === next.flashcard.id &&
  prev.flashcard.front === next.flashcard.front &&
  prev.flashcard.back === next.flashcard.back &&
  prev.flashcard.confidence === next.flashcard.confidence
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 14,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
    },
    confidenceDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      marginRight: Spacing.smd,
    },
    textContainer: {
      flex: 1,
      minWidth: 0,
    },
    frontText: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    backPreview: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
  });
