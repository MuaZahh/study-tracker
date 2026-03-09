import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { Flashcard } from '@/src/types/database';

const MAX_CHARS = 1000;

interface AddFlashcardModalProps {
  visible: boolean;
  editingFlashcard: Flashcard | null;
  onSubmit: (front: string, back: string) => void;
  onClose: () => void;
}

export function AddFlashcardModal({ visible, editingFlashcard, onSubmit, onClose }: AddFlashcardModalProps) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const isEditing = editingFlashcard !== null;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (visible) {
      setFront(editingFlashcard?.front ?? '');
      setBack(editingFlashcard?.back ?? '');
    }
  }, [visible, editingFlashcard]);

  const canSubmit = front.trim().length > 0 && back.trim().length > 0;

  const handleSubmit = () => {
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    if (!trimmedFront || !trimmedBack) return;
    onSubmit(trimmedFront, trimmedBack);
  };

  const handleClose = () => {
    setFront('');
    setBack('');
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
            {isEditing ? 'Edit Flashcard' : 'Add Flashcard'}
          </Text>

          <Text style={styles.label}>Front (Question)</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter the question"
            placeholderTextColor={colors.grayDark}
            value={front}
            onChangeText={setFront}
            maxLength={MAX_CHARS}
            multiline
            textAlignVertical="top"
            autoFocus
          />
          <Text style={styles.charCount}>{front.length}/{MAX_CHARS}</Text>

          <Text style={styles.label}>Back (Answer)</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter the answer"
            placeholderTextColor={colors.grayDark}
            value={back}
            onChangeText={setBack}
            maxLength={MAX_CHARS}
            multiline
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{back.length}/{MAX_CHARS}</Text>

          <TouchableOpacity
            style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!canSubmit}
          >
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save' : 'Add Flashcard'}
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
      minHeight: 80,
    },
    charCount: {
      ...Typography.captionSmall,
      color: colors.grayDark,
      textAlign: 'right',
      marginTop: 4,
      marginBottom: Spacing.md,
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
  });
