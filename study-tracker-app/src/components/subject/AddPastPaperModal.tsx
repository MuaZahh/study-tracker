import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';
import { PastPaper, Chapter, SESSION_LABELS } from '@/src/types/database';

const SESSIONS: PastPaper['session'][] = ['MJ', 'ON', 'JN'];

interface AddPastPaperModalProps {
  visible: boolean;
  chapters: Chapter[];
  editingPaper: PastPaper | null;
  onSubmit: (
    data: { session: PastPaper['session']; year: number; paperNumber: string; score: number },
    chapterIds: string[]
  ) => void;
  onClose: () => void;
}

export function AddPastPaperModal({
  visible,
  chapters,
  editingPaper,
  onSubmit,
  onClose,
}: AddPastPaperModalProps) {
  const [session, setSession] = useState<PastPaper['session']>('MJ');
  const [year, setYear] = useState('');
  const [paperNumber, setPaperNumber] = useState('');
  const [score, setScore] = useState('');
  const [selectedChapterIds, setSelectedChapterIds] = useState<Set<string>>(new Set());
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isEditing = editingPaper !== null;

  useEffect(() => {
    if (visible && editingPaper) {
      setSession(editingPaper.session);
      setYear(String(editingPaper.year));
      setPaperNumber(editingPaper.paperNumber);
      setScore(String(editingPaper.score));
      setSelectedChapterIds(new Set(editingPaper.difficultChapters.map((ch) => ch.id)));
    } else if (visible) {
      setSession('MJ');
      setYear('');
      setPaperNumber('');
      setScore('');
      setSelectedChapterIds(new Set());
    }
  }, [visible, editingPaper]);

  const toggleChapter = (chapterId: string) => {
    setSelectedChapterIds((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const canSubmit = year.trim() && paperNumber.trim() && score.trim();

  const handleSubmit = () => {
    if (!canSubmit) return;
    const scoreNum = Math.max(0, Math.min(100, Number(score)));
    onSubmit(
      {
        session,
        year: Number(year),
        paperNumber: paperNumber.trim(),
        score: scoreNum,
      },
      Array.from(selectedChapterIds)
    );
  };

  const resetForm = () => {
    setSession('MJ');
    setYear('');
    setPaperNumber('');
    setScore('');
    setSelectedChapterIds(new Set());
  };

  const handleClose = () => {
    resetForm();
    onClose();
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
            <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.primaryText} />
            </TouchableOpacity>
            <Text style={styles.title}>{isEditing ? 'Edit Past Paper' : 'Add Past Paper'}</Text>
            <View style={{ width: 22 }} />
          </View>

          {/* Session picker */}
          <Text style={styles.label}>Session</Text>
          <View style={styles.sessionRow}>
            {SESSIONS.map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.sessionButton, session === s && styles.sessionButtonActive]}
                onPress={() => setSession(s)}
              >
                <Text style={[styles.sessionText, session === s && styles.sessionTextActive]}>
                  {SESSION_LABELS[s]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Year + Paper Number row */}
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.label}>Year</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY"
                placeholderTextColor={colors.secondaryText}
                value={year}
                onChangeText={(t) => {
                  if (!/^\d*$/.test(t)) return;
                  if (t.length === 4 && Number(t) > new Date().getFullYear()) return;
                  setYear(t);
                }}
                keyboardType="number-pad"
                maxLength={4}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.label}>Paper Number</Text>
              <TextInput
                style={styles.input}
                placeholder=""
                placeholderTextColor={colors.secondaryText}
                value={paperNumber}
                onChangeText={setPaperNumber}
                keyboardType="default"
              />
            </View>
          </View>

          {/* Score */}
          <Text style={styles.label}>Score (%)</Text>
          <TextInput
            style={styles.input}
            placeholder="0 - 100"
            placeholderTextColor={colors.secondaryText}
            value={score}
            onChangeText={(t) => {
              if (!/^\d*$/.test(t)) return;
              if (t && Number(t) > 100) return;
              setScore(t);
            }}
            keyboardType="number-pad"
            maxLength={3}
          />

          {/* Difficult chapters */}
          {chapters.length > 0 && (
            <>
              <Text style={styles.label}>
                Difficult Chapters <Text style={styles.optional}>(optional)</Text>
              </Text>
              <ScrollView
                style={styles.chapterList}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
              >
                {chapters.map((ch) => (
                  <TouchableOpacity
                    key={ch.id}
                    style={styles.checkboxRow}
                    onPress={() => toggleChapter(ch.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.checkbox, selectedChapterIds.has(ch.id) && styles.checkboxChecked]}>
                      {selectedChapterIds.has(ch.id) && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>{ch.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          {/* Submit — always visible outside the scroll */}
          <TouchableOpacity
            style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!canSubmit}
          >
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save' : 'Add Paper'}
            </Text>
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
    optional: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      fontWeight: '400',
    },
    sessionRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    sessionButton: {
      flex: 1,
      paddingVertical: Spacing.sm + 2,
      borderRadius: BorderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    sessionButtonActive: {
      backgroundColor: colors.focusBlue,
      borderColor: colors.focusBlue,
    },
    sessionText: {
      ...Typography.bodySmall,
      color: colors.primaryText,
    },
    sessionTextActive: {
      color: '#FFFFFF',
      fontWeight: '600',
    },
    row: {
      flexDirection: 'row',
      gap: Spacing.md,
    },
    halfField: {
      flex: 1,
    },
    input: {
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    chapterList: {
      maxHeight: sh(180),
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.sm,
      paddingHorizontal: Spacing.sm,
    },
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.sm,
    },
    checkbox: {
      width: ms(22),
      height: ms(22),
      borderRadius: ms(4),
      borderWidth: 1.5,
      borderColor: colors.secondaryText,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: Spacing.sm + 4,
    },
    checkboxChecked: {
      backgroundColor: colors.focusBlue,
      borderColor: colors.focusBlue,
    },
    checkmark: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
      marginTop: -1,
    },
    checkboxLabel: {
      ...Typography.body,
      color: colors.primaryText,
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
