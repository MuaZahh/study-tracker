import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { Flashcard } from '@/src/types/database';

const MAX_CHARS = 200;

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
    <BottomSheet visible={visible} onClose={handleClose}>
      <KeyboardAvoidingView behavior="padding">
        <ScrollView
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Title */}
          <Text style={styles.title}>
            {isEditing ? 'Edit Flashcard' : 'Add Flashcard'}
          </Text>

          {/* Front input area */}
          <Text style={styles.overlineLabel}>FRONT</Text>
          <TextInput
            style={styles.input}
            placeholder="Type the question or term..."
            placeholderTextColor={colors.secondaryText}
            value={front}
            onChangeText={setFront}
            maxLength={MAX_CHARS}
            multiline
            textAlignVertical="top"
            autoFocus
          />
          <Text style={styles.charCount}>{front.length} / {MAX_CHARS}</Text>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Back input area */}
          <Text style={styles.overlineLabel}>BACK</Text>
          <TextInput
            style={styles.input}
            placeholder="Type the answer or definition..."
            placeholderTextColor={colors.secondaryText}
            value={back}
            onChangeText={setBack}
            maxLength={MAX_CHARS}
            multiline
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{back.length} / {MAX_CHARS}</Text>

          {/* Save button */}
          <TouchableOpacity
            style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!canSubmit}
          >
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save Changes' : 'Save Flashcard'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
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
    overlineLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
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
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: 4,
      marginBottom: Spacing.sm,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: Spacing.sm,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: sh(14),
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
