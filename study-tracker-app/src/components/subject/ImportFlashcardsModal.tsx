import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { UploadSimple } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, FontFamily, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh, sw, ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { parseFlashcardCsv, ParseResult } from '@/src/lib/flashcardCsvImport';
import { createFlashcardsBulk } from '@/src/services/supabaseService';

interface ImportFlashcardsModalProps {
  visible: boolean;
  chapterId: string;
  subjectId: string;
  onImportComplete: () => void;
  onClose: () => void;
}

type ModalState =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'preview'; result: ParseResult }
  | { kind: 'importing' }
  | { kind: 'error'; message: string };

export function ImportFlashcardsModal({
  visible,
  chapterId,
  subjectId,
  onImportComplete,
  onClose,
}: ImportFlashcardsModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [state, setState] = useState<ModalState>({ kind: 'idle' });

  const openPicker = useCallback(async (): Promise<DocumentPicker.DocumentPickerResult | null> => {
    if (__DEV__) console.log('[Import] calling getDocumentAsync...');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
        copyToCacheDirectory: true,
      });
      if (__DEV__) console.log('[Import] picker result:', result.canceled ? 'canceled' : result.assets?.[0]?.name);
      return result;
    } catch (err: any) {
      if (__DEV__) console.log('[Import] picker threw:', err?.message);
      if (err?.message?.includes('Different document picking')) {
        if (__DEV__) console.log('[Import] retrying after 500ms...');
        await new Promise(r => setTimeout(r, 500));
        return await DocumentPicker.getDocumentAsync({
          type: ['*/*'],
          copyToCacheDirectory: true,
        });
      }
      throw err;
    }
  }, []);

  const pickAndParse = useCallback(async () => {
    setState({ kind: 'picking' });
    try {
      const pickerResult = await openPicker();
      if (!pickerResult || pickerResult.canceled) {
        onClose();
        return;
      }

      const asset = pickerResult.assets[0];
      if (__DEV__) {
        console.log('[Import] asset uri:', asset.uri);
        console.log('[Import] asset mimeType:', asset.mimeType);
        console.log('[Import] asset size:', asset.size);
      }
      const uri = decodeURIComponent(asset.uri);
      if (__DEV__) console.log('[Import] decoded uri:', uri);
      let content: string;
      try {
        content = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        if (__DEV__) console.log('[Import] file read success, length:', content.length);
      } catch (err) {
        if (__DEV__) console.warn('[Import] file read FAILED:', err);
        setState({ kind: 'error', message: 'Could not read this file. Make sure it\'s a .csv, .txt, or .tsv file.' });
        return;
      }

      const result = parseFlashcardCsv(content);
      setState({ kind: 'preview', result });
    } catch (err) {
      if (__DEV__) console.warn('[ImportFlashcards] picker failed:', err);
      setState({ kind: 'error', message: 'Couldn\'t open your files. Try again — if it keeps happening, close and reopen the app.' });
    }
  }, [onClose, openPicker]);

  // Reset state when modal opens
  useEffect(() => {
    if (visible) setState({ kind: 'idle' });
  }, [visible]);

  const handleImport = useDebouncePress(async () => {
    if (state.kind !== 'preview') return;
    const { result } = state;

    setState({ kind: 'importing' });
    try {
      const rows = result.cards.map((c) => ({
        chapter_id: chapterId,
        subject_id: subjectId,
        front: c.front,
        back: c.back,
        source: 'import' as const,
      }));
      await createFlashcardsBulk(rows);
      onImportComplete();
      onClose();
    } catch (err) {
      if (__DEV__) console.warn('[ImportFlashcards] bulk insert failed:', err);
      setState({ kind: 'error', message: 'Import failed. Some cards may have been imported — check before retrying.' });
    }
  });

  const renderContent = () => {
    switch (state.kind) {
      case 'idle':
        return (
          <>
            <Text style={styles.title}>Import Flashcards</Text>

            <View style={styles.iconContainer}>
              <UploadSimple size={ms(32)} color={colors.secondaryText} weight="regular" />
            </View>

            <Text style={styles.descriptionText}>
              Import flashcards from a CSV or text file. Each row should have a front and back column, separated by a comma or tab.
            </Text>

            <View style={styles.formatBadgeRow}>
              <View style={styles.formatBadge}>
                <Text style={styles.formatBadgeText}>.csv</Text>
              </View>
              <View style={styles.formatBadge}>
                <Text style={styles.formatBadgeText}>.txt</Text>
              </View>
              <View style={styles.formatBadge}>
                <Text style={styles.formatBadgeText}>.tsv</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.submitButton} onPress={pickAndParse} activeOpacity={0.8}>
              <Text style={styles.submitButtonText}>Select File</Text>
            </TouchableOpacity>
          </>
        );

      case 'picking':
        return (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={styles.statusText}>Opening your files...</Text>
          </View>
        );

      case 'preview': {
        const { result } = state;
        const hasWarnings = result.skipped > 0 || result.errors.length > 0;
        return (
          <>
            <Text style={styles.title}>Import Flashcards</Text>
            <Text style={styles.countText}>
              Found {result.cards.length} flashcard{result.cards.length !== 1 ? 's' : ''}
            </Text>

            {hasWarnings && (
              <View style={styles.warningBox}>
                {result.skipped > 0 && (
                  <Text style={styles.warningText}>
                    {result.skipped} row{result.skipped !== 1 ? 's' : ''} skipped (empty front or back)
                  </Text>
                )}
                {result.errors.map((err, i) => (
                  <Text key={i} style={styles.warningText}>{err}</Text>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitButton, result.cards.length === 0 && styles.submitButtonDisabled]}
              onPress={handleImport}
              activeOpacity={0.8}
              disabled={result.cards.length === 0}
            >
              <Text style={styles.submitButtonText}>Import</Text>
            </TouchableOpacity>
          </>
        );
      }

      case 'importing':
        return (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={styles.statusText}>Importing flashcards...</Text>
          </View>
        );

      case 'error':
        return (
          <>
            <Text style={styles.title}>Couldn't Import File</Text>
            <Text style={styles.errorText}>{state.message}</Text>
            <TouchableOpacity style={styles.submitButton} onPress={pickAndParse} activeOpacity={0.8}>
              <Text style={styles.submitButtonText}>Try Again</Text>
            </TouchableOpacity>
          </>
        );
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {renderContent()}
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    iconContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      width: ms(56),
      height: ms(56),
      borderRadius: BorderRadius.md,
      backgroundColor: colors.card2,
      alignSelf: 'center',
      marginBottom: Spacing.md,
    },
    descriptionText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.md,
      lineHeight: ms(20, 0.3),
    },
    formatBadgeRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: sw(8),
      marginBottom: Spacing.lg,
    },
    formatBadge: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.sm,
      paddingHorizontal: sw(10),
      paddingVertical: sh(4),
    },
    formatBadgeText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
      color: colors.secondaryText,
    },
    centered: {
      alignItems: 'center',
      paddingVertical: Spacing.xl,
    },
    statusText: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.md,
    },
    countText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    warningBox: {
      backgroundColor: colors.orangeDim,
      borderRadius: BorderRadius.sm,
      padding: Spacing.smd,
      marginBottom: Spacing.md,
    },
    warningText: {
      ...Typography.captionSmall,
      color: colors.orange,
      marginBottom: 2,
    },
    errorText: {
      ...Typography.body,
      color: colors.red,
      marginBottom: Spacing.lg,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.sm,
      minHeight: ms(44),
      justifyContent: 'center',
    },
    submitButtonDisabled: {
      opacity: 0.4,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
