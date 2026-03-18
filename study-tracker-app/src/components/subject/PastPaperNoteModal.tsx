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
import { useAlert } from '@/src/components/common/AlertContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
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
    <BottomSheet visible={visible} onClose={handleClose}>
      <KeyboardAvoidingView behavior="padding">
        {readOnly ? (
          <>
            {/* View mode header: just "Done" right-aligned */}
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }} />
              <TouchableOpacity onPress={handleClose} hitSlop={12}>
                <Text style={styles.headerAction}>Done</Text>
              </TouchableOpacity>
            </View>

            {/* Content */}
            <ScrollView
              style={styles.scrollArea}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              {!!title && <Text style={styles.viewTitle}>{title}</Text>}
              <Text style={styles.viewBody}>{body}</Text>
            </ScrollView>

            {/* Action row */}
            <View style={styles.actionRow}>
              {note && onEdit && (
                <TouchableOpacity
                  onPress={() => onEdit(note)}
                  style={styles.actionButton}
                  activeOpacity={0.7}
                >
                  <Text style={styles.actionText}>Edit</Text>
                </TouchableOpacity>
              )}
              {note && (
                <TouchableOpacity
                  onPress={handleDelete}
                  style={styles.actionButton}
                  activeOpacity={0.7}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        ) : (
          <>
            {/* Edit/Create mode header: title left, Save right */}
            <View style={styles.headerRow}>
              <Text style={styles.headerTitle}>
                {isEditing ? 'Edit Note' : 'New Note'}
              </Text>
              <TouchableOpacity
                onPress={handleSubmit}
                disabled={!canSubmit}
                hitSlop={12}
              >
                <Text style={[
                  styles.headerSave,
                  !canSubmit && styles.headerSaveDisabled,
                ]}>
                  Save
                </Text>
              </TouchableOpacity>
            </View>

            {/* Borderless inputs -- title flows into body */}
            <ScrollView
              style={styles.scrollArea}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
              keyboardShouldPersistTaps="handled"
            >
              <TextInput
                style={styles.titleInput}
                placeholder="Title"
                placeholderTextColor={colors.grayDark}
                value={title}
                onChangeText={setTitle}
                returnKeyType="next"
              />
              <TextInput
                style={styles.bodyInput}
                placeholder="Write your notes here..."
                placeholderTextColor={colors.grayDark}
                value={body}
                onChangeText={setBody}
                multiline
                textAlignVertical="top"
                autoFocus={!isEditing}
              />
            </ScrollView>

            {/* Delete only visible in edit mode, subtle at bottom */}
            {isEditing && (
              <TouchableOpacity
                onPress={handleDelete}
                style={styles.footerDelete}
                activeOpacity={0.7}
              >
                <Text style={styles.deleteText}>Delete Note</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Header row -- shared between view and edit modes
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.md,
    },
    headerAction: {
      ...Typography.bodyLead,
      color: colors.accent,
    },
    headerTitle: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    headerSave: {
      ...Typography.bodyLead,
      color: colors.accent,
    },
    headerSaveDisabled: {
      opacity: 0.3,
    },

    // Scrollable content area
    scrollArea: {
      maxHeight: sh(400),
    },

    // View mode
    viewTitle: {
      ...Typography.h2,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    viewBody: {
      ...Typography.body,
      color: colors.primaryText,
      lineHeight: ms(24, 0.3),
    },

    // View mode action row
    actionRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: Spacing.xl,
      marginTop: Spacing.lg,
      paddingTop: Spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    actionButton: {
      paddingVertical: Spacing.xs,
      paddingHorizontal: Spacing.sm,
    },
    actionText: {
      ...Typography.bodyLead,
      color: colors.accent,
    },

    // Edit mode -- borderless inputs
    titleInput: {
      fontSize: ms(22, 0.3),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
      paddingVertical: Spacing.sm,
      paddingHorizontal: 0,
    },
    bodyInput: {
      ...Typography.body,
      color: colors.primaryText,
      lineHeight: ms(24, 0.3),
      minHeight: sh(160),
      paddingVertical: Spacing.sm,
      paddingHorizontal: 0,
    },

    // Shared
    deleteText: {
      ...Typography.bodyLead,
      color: colors.destructiveRed,
    },
    footerDelete: {
      alignItems: 'center',
      paddingVertical: Spacing.smd,
      marginTop: Spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
  });
