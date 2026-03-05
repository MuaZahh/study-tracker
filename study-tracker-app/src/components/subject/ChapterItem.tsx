import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CheckCircle, Circle } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Shadows, Spacing, ThemeColors } from '@/src/constants/theme';
import { Chapter } from '@/src/types/database';

interface ChapterItemProps {
  chapter: Chapter;
  onToggle: (id: string) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

export const ChapterItem = React.memo(function ChapterItem({ chapter, onToggle, onEdit, onDelete }: ChapterItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const showManageSheet = () => {
    alert('Manage Chapter', undefined, [
      { text: 'Edit Chapter', onPress: () => onEdit(chapter) },
      { text: 'Delete Chapter', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    alert(
      'Delete Chapter',
      `Are you sure you want to delete "${chapter.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(chapter.id) },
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
      <TouchableOpacity
        style={styles.checkboxContainer}
        onPress={() => onToggle(chapter.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        {chapter.topicals_completed ? (
          <CheckCircle size={28} color={colors.successGreen} strokeWidth={2.5} />
        ) : (
          <Circle size={28} color={colors.secondaryText} />
        )}
      </TouchableOpacity>
      <View style={styles.textContainer}>
        <Text style={styles.name}>{chapter.name}</Text>
        <Text
          style={[
            styles.status,
            chapter.topicals_completed && styles.statusCompleted,
          ]}
        >
          {chapter.topicals_completed ? 'Completed' : 'Not Started'}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.sm,
      ...Shadows.card,
    },
    checkboxContainer: {
      marginRight: Spacing.md,
    },
    textContainer: {
      flex: 1,
    },
    name: {
      ...Typography.bodyBold,
      color: colors.primaryText,
    },
    status: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
    statusCompleted: {
      color: colors.successGreen,
    },
  });
