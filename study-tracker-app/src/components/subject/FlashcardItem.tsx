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

function getConfidenceLabel(confidence: 0 | 1 | 2): string {
  if (confidence === 2) return 'Known';
  if (confidence === 1) return 'Learning';
  return 'New';
}

function getConfidenceColor(confidence: 0 | 1 | 2, colors: { green: string; red: string; secondaryText: string }): string {
  if (confidence === 2) return colors.green;
  if (confidence === 1) return colors.red;
  return colors.secondaryText;
}

export const FlashcardItem = React.memo(function FlashcardItem({
  flashcard, onEdit, onDelete,
}: FlashcardItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const confidenceColor = getConfidenceColor(flashcard.confidence, colors);
  const confidenceLabel = getConfidenceLabel(flashcard.confidence);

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
      onPress={() => onEdit(flashcard)}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Front text */}
      <Text style={styles.frontText} numberOfLines={2}>{flashcard.front}</Text>

      {/* Divider */}
      <View style={styles.divider} />

      {/* Back text */}
      <Text style={styles.backText} numberOfLines={2}>{flashcard.back}</Text>

      {/* Bottom row: confidence badge + studied count */}
      <View style={styles.bottomRow}>
        <View style={[styles.confidenceBadge, { backgroundColor: confidenceColor + '20' }]}>
          <Text style={[styles.confidenceBadgeText, { color: confidenceColor }]}>
            {confidenceLabel}
          </Text>
        </View>
        <Text style={styles.studiedText}>
          Studied {flashcard.times_studied} time{flashcard.times_studied !== 1 ? 's' : ''}
        </Text>
      </View>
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
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginBottom: 10,
    },
    frontText: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: Spacing.sm,
    },
    backText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: Spacing.sm,
    },
    confidenceBadge: {
      paddingHorizontal: Spacing.sm,
      paddingVertical: 3,
      borderRadius: BorderRadius.full,
    },
    confidenceBadgeText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
    },
    studiedText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
  });
