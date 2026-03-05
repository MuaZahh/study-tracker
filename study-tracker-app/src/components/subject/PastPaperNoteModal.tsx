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
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.primaryText} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>
              {readOnly ? 'View Note' : isEditing ? 'Edit Note' : 'Add Note'}
            </Text>
            <View style={{ width: 22 }} />
          </View>

          {readOnly ? (
            <>
              {!!title && <Text style={styles.viewTitle}>{title}</Text>}
              <Text style={styles.viewBody}>{body}</Text>
              {note && onEdit && (
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => onEdit(note)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.editButtonText}>Edit Note</Text>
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
                placeholderTextColor={colors.secondaryText}
                value={title}
                onChangeText={setTitle}
              />

              {/* Body */}
              <Text style={styles.label}>Note</Text>
              <TextInput
                style={[styles.input, styles.bodyInput]}
                placeholder="Write your notes here..."
                placeholderTextColor={colors.secondaryText}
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

          {/* Cancel is unnecessary — X button in header handles dismissal */}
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
      maxHeight: '85%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.lg,
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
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
      ...Typography.bodyBold,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
      marginTop: Spacing.md,
    },
    input: {
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    bodyInput: {
      minHeight: 120,
    },
    submitButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.lg,
    },
    submitButtonDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      ...Typography.button,
    },
    editButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.lg,
    },
    editButtonText: {
      ...Typography.button,
    },
    deleteButton: {
      alignItems: 'center',
      paddingVertical: Spacing.md,
      marginTop: Spacing.xs,
    },
    deleteText: {
      ...Typography.body,
      color: colors.destructiveRed,
      fontWeight: '600',
    },
  });
