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
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { PastPaper, PastPaperNote } from '@/src/types/database';

interface PastPaperNoteModalProps {
  visible: boolean;
  paper: PastPaper | null;
  note?: PastPaperNote | null;
  readOnly?: boolean;
  onSave: (paperId: string, title: string, body: string, noteId?: string) => void;
  onDelete: (paperId: string, noteId: string) => void;
  onEdit?: (note: PastPaperNote) => void;
  onClose: () => void;
}

export function PastPaperNoteModal({
  visible,
  paper,
  note,
  readOnly,
  onSave,
  onDelete,
  onEdit,
  onClose,
}: PastPaperNoteModalProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isEditing = !!note;

  useEffect(() => {
    if (visible && note) {
      setTitle(note.title);
      setBody(note.body);
    } else if (visible) {
      setTitle('');
      setBody('');
    }
  }, [visible, note]);

  const canSubmit = body.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit || !paper) return;
    onSave(paper.id, title.trim(), body.trim(), note?.id);
  };

  const handleDelete = () => {
    if (!note || !paper) return;
    alert(
      'Delete Note',
      'Are you sure you want to delete this note?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(paper.id, note.id) },
      ]
    );
  };

  const handleClose = () => {
    setTitle('');
    setBody('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          {/* Handle */}
          <View style={styles.handle} />

          <Text style={styles.headerTitle}>
            {readOnly ? 'View Note' : isEditing ? 'Edit Note' : 'Add Note'}
          </Text>

          {readOnly ? (
            <>
              {!!title && <Text style={styles.viewTitle}>{title}</Text>}
              <Text style={styles.viewBody}>{body}</Text>
              {note && onEdit && (
                <TouchableOpacity
                  style={styles.submitButton}
                  onPress={() => onEdit(note)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.submitButtonText}>Edit Note</Text>
                </TouchableOpacity>
              )}
              {note && (
                <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
                  <Text style={styles.deleteText}>Delete Note</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <>
              {/* Title */}
              <Text style={styles.label}>Title</Text>
              <TextInput
                style={styles.input}
                placeholder="Title (optional)"
                placeholderTextColor={colors.grayDark}
                value={title}
                onChangeText={setTitle}
              />

              {/* Body */}
              <Text style={styles.label}>Note</Text>
              <TextInput
                style={[styles.input, styles.bodyInput]}
                placeholder="Write your notes here..."
                placeholderTextColor={colors.grayDark}
                value={body}
                onChangeText={setBody}
                multiline
                textAlignVertical="top"
              />

              {/* Save */}
              <TouchableOpacity
                style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={!canSubmit}
              >
                <Text style={styles.submitButtonText}>Save</Text>
              </TouchableOpacity>

              {/* Delete (edit mode only) */}
              {isEditing && (
                <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
                  <Text style={styles.deleteText}>Delete Note</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          <TouchableOpacity onPress={handleClose} activeOpacity={0.7}>
            <Text style={styles.cancelText}>Cancel</Text>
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
      maxHeight: '85%',
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.track,
      alignSelf: 'center',
      marginBottom: Spacing.lg,
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    viewTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    viewBody: {
      ...Typography.body,
      color: colors.primaryText,
      lineHeight: 22,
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
    bodyInput: {
      minHeight: 120,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.3,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    deleteButton: {
      alignItems: 'center',
      paddingVertical: Spacing.sm,
    },
    deleteText: {
      ...Typography.bodyBold,
      color: colors.destructiveRed,
    },
    cancelText: {
      ...Typography.body,
      color: colors.gray,
      textAlign: 'center',
      paddingVertical: Spacing.sm,
    },
  });
