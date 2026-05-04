import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { Chapter } from '@/src/types/database';

interface AddChapterModalProps {
  visible: boolean;
  editingChapter: Chapter | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
}

export function AddChapterModal({ visible, editingChapter, onSubmit, onClose }: AddChapterModalProps) {
  const [name, setName] = useState('');
  const isEditing = editingChapter !== null;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (visible) {
      setName(editingChapter?.name ?? '');
    }
  }, [visible, editingChapter]);

  const handleSubmit = useDebouncePress(() => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  });

  const handleClose = () => {
    setName('');
    onClose();
  };

  const footerNode = (
    <TouchableOpacity
      style={[styles.submitButton, !name.trim() && styles.submitButtonDisabled]}
      onPress={handleSubmit}
      activeOpacity={0.8}
      disabled={!name.trim()}
    >
      <Text style={styles.submitButtonText}>
        {isEditing ? 'Save' : 'Add Chapter'}
      </Text>
    </TouchableOpacity>
  );

  return (
    <BottomSheet visible={visible} onClose={handleClose} footer={footerNode}>
      <KeyboardAwareScrollView
        bounces={false}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={20}
      >
        <Text style={styles.title}>
          {isEditing ? 'Edit Chapter' : 'Add Chapter'}
        </Text>

        <Text style={styles.label}>CHAPTER NAME</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Kinematics"
          placeholderTextColor={colors.secondaryText}
          value={name}
          onChangeText={setName}
          maxLength={50}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => {
            if (!name.trim()) return;
            handleSubmit();
          }}
        />
      </KeyboardAwareScrollView>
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
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.md,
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
