import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Platform,
  StyleSheet,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Calendar } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { Chapter } from '@/src/types/database';

interface AddStudySessionModalProps {
  visible: boolean;
  chapter: Chapter | null;
  onSubmit: (chapterId: string, chapterName: string, studyDate: string) => void;
  onClose: () => void;
}

function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateLarge(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function isToday(date: Date): boolean {
  const now = new Date();
  return date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
}

export function AddStudySessionModal({
  visible,
  chapter,
  onSubmit,
  onClose,
}: AddStudySessionModalProps) {
  const [studyDate, setStudyDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (visible) {
      setStudyDate(new Date());
      setShowDatePicker(false);
    }
  }, [visible]);

  const handleSubmit = useDebouncePress(useCallback(() => {
    if (!chapter) return;
    onSubmit(chapter.id, chapter.name, toDateString(studyDate));
  }, [chapter, onSubmit, studyDate]));

  const footerNode = (
    <TouchableOpacity
      style={[styles.submitButton, !chapter && styles.submitButtonDisabled]}
      onPress={handleSubmit}
      activeOpacity={0.8}
      disabled={!chapter}
    >
      <Text style={styles.submitButtonText}>Log Session</Text>
    </TouchableOpacity>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} footer={footerNode}>
      <Text style={styles.title}>Log Study Session</Text>

      <Text style={styles.label}>WHEN DID YOU STUDY THIS CHAPTER?</Text>

      <TouchableOpacity
        style={styles.dateCard}
        onPress={() => setShowDatePicker(!showDatePicker)}
        activeOpacity={0.7}
      >
        <Calendar size={20} color={colors.focusBlue} />
        <Text style={styles.dateLarge}>{formatDateLarge(studyDate)}</Text>
        {isToday(studyDate) && <Text style={styles.dateHint}>Today</Text>}
      </TouchableOpacity>

      {showDatePicker && (
        <DateTimePicker
          value={studyDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_event, date) => {
            if (Platform.OS === 'android') {
              setShowDatePicker(false);
            }
            if (date) setStudyDate(date);
          }}
          themeVariant={isDark ? 'dark' : 'light'}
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
    label: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
    },
    dateCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
      alignItems: 'center',
      gap: 4,
      marginBottom: Spacing.lg,
    },
    dateLarge: {
      ...Typography.h2,
      color: colors.primaryText,
      marginTop: 4,
    },
    dateHint: {
      ...Typography.caption,
      color: colors.gray,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginBottom: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.4,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
