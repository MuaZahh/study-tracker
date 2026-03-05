import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { X, ChevronDown } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { Chapter } from '@/src/types/database';

interface AddStudySessionModalProps {
  visible: boolean;
  chapters: Chapter[];
  onSubmit: (chapterId: string, chapterName: string, studyDate: string) => void;
  onClose: () => void;
}

function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(date: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

export function AddStudySessionModal({
  visible,
  chapters,
  onSubmit,
  onClose,
}: AddStudySessionModalProps) {
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [studyDate, setStudyDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showChapterPicker, setShowChapterPicker] = useState(false);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const selectedChapter = chapters.find((ch) => ch.id === selectedChapterId);

  useEffect(() => {
    if (visible) {
      setSelectedChapterId(null);
      setStudyDate(new Date());
      setShowDatePicker(false);
      setShowChapterPicker(false);
    }
  }, [visible]);

  const canSubmit = selectedChapterId !== null;

  const handleSubmit = () => {
    if (!canSubmit || !selectedChapter) return;
    onSubmit(selectedChapter.id, selectedChapter.name, toDateString(studyDate));
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.primaryText} />
            </TouchableOpacity>
            <Text style={styles.title}>Add Study Session</Text>
            <View style={{ width: 22 }} />
          </View>

          {/* Chapter picker */}
          <Text style={styles.label}>Chapter</Text>
          <TouchableOpacity
            style={styles.pickerButton}
            onPress={() => setShowChapterPicker(!showChapterPicker)}
          >
            <Text style={[styles.pickerText, !selectedChapter && styles.pickerPlaceholder]}>
              {selectedChapter ? selectedChapter.name : 'Select a chapter'}
            </Text>
            <ChevronDown size={18} color={colors.secondaryText} />
          </TouchableOpacity>

          {showChapterPicker && (
            <ScrollView style={styles.chapterListScroll} keyboardShouldPersistTaps="handled">
              {chapters.map((ch) => (
                <TouchableOpacity
                  key={ch.id}
                  style={[
                    styles.chapterOption,
                    selectedChapterId === ch.id && styles.chapterOptionSelected,
                  ]}
                  onPress={() => {
                    setSelectedChapterId(ch.id);
                    setShowChapterPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.chapterOptionText,
                      selectedChapterId === ch.id && styles.chapterOptionTextSelected,
                    ]}
                  >
                    {ch.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Date picker */}
          <Text style={styles.label}>Date</Text>
          <TouchableOpacity
            style={styles.pickerButton}
            onPress={() => setShowDatePicker(!showDatePicker)}
          >
            <Text style={styles.pickerText}>{formatDisplayDate(studyDate)}</Text>
            <View style={styles.dateIcon}>
              <Text style={{ color: colors.focusBlue, fontSize: 14 }}>📅</Text>
            </View>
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

          {/* Submit — always visible */}
          <TouchableOpacity
            style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!canSubmit}
          >
            <Text style={styles.submitButtonText}>Schedule Session</Text>
          </TouchableOpacity>

        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.white,
      borderTopLeftRadius: BorderRadius.lg,
      borderTopRightRadius: BorderRadius.lg,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
      maxHeight: '85%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.lg,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    label: {
      ...Typography.bodyBold,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
      marginTop: Spacing.md,
    },
    pickerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
    },
    pickerText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    pickerPlaceholder: {
      color: colors.secondaryText,
    },
    dateIcon: {
      width: 24,
      height: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chapterListScroll: {
      maxHeight: sh(200),
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      marginTop: Spacing.xs,
    },
    chapterOption: {
      padding: Spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    chapterOptionSelected: {
      backgroundColor: colors.focusBlue + '15',
    },
    chapterOptionText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    chapterOptionTextSelected: {
      color: colors.focusBlue,
      fontWeight: '600',
    },
    submitButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.lg,
    },
    submitButtonDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      ...Typography.button,
    },
  });
