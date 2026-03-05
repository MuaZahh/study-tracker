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
import { X } from 'lucide-react-native';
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
    <Modal visible={visible} transparent animationType="fade">
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.primaryText} />
            </TouchableOpacity>
            <Text style={styles.title}>
              {isEditing ? 'Edit Chapter' : 'New Chapter'}
            </Text>
            <View style={{ width: 22 }} />
          </View>

          <TextInput
            style={styles.input}
            placeholder="Enter chapter title"
            placeholderTextColor={colors.secondaryText}
            value={name}
            onChangeText={setName}
            maxLength={50}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />
          <Text style={styles.charCount}>{name.length}/50</Text>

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
      backgroundColor: colors.white,
      borderTopLeftRadius: BorderRadius.lg,
      borderTopRightRadius: BorderRadius.lg,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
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
    input: {
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    charCount: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'right',
      marginBottom: Spacing.sm,
    },
    submitButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
    },
    submitButtonDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      ...Typography.button,
    },
  });
