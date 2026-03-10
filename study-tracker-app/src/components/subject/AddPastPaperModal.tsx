import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { PastPaper, Chapter, SESSION_LABELS } from '@/src/types/database';
import { useThrottledPress } from '@/src/lib/useThrottledPress';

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
  const [scoreNumerator, setScoreNumerator] = useState('');
  const [scoreTotal, setScoreTotal] = useState('');
  const [selectedChapterIds, setSelectedChapterIds] = useState<Set<string>>(new Set());
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isEditing = editingPaper !== null;

  useEffect(() => {
    if (visible && editingPaper) {
      setSession(editingPaper.session);
      setYear(String(editingPaper.year));
      setPaperNumber(editingPaper.paperNumber);
      setScoreNumerator(String(editingPaper.score));
      setScoreTotal('100');
      setSelectedChapterIds(new Set(editingPaper.difficultChapters.map((ch) => ch.id)));
    } else if (visible) {
      setSession('MJ');
      setYear('');
      setPaperNumber('');
      setScoreNumerator('');
      setScoreTotal('');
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

  const canSubmit = year.trim() && paperNumber.trim() && scoreNumerator.trim() && scoreTotal.trim() && Number(scoreTotal) > 0;

  const handleSubmit = useThrottledPress(useCallback(() => {
    if (!canSubmit) return;
    const num = Number(scoreNumerator);
    const total = Number(scoreTotal);
    const scorePercent = Math.max(0, Math.min(100, Math.round((num / total) * 100)));
    onSubmit(
      {
        session,
        year: Number(year),
        paperNumber: paperNumber.trim(),
        score: scorePercent,
      },
      Array.from(selectedChapterIds)
    );
  }, [canSubmit, scoreNumerator, scoreTotal, session, year, paperNumber, selectedChapterIds, onSubmit]));

  const resetForm = () => {
    setSession('MJ');
    setYear('');
    setPaperNumber('');
    setScoreNumerator('');
    setScoreTotal('');
    setSelectedChapterIds(new Set());
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={handleClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <Text style={styles.title}>
            {isEditing ? 'Edit Past Paper' : 'Add Past Paper'}
          </Text>

          {/* Session picker */}
          <Text style={styles.label}>Session</Text>
          <View style={styles.sessionRow}>
            {SESSIONS.map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.sessionChip, session === s && styles.sessionChipSelected]}
                onPress={() => setSession(s)}
              >
                <Text style={[styles.sessionChipText, session === s && styles.sessionChipTextSelected]}>
                  {SESSION_LABELS[s]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Year */}
          <Text style={styles.label}>Year</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2024"
            placeholderTextColor={colors.grayDark}
            value={year}
            onChangeText={(t) => {
              if (!/^\d*$/.test(t)) return;
              if (t.length === 4 && Number(t) > new Date().getFullYear()) return;
              setYear(t);
            }}
            keyboardType="number-pad"
            maxLength={4}
          />

          {/* Paper Number */}
          <Text style={styles.label}>Paper</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Paper 21"
            placeholderTextColor={colors.grayDark}
            value={paperNumber}
            onChangeText={setPaperNumber}
            keyboardType="default"
          />

          {/* Score as fraction */}
          <Text style={styles.label}>Score</Text>
          <View style={styles.scoreRow}>
            <TextInput
              style={[styles.input, styles.scoreInput]}
              placeholder="87"
              placeholderTextColor={colors.grayDark}
              value={scoreNumerator}
              onChangeText={(t) => {
                if (!/^\d*$/.test(t)) return;
                setScoreNumerator(t);
              }}
              keyboardType="number-pad"
              maxLength={4}
            />
            <Text style={styles.scoreDivider}>/</Text>
            <TextInput
              style={[styles.input, styles.scoreInput]}
              placeholder="100"
              placeholderTextColor={colors.grayDark}
              value={scoreTotal}
              onChangeText={(t) => {
                if (!/^\d*$/.test(t)) return;
                setScoreTotal(t);
              }}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>

          {/* Difficult chapters as list */}
          {chapters.length > 0 && (
            <>
              <Text style={styles.label}>Difficult Chapters</Text>
              <ScrollView
                style={styles.chapterList}
                bounces={false}
                overScrollMode="never"
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
              >
                {chapters.map((ch) => {
                  const isSelected = selectedChapterIds.has(ch.id);
                  return (
                    <TouchableOpacity
                      key={ch.id}
                      style={styles.chapterRow}
                      onPress={() => toggleChapter(ch.id)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                        {isSelected && (
                          <Svg width={10} height={10} viewBox="0 0 12 12" fill="none">
                            <Path d="M2 6L5 9L10 3" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                          </Svg>
                        )}
                      </View>
                      <Text style={[styles.chapterName, isSelected && styles.chapterNameSelected]}>
                        {ch.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Submit */}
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
      backgroundColor: colors.card,
      borderTopLeftRadius: BorderRadius.xxl,
      borderTopRightRadius: BorderRadius.xxl,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
      maxHeight: '85%',
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.track,
      alignSelf: 'center',
      marginBottom: Spacing.lg,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    label: {
      ...Typography.bodySmall,
      color: colors.gray,
      marginBottom: 6,
    },
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    scoreRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    scoreInput: {
      flex: 1,
    },
    scoreDivider: {
      ...Typography.h3,
      color: colors.gray,
      marginBottom: Spacing.md,
    },
    sessionRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: Spacing.md,
    },
    sessionChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.card2,
    },
    sessionChipSelected: {
      backgroundColor: colors.accent + '18',
    },
    sessionChipText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    sessionChipTextSelected: {
      ...Typography.bodySmallBold,
      color: colors.accent,
    },
    chapterList: {
      maxHeight: sh(180),
      marginBottom: Spacing.md,
    },
    chapterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.track,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    chapterName: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      flex: 1,
    },
    chapterNameSelected: {
      ...Typography.bodySmallBold,
      color: colors.accent,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.3,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
