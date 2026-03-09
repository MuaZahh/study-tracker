import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
  const [state, setState] = useState<ModalState>({ kind: 'picking' });
  const pickingRef = useRef(false);

  const pickAndParse = useCallback(async () => {
    if (pickingRef.current) return;
    pickingRef.current = true;
    try {
      const pickerResult = await DocumentPicker.getDocumentAsync({
        type: ['text/*', 'application/csv', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
      });

      if (pickerResult.canceled) {
        onClose();
        return;
      }

      const asset = pickerResult.assets[0];
      const uri = decodeURIComponent(asset.uri);
      let content: string;
      try {
        content = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      } catch (err) {
        console.warn('[ImportFlashcards] file read failed:', err);
        setState({ kind: 'error', message: 'Could not read file' });
        return;
      }

      const result = parseFlashcardCsv(content);
      setState({ kind: 'preview', result });
    } catch (err) {
      console.warn('[ImportFlashcards] picker/parse failed:', err);
      setState({ kind: 'error', message: 'Could not read file' });
    } finally {
      pickingRef.current = false;
    }
  }, [onClose]);

  useEffect(() => {
    if (visible) {
      setState({ kind: 'picking' });
      pickAndParse();
    }
  }, [visible, pickAndParse]);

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
