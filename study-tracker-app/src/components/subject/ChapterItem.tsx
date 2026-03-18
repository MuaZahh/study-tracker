import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { CaretRight, CalendarBlank, CheckCircle, Cards, PencilSimple, Trash } from 'phosphor-react-native';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { Chapter } from '@/src/types/database';
import { upsertChapterConfidence, fetchChapterConfidence } from '@/src/services/supabaseService';

interface ChapterItemProps {
  chapter: Chapter;
  isLogged: boolean;
  isLoggedToday: boolean;
  lastLoggedDate: string | null;
  flashcardCount: number;
  onToggle: (id: string) => void;
  onQuickLog: (chapterId: string, chapterName: string) => void;
  onLog: (chapter: Chapter) => void;
  onFlashcards: (chapter: Chapter) => void;
  onEdit: (chapter: Chapter) => void;
  onDelete: (id: string) => void;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export const ChapterItem = React.memo(function ChapterItem({
  chapter, isLogged, isLoggedToday, lastLoggedDate, flashcardCount, onToggle, onQuickLog, onLog, onFlashcards, onEdit, onDelete,
}: ChapterItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [modalVisible, setModalVisible] = useState(false);
  const [confidencePromptVisible, setConfidencePromptVisible] = useState(false);
  const [confidence, setConfidence] = useState<number | null>(null);

  const openModal = useCallback(() => setModalVisible(true), []);
  const closeModal = useCallback(() => setModalVisible(false), []);

  // Fetch confidence when modal opens
  useEffect(() => {
    if (!modalVisible) return;
    fetchChapterConfidence([chapter.id])
      .then((map) => {
        const val = map.get(chapter.id);
        setConfidence(val ?? null);
      })
      .catch(() => {});
  }, [modalVisible, chapter.id]);

  const handleCheckboxToggle = useCallback(() => {
    const becomingComplete = !chapter.topicals_completed;
    onToggle(chapter.id);
    if (becomingComplete) {
      setConfidencePromptVisible(true);
    }
  }, [chapter.id, chapter.topicals_completed, onToggle]);

  const handleConfidenceTap = useCallback((rating: number) => {
    setConfidence(rating);
    setConfidencePromptVisible(false);
    upsertChapterConfidence(chapter.id, rating).catch(() => {
      setConfidence(null);
    });
  }, [chapter.id]);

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
            { text: 'Edit Chapter', icon: PencilSimple, onPress: () => onEdit(chapter) },
            { text: 'Delete Chapter', icon: Trash, style: 'destructive', onPress: confirmDelete },
            { text: 'Cancel', style: 'cancel' },
          ]);
        }}
        delayLongPress={400}
      >
        <TouchableOpacity
          onPress={handleCheckboxToggle}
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
        <Text style={styles.name} numberOfLines={2}>{chapter.name}</Text>
        <CaretRight size={16} color={colors.grayDark} />
      </TouchableOpacity>

      {/* Confidence prompt — shown after marking chapter complete */}
      <BottomSheet visible={confidencePromptVisible} onClose={() => setConfidencePromptVisible(false)}>
        <Text style={styles.confidencePromptTitle}>Nice! How confident are you?</Text>
        <Text style={styles.confidencePromptSubtitle}>{chapter.name}</Text>
        <View style={styles.confidencePromptRow}>
          {([
            { rating: 1, color: colors.red },
            { rating: 2, color: colors.orange },
            { rating: 3, color: colors.yellow },
            { rating: 4, color: colors.yellowGreen },
            { rating: 5, color: colors.green },
          ] as const).map(({ rating, color }) => (
            <TouchableOpacity
              key={rating}
              onPress={() => handleConfidenceTap(rating)}
              activeOpacity={0.7}
            >
              <View style={[styles.confidencePromptCircle, { borderColor: color }]}>
                <Text style={[styles.confidencePromptNumber, { color }]}>
                  {rating}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </BottomSheet>

      {/* Detail modal (Todoist-inspired bottom sheet) */}
      <BottomSheet visible={modalVisible} onClose={closeModal}>
        {/* Chapter name with inline checkbox */}
        <View style={styles.titleRow}>
          <TouchableOpacity
            onPress={handleCheckboxToggle}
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

          {lastLoggedDate && (
            <>
              <View style={styles.divider} />
              <View style={styles.metaRow}>
                <CheckCircle size={18} color={colors.secondaryText} />
                <Text style={styles.metaText}>Logged {formatDate(lastLoggedDate)}</Text>
              </View>
            </>
          )}

          <View style={styles.divider} />

          {/* Flashcard count */}
          <View style={styles.metaRow}>
            <Cards size={18} color={flashcardCount > 0 ? colors.primaryText : colors.secondaryText} />
            <Text style={[styles.metaText, flashcardCount === 0 && { color: colors.secondaryText }]}>
              {flashcardLabel}
            </Text>
          </View>
        </View>

        {/* Confidence rating */}
        <View style={styles.confidenceSection}>
          <Text style={styles.confidenceLabel}>How confident are you?</Text>
          <View style={styles.confidenceRow}>
            {([
              { rating: 1, color: '#EF4444' },
              { rating: 2, color: '#F97316' },
              { rating: 3, color: '#EAB308' },
              { rating: 4, color: '#22C55E' },
              { rating: 5, color: '#10B981' },
            ] as const).map(({ rating, color }) => {
              const isActive = confidence === rating;
              return (
                <TouchableOpacity
                  key={rating}
                  onPress={() => handleConfidenceTap(rating)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.confidenceCircle,
                      isActive
                        ? { backgroundColor: color, borderColor: color }
                        : { borderColor: colors.track },
                    ]}
                  >
                    <Text
                      style={[
                        styles.confidenceNumber,
                        isActive ? { color: '#fff' } : { color: colors.secondaryText },
                      ]}
                    >
                      {rating}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Action buttons (stacked full-width) */}
        <View style={styles.actionColumn}>
          <TouchableOpacity
            style={[styles.primaryBtn, isLogged && styles.primaryBtnDisabled]}
            onPress={() => {
              if (isLogged) return;
              closeModal();
              setTimeout(() => onLog(chapter), 100);
            }}
            activeOpacity={isLogged ? 1 : 0.8}
            disabled={isLogged}
          >
            <Text style={[styles.primaryBtnText, isLogged && styles.primaryBtnTextDisabled]}>
              {isLogged ? 'Already Logged' : 'Log Study Session'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => { closeModal(); setTimeout(() => onFlashcards(chapter), 100); }}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryBtnText}>View Flashcards</Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </>
  );
}, (prev, next) =>
  prev.chapter.id === next.chapter.id &&
  prev.chapter.name === next.chapter.name &&
  prev.chapter.topicals_completed === next.chapter.topicals_completed &&
  prev.chapter.created_at === next.chapter.created_at &&
  prev.isLogged === next.isLogged &&
  prev.isLoggedToday === next.isLoggedToday &&
  prev.lastLoggedDate === next.lastLoggedDate &&
  prev.flashcardCount === next.flashcardCount
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // -- Compact row --
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingVertical: sh(16),
      paddingHorizontal: Spacing.md,
      marginBottom: sh(10),
    },
    checkboxHit: {
      marginRight: Spacing.sm,
    },
    checkbox: {
      width: ms(22, 0.3),
      height: ms(22, 0.3),
      borderRadius: ms(6, 0.3),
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
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
      marginRight: Spacing.sm,
    },
    // -- Title row --
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing.lg,
      paddingRight: ms(40, 0.3),
    },
    sheetTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      flex: 1,
    },

    // -- Metadata section --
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

    // -- Confidence prompt (after toggle) --
    confidencePromptTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xs,
    },
    confidencePromptSubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    confidencePromptRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: Spacing.md,
      marginBottom: Spacing.sm,
    },
    confidencePromptCircle: {
      width: ms(48, 0.3),
      height: ms(48, 0.3),
      borderRadius: ms(24, 0.3),
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confidencePromptNumber: {
      ...Typography.bodyLead,
      fontFamily: FontFamily.semiBold,
    },

    // -- Confidence rating (in detail modal) --
    confidenceSection: {
      marginBottom: Spacing.lg,
    },
    confidenceLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    confidenceRow: {
      flexDirection: 'row',
      gap: Spacing.smd,
    },
    confidenceCircle: {
      width: ms(36, 0.3),
      height: ms(36, 0.3),
      borderRadius: ms(18, 0.3),
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confidenceNumber: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
    },

    // -- Action buttons (stacked) --
    actionColumn: {
      gap: sh(10),
    },
    primaryBtn: {
      paddingVertical: sh(14),
      borderRadius: BorderRadius.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
    },
    primaryBtnDisabled: {
      backgroundColor: colors.card2,
    },
    primaryBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.accentText,
    },
    primaryBtnTextDisabled: {
      color: colors.gray,
    },
    secondaryBtn: {
      paddingVertical: sh(14),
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
