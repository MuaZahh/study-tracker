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

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  const handleClose = () => {
    setName('');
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
            {isEditing ? 'Edit Chapter' : 'Add Chapter'}
          </Text>

          <Text style={styles.label}>Chapter Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Kinematics"
            placeholderTextColor={colors.grayDark}
            value={name}
            onChangeText={setName}
            maxLength={50}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />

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
