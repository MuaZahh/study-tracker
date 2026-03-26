import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Svg, { Path } from 'react-native-svg';
import { Camera } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { usePaperScanner } from '@/src/lib/usePaperScanner';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { PastPaper, Chapter, SESSION_LABELS } from '@/src/types/database';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

const SESSIONS: PastPaper['session'][] = ['JAN', 'FM', 'MJ', 'ON'];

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
  const { scanning, scan } = usePaperScanner();

  const isEditing = editingPaper !== null;

  const handleScan = useCallback(async () => {
    const result = await scan();
    if (result) {
      if (result.session) setSession(result.session);
      if (result.year) setYear(String(result.year));
      if (result.paperNumber) setPaperNumber(result.paperNumber);
    }
  }, [scan]);

  useEffect(() => {
    if (visible && editingPaper) {
      setSession(editingPaper.session);
      setYear(String(editingPaper.year));
      setPaperNumber(editingPaper.paperNumber);
      setScoreNumerator(String(editingPaper.score));
      setScoreTotal('100');
      setSelectedChapterIds(new Set(editingPaper.difficultChapters.map((ch) => ch.id)));
    } else if (visible) {
      setSession('JAN');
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

  const handleSubmit = useDebouncePress(useCallback(() => {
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
    setSession('JAN');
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
    <BottomSheet visible={visible} onClose={handleClose}>
      <KeyboardAwareScrollView
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bottomOffset={20}
        >
          <View style={styles.titleRow}>
            <Text style={styles.title}>
              {isEditing ? 'Edit Past Paper' : 'Add Past Paper'}
            </Text>
            {!isEditing && (
              <TouchableOpacity
                onPress={handleScan}
                disabled={scanning}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.scanButton}
                accessibilityRole="button"
                accessibilityLabel="Scan paper code with camera"
                testID="add-paper.button.scan"
              >
                {scanning ? (
                  <ActivityIndicator size="small" color={colors.secondaryText} />
                ) : (
                  <Camera size={ms(22)} color={colors.secondaryText} />
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Session picker */}
          <Text style={styles.label}>SESSION</Text>
          <View style={styles.sessionRow}>
            {SESSIONS.map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.sessionChip, session === s && styles.sessionChipSelected]}
                onPress={() => setSession(s)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`${SESSION_LABELS[s]}${session === s ? ', selected' : ''}`}
                testID={`add-paper.chip.session.${s}`}
              >
                <Text style={[styles.sessionChipText, session === s && styles.sessionChipTextSelected]}>
                  {SESSION_LABELS[s]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Year */}
          <Text style={styles.label}>YEAR</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2024"
            placeholderTextColor={colors.secondaryText}
            value={year}
            onChangeText={(t) => {
              if (!/^\d*$/.test(t)) return;
              if (t.length === 4 && Number(t) > new Date().getFullYear()) return;
              setYear(t);
            }}
            keyboardType="number-pad"
            maxLength={4}
            accessibilityLabel="Year"
            testID="add-paper.input.year"
          />

          {/* Paper Number */}
          <Text style={styles.label}>PAPER</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Paper 21"
            placeholderTextColor={colors.secondaryText}
            value={paperNumber}
            onChangeText={setPaperNumber}
            keyboardType="default"
            maxLength={50}
            accessibilityLabel="Paper number"
            testID="add-paper.input.paperNumber"
          />

          {/* Score as fraction */}
          <Text style={styles.label}>SCORE</Text>
          <View style={styles.scoreRow}>
            <TextInput
              style={[styles.input, styles.scoreInput]}
              placeholder="87"
              placeholderTextColor={colors.secondaryText}
              value={scoreNumerator}
              onChangeText={(t) => {
                if (!/^\d*$/.test(t)) return;
                setScoreNumerator(t);
              }}
              keyboardType="number-pad"
              maxLength={4}
              accessibilityLabel="Score numerator"
              testID="add-paper.input.scoreNumerator"
            />
            <Text style={styles.scoreDivider}>/</Text>
            <TextInput
              style={[styles.input, styles.scoreInput]}
              placeholder="100"
              placeholderTextColor={colors.secondaryText}
              value={scoreTotal}
              onChangeText={(t) => {
                if (!/^\d*$/.test(t)) return;
                setScoreTotal(t);
              }}
              keyboardType="number-pad"
              maxLength={4}
              accessibilityLabel="Score total"
              testID="add-paper.input.scoreTotal"
            />
          </View>

          {/* Difficult chapters as list */}
          {chapters.length > 0 && (
            <>
              <Text style={styles.label}>DIFFICULT CHAPTERS</Text>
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
                      hitSlop={{ top: 11, bottom: 11, left: 11, right: 11 }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                      accessibilityLabel={ch.name}
                      testID={`add-paper.checkbox.${ch.id}`}
                    >
                      <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                        {isSelected && (
                          <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                            <Path d="M2 6L5 9L10 3" stroke={colors.primaryText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                          </Svg>
                        )}
                      </View>
                      <Text style={[styles.chapterName, isSelected && styles.chapterNameSelected]} numberOfLines={2}>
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
            activeOpacity={0.7}
            disabled={!canSubmit}
            accessibilityRole="button"
            accessibilityLabel={isEditing ? 'Save paper' : 'Add paper'}
            testID="add-paper.button.submit"
          >
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save' : 'Add Paper'}
            </Text>
          </TouchableOpacity>
        </KeyboardAwareScrollView>
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.lg,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    scanButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.card2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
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
      gap: Spacing.sm,
      marginBottom: Spacing.md,
    },
    sessionChip: {
      flex: 1,
      paddingVertical: Spacing.sm,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sessionChipSelected: {
      backgroundColor: colors.card2,
      borderColor: colors.accent,
    },
    sessionChipText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
    sessionChipTextSelected: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    chapterList: {
      maxHeight: sh(180),
      marginBottom: Spacing.md,
    },
    chapterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    checkbox: {
      width: ms(22, 0.3),
      height: ms(22, 0.3),
      borderRadius: ms(6, 0.3),
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },
    chapterName: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
    },
    chapterNameSelected: {},
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.4,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
