import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { CaretRight, CalendarBlank, CheckCircle, Clock, Cards, X } from 'phosphor-react-native';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { Chapter } from '@/src/types/database';

interface ChapterItemProps {
  chapter: Chapter;
  isLogged: boolean;
  flashcardCount: number;
  onToggle: (id: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export const ChapterItem = React.memo(function ChapterItem({
  chapter, isLogged, flashcardCount, onToggle, onLog, onFlashcards, onEdit, onDelete,
}: ChapterItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [modalVisible, setModalVisible] = useState(false);

  const openModal = useCallback(() => setModalVisible(true), []);
  const closeModal = useCallback(() => setModalVisible(false), []);

  const confirmDelete = () => {
    closeModal();
    alert(
      'Delete Chapter',
      `Are you sure you want to delete "${chapter.name}"? This will also delete ${flashcardCount} flashcard${flashcardCount !== 1 ? 's' : ''}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(chapter.id) },
      ]
    );
  };

  const flashcardLabel = flashcardCount === 0
    ? 'No flashcards'
    : `${flashcardCount} flashcard${flashcardCount !== 1 ? 's' : ''}`;

  return (
    <>
      {/* Compact row */}
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.7}
        onPress={openModal}
        onLongPress={() => {
          alert('Manage Chapter', undefined, [
            { text: 'Edit Chapter', onPress: () => onEdit(chapter) },
            { text: 'Delete Chapter', style: 'destructive', onPress: confirmDelete },
            { text: 'Cancel', style: 'cancel' },
          ]);
        }}
        delayLongPress={400}
      >
        <TouchableOpacity
          onPress={() => onToggle(chapter.id)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.checkboxHit}
        >
          <View style={[styles.checkbox, chapter.topicals_completed && styles.checkboxChecked]}>
            {chapter.topicals_completed && (
              <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                <Path d="M2 6L5 9L10 3" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </View>
        </TouchableOpacity>
        <Text style={styles.name} numberOfLines={1}>{chapter.name}</Text>
        <CaretRight size={16} color={colors.secondaryText} />
      </TouchableOpacity>

      {/* Detail modal (Todoist-inspired bottom sheet) */}
      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={closeModal}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={closeModal}>
          <View />
        </TouchableOpacity>
        <KeyboardAvoidingView
          style={styles.sheetWrapper}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.sheet}>
            {/* Handle bar */}
            <View style={styles.handle} />

            {/* Close button */}
            <TouchableOpacity style={styles.closeButton} onPress={closeModal} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={20} color={colors.secondaryText} />
            </TouchableOpacity>

            {/* Chapter name with inline checkbox */}
            <View style={styles.titleRow}>
              <TouchableOpacity
                onPress={() => onToggle(chapter.id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.checkboxHit}
              >
                <View style={[styles.checkbox, chapter.topicals_completed && styles.checkboxChecked]}>
                  {chapter.topicals_completed && (
                    <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                      <Path d="M2 6L5 9L10 3" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  )}
                </View>
              </TouchableOpacity>
              <Text style={styles.sheetTitle}>{chapter.name}</Text>
            </View>

            {/* Metadata rows with hairline dividers */}
            <View style={styles.metadataSection}>
              {/* Added date */}
              <View style={styles.metaRow}>
                <CalendarBlank size={18} color={colors.secondaryText} />
                <Text style={styles.metaText}>Added {formatDate(chapter.created_at)}</Text>
              </View>

              <View style={styles.divider} />

              {/* Logged status */}
              <View style={styles.metaRow}>
                {isLogged ? (
                  <>
                    <CheckCircle size={18} color={colors.accent} weight="fill" />
                    <Text style={[styles.metaText, { color: colors.accent }]}>Logged</Text>
                  </>
                ) : (
                  <>
                    <Clock size={18} color={colors.secondaryText} />
                    <Text style={styles.metaText}>Not logged</Text>
                  </>
                )}
              </View>

              <View style={styles.divider} />

              {/* Flashcard count */}
              <View style={styles.metaRow}>
                <Cards size={18} color={flashcardCount > 0 ? colors.secondaryText : colors.secondaryText} />
                <Text style={[styles.metaText, flashcardCount === 0 && { color: colors.secondaryText }]}>
                  {flashcardLabel}
                </Text>
              </View>
            </View>

            {/* Action buttons (stacked full-width) */}
            <View style={styles.actionColumn}>
              {isLogged ? (
                <View style={styles.loggedChip}>
                  <Text style={styles.loggedChipText}>Logged ✓</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => { closeModal(); onLog(chapter); }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.primaryBtnText}>Log Study Session</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => { closeModal(); onFlashcards(chapter); }}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryBtnText}>View Flashcards</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}, (prev, next) =>
  prev.chapter.id === next.chapter.id &&
  prev.chapter.name === next.chapter.name &&
  prev.chapter.topicals_completed === next.chapter.topicals_completed &&
  prev.chapter.created_at === next.chapter.created_at &&
  prev.isLogged === next.isLogged &&
  prev.flashcardCount === next.flashcardCount
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // ── Compact row ──
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: 16,
      paddingHorizontal: Spacing.md,
      marginBottom: 10,
    },
    checkboxHit: {
      marginRight: Spacing.sm,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.track,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },
    name: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.sm,
    },

    // ── Modal ──
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
    },
    sheetWrapper: {
      justifyContent: 'flex-end',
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
    closeButton: {
      position: 'absolute',
      top: Spacing.lg + 4,
      right: Spacing.lg,
      width: 32,
      height: 32,
      borderRadius: BorderRadius.sm,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },

    // ── Title row ──
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing.lg,
      paddingRight: 40,
    },
    sheetTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
    },

    // ── Metadata section ──
    metadataSection: {
      marginBottom: Spacing.lg,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.sm,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: Spacing.sm,
    },
    metaText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },

    // ── Action buttons (stacked) ──
    actionColumn: {
      gap: 10,
    },
    primaryBtn: {
      paddingVertical: 14,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
    },
    primaryBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
    loggedChip: {
      paddingVertical: 14,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
    },
    loggedChipText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accent,
    },
    secondaryBtn: {
      paddingVertical: 14,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.card2,
      alignItems: 'center',
    },
    secondaryBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
