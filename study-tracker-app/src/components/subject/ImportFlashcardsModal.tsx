import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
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
    console.log('[Import] calling getDocumentAsync...');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
        copyToCacheDirectory: true,
      });
      console.log('[Import] picker result:', result.canceled ? 'canceled' : result.assets?.[0]?.name);
      return result;
    } catch (err: any) {
      console.log('[Import] picker threw:', err?.message);
      if (err?.message?.includes('Different document picking')) {
        console.log('[Import] retrying after 500ms...');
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
      console.log('[Import] asset uri:', asset.uri);
      console.log('[Import] asset mimeType:', asset.mimeType);
      console.log('[Import] asset size:', asset.size);
      const uri = decodeURIComponent(asset.uri);
      console.log('[Import] decoded uri:', uri);
      let content: string;
      try {
        content = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        console.log('[Import] file read success, length:', content.length);
      } catch (err) {
        console.warn('[Import] file read FAILED:', err);
        setState({ kind: 'error', message: 'Could not read this file. Make sure it\'s a .csv or .txt file.' });
        return;
      }

      const result = parseFlashcardCsv(content);
      setState({ kind: 'preview', result });
    } catch (err) {
      console.warn('[ImportFlashcards] picker failed:', err);
      setState({ kind: 'error', message: 'Could not open file picker. Try closing and reopening the app if this persists.' });
    }
  }, [onClose, openPicker]);

  // Reset state when modal opens
  useEffect(() => {
    if (visible) setState({ kind: 'idle' });
  }, [visible]);

  const handleImport = async () => {
    if (state.kind !== 'preview') return;
    const { result } = state;

    setState({ kind: 'importing' });
    try {
      const rows = result.cards.map((c) => ({
        chapter_id: chapterId,
        subject_id: subjectId,
        front: c.front,
        back: c.back,
      }));
      await createFlashcardsBulk(rows);
      onImportComplete();
      onClose();
    } catch (err) {
      console.warn('[ImportFlashcards] bulk insert failed:', err);
      setState({ kind: 'error', message: 'Import failed. Some cards may have been imported — check before retrying.' });
    }
  };

  const renderContent = () => {
    switch (state.kind) {
      case 'idle':
        return (
          <>
            <Text style={styles.title}>Import Flashcards</Text>
            <Text style={styles.statusText}>Select a CSV or text file with front and back columns.</Text>
            <TouchableOpacity style={styles.submitButton} onPress={pickAndParse} activeOpacity={0.8}>
              <Text style={styles.submitButtonText}>Select File</Text>
            </TouchableOpacity>
          </>
        );

      case 'picking':
        return (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={styles.statusText}>Opening file picker...</Text>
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

            <TouchableOpacity style={styles.cancelButton} onPress={onClose} activeOpacity={0.8}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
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
            <Text style={styles.title}>Import Error</Text>
            <Text style={styles.errorText}>{state.message}</Text>
            <TouchableOpacity style={styles.submitButton} onPress={pickAndParse} activeOpacity={0.8}>
              <Text style={styles.submitButtonText}>Try Again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose} activeOpacity={0.8}>
              <Text style={styles.cancelButtonText}>Close</Text>
            </TouchableOpacity>
          </>
        );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View />
      </TouchableOpacity>
      <View style={styles.sheetWrapper}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          {renderContent()}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
    },
    sheetWrapper: {
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: BorderRadius.xxl,
      borderTopRightRadius: BorderRadius.xxl,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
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
      marginBottom: Spacing.md,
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
      borderRadius: BorderRadius.md,
      paddingVertical: 14,
      alignItems: 'center',
      marginBottom: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.3,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    cancelButton: {
      borderRadius: BorderRadius.md,
      paddingVertical: 14,
      alignItems: 'center',
    },
    cancelButtonText: {
      ...Typography.button,
      color: colors.secondaryText,
    },
  });
