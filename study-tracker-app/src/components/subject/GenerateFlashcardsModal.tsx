import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  Easing,
  FadeIn,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Sparkle, FilePdf } from 'phosphor-react-native';
import { useRouter } from 'expo-router';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { generateFlashcards, GeneratedCard } from '@/src/services/aiService';
import { pickAndReadPdf, PdfPickResult } from '@/src/lib/pdfToImages';
import * as db from '@/src/services/supabaseService';
import {
  Typography,
  FontFamily,
  Spacing,
  BorderRadius,
  ThemeColors,
} from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// ── Constants ────────────────────────────────────────────────────────────────

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const STAGGER_DELAY = 50;
const SKELETON_ROW_COUNT = 6;

type ModalState = 'idle' | 'generating' | 'review';
type InputTab = 'text' | 'pdf';

interface ReviewCard extends GeneratedCard {
  selected: boolean;
  expanded: boolean;
  editedFront: string;
  editedBack: string;
}

// ── Props ────────────────────────────────────────────────────────────────────

interface GenerateFlashcardsModalProps {
  visible: boolean;
  subjectName: string;
  chapterName: string;
  chapterId: string;
  subjectId: string;
  onComplete: (count: number) => void;
  onClose: () => void;
}

// ── Component ────────────────────────────────────────────────────────────────

export function GenerateFlashcardsModal({
  visible,
  subjectName,
  chapterName,
  chapterId,
  subjectId,
  onComplete,
  onClose,
}: GenerateFlashcardsModalProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const { aiCredits, freeGenerationsRemaining, refreshCredits } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // ── State ────────────────────────────────────────────────────────────────
  const [modalState, setModalState] = useState<ModalState>('idle');
  const [inputTab, setInputTab] = useState<InputTab>('text');
  const [textContent, setTextContent] = useState('');
  const [pdfFile, setPdfFile] = useState<PdfPickResult | null>(null);
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (visible) {
      setModalState('idle');
      setInputTab('text');
      setTextContent('');
      setPdfFile(null);
      setCards([]);
      setErrorMessage(null);
      setSaving(false);
    }
  }, [visible]);

  // ── Derived ──────────────────────────────────────────────────────────────
  const hasContent = inputTab === 'text' ? textContent.trim().length > 0 : pdfFile !== null;
  const totalAvailable = freeGenerationsRemaining + aiCredits;
  const canGenerate = hasContent && totalAvailable > 0;
  const selectedCount = cards.filter((c) => c.selected).length;
  const allSelected = cards.length > 0 && cards.every((c) => c.selected);

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handlePickPdf = useCallback(async () => {
    try {
      const result = await pickAndReadPdf();
      if (result) {
        setPdfFile(result);
        setErrorMessage(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to read PDF';
      setErrorMessage(msg);
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    console.log('[AI Generate] Starting generation...', { type: inputTab, subjectName, chapterName, textLength: textContent.length, hasPdf: !!pdfFile });
    setErrorMessage(null);
    setModalState('generating');

    try {
      const generated = await generateFlashcards({
        type: inputTab,
        content: inputTab === 'text' ? textContent.trim() : undefined,
        pdfBase64: inputTab === 'pdf' ? pdfFile?.base64 : undefined,
        subjectName,
        chapterName,
      });

      console.log('[AI Generate] Received', generated.length, 'cards');

      const reviewCards: ReviewCard[] = generated.map((card) => ({
        ...card,
        selected: true,
        expanded: false,
        editedFront: card.front,
        editedBack: card.back,
      }));

      setCards(reviewCards);
      await refreshCredits();
      setModalState('review');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI generation failed. Please try again.';
      const isOutOfCredits =
        typeof msg === 'string' && msg.includes('No free generations or credits');
      console.error('[AI Generate] Error:', msg);
      setErrorMessage(
        isOutOfCredits
          ? 'Out of credits. Buy more to continue generating.'
          : msg,
      );
      setModalState('idle');
    }
  }, [inputTab, textContent, pdfFile, subjectName, chapterName, refreshCredits]);

  const handleToggleCard = useCallback((index: number) => {
    setCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, selected: !c.selected } : c))
    );
  }, []);

  const handleExpandCard = useCallback((index: number) => {
    setCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, expanded: !c.expanded } : c))
    );
  }, []);

  const handleEditFront = useCallback((index: number, value: string) => {
    setCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, editedFront: value } : c))
    );
  }, []);

  const handleEditBack = useCallback((index: number, value: string) => {
    setCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, editedBack: value } : c))
    );
  }, []);

  const handleToggleAll = useCallback(() => {
    const newValue = !allSelected;
    setCards((prev) => prev.map((c) => ({ ...c, selected: newValue })));
  }, [allSelected]);

  const handleSave = useCallback(async () => {
    const selected = cards.filter((c) => c.selected);
    if (selected.length === 0) return;

    setSaving(true);
    setErrorMessage(null);

    try {
      const bulkCards = selected.map((c) => ({
        chapter_id: chapterId,
        subject_id: subjectId,
        front: c.editedFront.trim(),
        back: c.editedBack.trim(),
        source: 'ai' as const,
      }));

      await db.createFlashcardsBulk(bulkCards);
      onComplete(selected.length);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save flashcards.';
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  }, [cards, chapterId, subjectId, onComplete]);

  const handleClose = useCallback(() => {
    if (modalState === 'generating' || modalState === 'review') return;
    onClose();
  }, [modalState, onClose]);

  const handleRetry = useCallback(() => {
    setErrorMessage(null);
    setModalState('idle');
  }, []);

  // ── Render helpers ───────────────────────────────────────────────────────

  const handleBuyCredits = useCallback(() => {
    onClose();
    router.push('/(tabs)/settings/credits');
  }, [onClose, router]);

  const limitText = useMemo(() => {
    if (freeGenerationsRemaining > 0) {
      return `${freeGenerationsRemaining} free generation${freeGenerationsRemaining !== 1 ? 's' : ''} remaining`;
    }
    if (aiCredits > 0) {
      return `${aiCredits} credit${aiCredits !== 1 ? 's' : ''} remaining`;
    }
    return 'No generations remaining';
  }, [freeGenerationsRemaining, aiCredits]);

  const renderIdleState = () => (
    <>
      {/* Tab switcher */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabPill, inputTab === 'text' && styles.tabPillActive]}
          onPress={() => setInputTab('text')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabPillText, inputTab === 'text' && styles.tabPillTextActive]}>
            Paste Text
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabPill, inputTab === 'pdf' && styles.tabPillActive]}
          onPress={() => setInputTab('pdf')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabPillText, inputTab === 'pdf' && styles.tabPillTextActive]}>
            Upload PDF
          </Text>
        </TouchableOpacity>
      </View>

      {/* Text input */}
      {inputTab === 'text' && (
        <View style={styles.textInputWrapper}>
          <TextInput
            style={styles.textInput}
            placeholder="Paste your notes, lecture text, or textbook content..."
            placeholderTextColor={colors.gray}
            value={textContent}
            onChangeText={setTextContent}
            multiline
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{textContent.length}</Text>
        </View>
      )}

      {/* PDF picker */}
      {inputTab === 'pdf' && (
        <TouchableOpacity style={styles.pdfRow} onPress={handlePickPdf} activeOpacity={0.7}>
          <FilePdf size={ms(24)} color={colors.secondaryText} />
          <Text style={styles.pdfText} numberOfLines={1}>
            {pdfFile ? `${pdfFile.name} (${formatFileSize(pdfFile.size)})` : 'Select PDF'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Generate / Buy Credits button */}
      {totalAvailable > 0 ? (
        <TouchableOpacity
          style={[styles.generateButton, !canGenerate && styles.buttonDisabled]}
          onPress={handleGenerate}
          disabled={!canGenerate}
          activeOpacity={0.8}
        >
          <Sparkle size={ms(18)} color={canGenerate ? '#FFFFFF' : colors.gray} weight="fill" />
          <Text style={[styles.generateButtonText, !canGenerate && styles.buttonTextDisabled]}>
            Generate
          </Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.generateButton}
          onPress={handleBuyCredits}
          activeOpacity={0.8}
        >
          <Text style={styles.generateButtonText}>Buy Credits</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.limitText}>{limitText}</Text>
    </>
  );

  const renderGeneratingState = () => (
    <View style={styles.generatingContainer}>
      {Array.from({ length: SKELETON_ROW_COUNT }).map((_, i) => (
        <SkeletonRow key={i} index={i} colors={colors} styles={styles} />
      ))}
      <Text style={styles.analyzingText}>Analyzing your notes...</Text>
    </View>
  );

  const renderReviewState = () => (
    <>
      {/* Select all toggle */}
      <View style={styles.selectAllRow}>
        <TouchableOpacity onPress={handleToggleAll}>
          <Text style={styles.selectAllText}>
            {allSelected ? 'Deselect All' : 'Select All'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Card list */}
      <ScrollView
        style={styles.reviewScroll}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {cards.map((card, index) => (
          <ReviewCardRow
            key={index}
            card={card}
            index={index}
            colors={colors}
            styles={styles}
            onToggle={handleToggleCard}
            onExpand={handleExpandCard}
            onEditFront={handleEditFront}
            onEditBack={handleEditBack}
          />
        ))}
      </ScrollView>

      {/* Save button */}
      <TouchableOpacity
        style={[styles.generateButton, selectedCount === 0 && styles.buttonDisabled]}
        onPress={handleSave}
        disabled={selectedCount === 0 || saving}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.generateButtonText,
            selectedCount === 0 && styles.buttonTextDisabled,
          ]}
        >
          {saving ? 'Saving...' : `Add Selected (${selectedCount})`}
        </Text>
      </TouchableOpacity>

      <Text style={styles.limitText}>{limitText}</Text>
    </>
  );

  return (
    <BottomSheet visible={visible} onClose={handleClose} dismissable={modalState === 'idle'}>
      <KeyboardAvoidingView behavior="padding" style={styles.kavContainer}>
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          {/* Title */}
          <Text style={styles.title}>Generate with AI</Text>

          {/* Error message */}
          {errorMessage && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              {modalState === 'idle' && (
                <TouchableOpacity onPress={handleRetry}>
                  <Text style={styles.retryText}>Try Again</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* State-based content */}
          {modalState === 'idle' && renderIdleState()}
          {modalState === 'generating' && renderGeneratingState()}
          {modalState === 'review' && renderReviewState()}
        </ScrollView>
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

// ── Skeleton Row (stagger animated) ──────────────────────────────────────────

function SkeletonRow({
  index,
  colors,
  styles,
}: {
  index: number;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withDelay(
      index * STAGGER_DELAY,
      withTiming(1, { duration: 300, easing: EASE_OUT }),
    );
  }, [index, opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[styles.skeletonRow, animStyle]}>
      <SkeletonBox width={ms(22, 0.3)} height={ms(22, 0.3)} borderRadius={ms(6, 0.3)} />
      <SkeletonBox width="70%" height={ms(15)} borderRadius={4} style={{ marginLeft: Spacing.sm }} />
    </Animated.View>
  );
}

// ── Review Card Row ──────────────────────────────────────────────────────────

const ReviewCardRow = React.memo(function ReviewCardRow({
  card,
  index,
  colors,
  styles,
  onToggle,
  onExpand,
  onEditFront,
  onEditBack,
}: {
  card: ReviewCard;
  index: number;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
  onToggle: (i: number) => void;
  onExpand: (i: number) => void;
  onEditFront: (i: number, v: string) => void;
  onEditBack: (i: number, v: string) => void;
}) {
  return (
    <Animated.View
      entering={FadeIn.delay(index * STAGGER_DELAY).duration(300).easing(EASE_OUT)}
      style={styles.reviewCard}
    >
      {/* Header row: checkbox + front text */}
      <View style={styles.reviewCardHeader}>
        <TouchableOpacity
          onPress={() => onToggle(index)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.checkboxHit}
        >
          <View style={[styles.checkbox, card.selected && styles.checkboxChecked]}>
            {card.selected && (
              <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                <Path
                  d="M2 6L5 9L10 3"
                  stroke="#fff"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.reviewCardTextArea}
          onPress={() => onExpand(index)}
          activeOpacity={0.7}
        >
          <Text style={styles.reviewFrontText} numberOfLines={card.expanded ? undefined : 2}>
            {card.editedFront}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Expanded detail */}
      {card.expanded && (
        <View style={styles.expandedArea}>
          <Text style={styles.editLabel}>FRONT</Text>
          <TextInput
            style={styles.editInput}
            value={card.editedFront}
            onChangeText={(v) => onEditFront(index, v)}
            multiline
            textAlignVertical="top"
          />
          <Text style={[styles.editLabel, { marginTop: Spacing.sm }]}>BACK</Text>
          <TextInput
            style={styles.editInput}
            value={card.editedBack}
            onChangeText={(v) => onEditBack(index, v)}
            multiline
            textAlignVertical="top"
          />
        </View>
      )}
    </Animated.View>
  );
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    kavContainer: {
      maxHeight: sh(600),
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },

    // ── Tab switcher ───────────────────────────────────────────────────────
    tabRow: {
      flexDirection: 'row',
      gap: sw(8),
      marginBottom: Spacing.md,
    },
    tabPill: {
      paddingHorizontal: sw(16),
      paddingVertical: sh(8),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
    },
    tabPillActive: {
      backgroundColor: colors.purple,
    },
    tabPillText: {
      ...Typography.caption,
      color: colors.primaryText,
    },
    tabPillTextActive: {
      color: '#FFFFFF',
    },

    // ── Text input ─────────────────────────────────────────────────────────
    textInputWrapper: {
      marginBottom: Spacing.md,
    },
    textInput: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      minHeight: sh(140),
      maxHeight: sh(200),
    },
    charCount: {
      ...Typography.captionSmall,
      color: colors.gray,
      textAlign: 'right',
      marginTop: Spacing.xs,
    },

    // ── PDF picker ─────────────────────────────────────────────────────────
    pdfRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(10),
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.md,
    },
    pdfText: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },

    // ── Buttons ────────────────────────────────────────────────────────────
    generateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: sw(6),
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingVertical: sh(12),
      marginTop: Spacing.sm,
    },
    generateButtonText: {
      ...Typography.bodyLead,
      fontFamily: FontFamily.semiBold,
      color: '#FFFFFF',
    },
    buttonDisabled: {
      backgroundColor: colors.card2,
    },
    buttonTextDisabled: {
      color: colors.gray,
    },
    limitText: {
      ...Typography.captionSmall,
      color: colors.gray,
      textAlign: 'center',
      marginTop: Spacing.sm,
    },

    // ── Generating state ───────────────────────────────────────────────────
    generatingContainer: {
      paddingVertical: Spacing.md,
    },
    skeletonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: sh(10),
    },
    analyzingText: {
      ...Typography.body,
      color: colors.purple,
      textAlign: 'center',
      marginTop: Spacing.lg,
    },

    // ── Review state ───────────────────────────────────────────────────────
    selectAllRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginBottom: Spacing.sm,
    },
    selectAllText: {
      ...Typography.caption,
      color: colors.purple,
    },
    reviewScroll: {
      maxHeight: sh(360),
    },
    reviewCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      marginBottom: sh(8),
      padding: Spacing.smd,
    },
    reviewCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    checkboxHit: {
      marginRight: Spacing.sm,
    },
    checkbox: {
      width: ms(22, 0.3),
      height: ms(22, 0.3),
      borderRadius: ms(6, 0.3),
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.green,
      borderColor: colors.green,
    },
    reviewCardTextArea: {
      flex: 1,
    },
    reviewFrontText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },

    // ── Expanded edit area ─────────────────────────────────────────────────
    expandedArea: {
      marginTop: Spacing.sm,
      paddingLeft: ms(22, 0.3) + Spacing.sm, // align with text, past checkbox
    },
    editLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
    },
    editInput: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.sm,
      padding: Spacing.sm,
      minHeight: sh(48),
    },

    // ── Error ──────────────────────────────────────────────────────────────
    errorContainer: {
      marginBottom: Spacing.md,
    },
    errorText: {
      ...Typography.bodySmall,
      color: colors.red,
    },
    retryText: {
      ...Typography.caption,
      color: colors.accent,
      marginTop: Spacing.xs,
    },
  });
