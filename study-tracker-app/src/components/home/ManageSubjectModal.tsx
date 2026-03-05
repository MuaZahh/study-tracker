import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms, sw } from '@/src/constants/responsive';
import { Subject } from '@/src/types/database';

interface RenameSubjectModalProps {
  visible: boolean;
  subject: Subject | null;
  onRename: (id: string, newName: string) => void;
  onClose: () => void;
}

export function RenameSubjectModal({ visible, subject, onRename, onClose }: RenameSubjectModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [name, setName] = useState('');

  useEffect(() => {
    if (visible && subject) {
      setName(subject.name);
    }
  }, [visible, subject]);

  if (!subject) return null;

  const handleRename = () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === subject.name) {
      onClose();
      return;
    }
    onRename(subject.id, trimmed);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={styles.title}>Rename Subject</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Subject name"
            placeholderTextColor={colors.secondaryText}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleRename}
          />
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveButton, !name.trim() && styles.saveButtonDisabled]}
              onPress={handleRename}
              activeOpacity={0.8}
              disabled={!name.trim()}
            >
              <Text style={styles.saveText}>Save</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
    },
    sheet: {
      backgroundColor: colors.white,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
      width: '80%',
      maxWidth: sw(320),
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    input: {
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    cancelButton: {
      flex: 1,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      backgroundColor: colors.offWhite,
    },
    cancelText: {
      ...Typography.body,
      color: colors.secondaryText,
      fontWeight: '600',
    },
    saveButton: {
      flex: 1,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      backgroundColor: colors.focusBlue,
    },
    saveButtonDisabled: {
      opacity: 0.5,
    },
    saveText: {
      ...Typography.body,
      color: '#FFFFFF',
      fontWeight: '600',
    },
  });
