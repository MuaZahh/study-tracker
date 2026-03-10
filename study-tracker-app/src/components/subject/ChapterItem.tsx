import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Cards } from 'phosphor-react-native';
import { Typography, BorderRadius, Shadows, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { Chapter } from '@/src/types/database';

interface ChapterItemProps {
  chapter: Chapter;
  isLogged: boolean;
  onToggle: (id: string) => void;
  onPress: (chapter: Chapter) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

export const ChapterItem = React.memo(function ChapterItem({
  chapter, isLogged, onToggle, onPress, onLog, onFlashcards, onEdit, onDelete,
}: ChapterItemProps) {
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

  const handlePress = () => {
    if (isLogged) {
      onPress(chapter);
    }
  };

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onPress={isLogged ? handlePress : undefined}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      <TouchableOpacity
        style={styles.checkboxContainer}
        onPress={() => onToggle(chapter.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <View style={[styles.checkbox, chapter.topicals_completed && styles.checkboxChecked]}>
          {chapter.topicals_completed && (
            <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
              <Path d="M2 6L5 9L10 3" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          )}
        </View>
      </TouchableOpacity>
      <View style={styles.textContainer}>
        <Text style={styles.name} numberOfLines={1}>{chapter.name}</Text>
      </View>
      <View style={styles.rightSection}>
        <TouchableOpacity
          style={styles.flashcardsBtn}
          onPress={() => onFlashcards(chapter)}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Cards size={18} color={colors.accent} />
        </TouchableOpacity>
        {isLogged ? (
          <View style={[styles.chip, styles.loggedChip]}>
            <Text style={[styles.chipText, styles.loggedChipText]}>Logged</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.logBtn} onPress={() => onLog(chapter)}>
            <Text style={styles.logBtnText}>Log</Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
}, (prev, next) =>
  prev.chapter.id === next.chapter.id &&
  prev.chapter.name === next.chapter.name &&
  prev.chapter.topicals_completed === next.chapter.topicals_completed &&
  prev.isLogged === next.isLogged
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 18,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
      ...Shadows.card,
    },
    checkboxContainer: {
      marginRight: Spacing.smd,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: colors.track,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },
    textContainer: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    rightSection: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
    },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: BorderRadius.full,
    },
    chipText: {
      ...Typography.overline,
    },
    loggedChip: {
      backgroundColor: colors.accentDim,
    },
    loggedChipText: {
      color: colors.accent,
    },
    flashcardsBtn: {
      padding: 8,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accent + '1A',
    },
    logBtn: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.accent,
    },
    logBtnText: {
      ...Typography.overline,
      color: colors.accentText,
    },
  });
