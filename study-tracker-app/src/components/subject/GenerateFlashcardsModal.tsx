import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  withSequence,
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
import { sw, sh, ms, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

// ── Constants ────────────────────────────────────────────────────────────────

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const STAGGER_DELAY = 50;
const SKELETON_ROW_COUNT = 6;
// Matches MAX_TEXT_LENGTH in supabase/functions/generate-flashcards/index.ts
// Keep these in sync — mismatch = confusing "too long" / "too short" swaps.
const MAX_TEXT_LENGTH = 50_000;
// Start warning the user as they approach the cap so it's not a surprise.
const TEXT_WARN_THRESHOLD = Math.floor(MAX_TEXT_LENGTH * 0.9);

// Sequential messages reflecting actual AI pipeline steps
const LOADING_MESSAGES = [
  'Reading your notes...',
  'Identifying key concepts...',
  'Extracting important details...',
  'Generating questions...',
  'Creating answer choices...',
  'Polishing your flashcards...',
  'Almost ready...',
] as const;

const PDF_LOADING_MESSAGES: readonly string[] = [
  'Reading your PDF...',
  'Extracting text from pages...',
  'Identifying key concepts...',
  'Generating questions...',
  'Creating answer choices...',
  'Polishing your flashcards...',
  'Almost ready...',
];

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
  const { isPro, canGenerate: hasCredits, refreshCredits } = useSubscription();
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
  const textLength = textContent.length;
  const textOverLimit = textLength > MAX_TEXT_LENGTH;
  const textNearLimit = textLength >= TEXT_WARN_THRESHOLD && !textOverLimit;
  const hasContent =
    inputTab === 'text'
      ? textContent.trim().length > 0 && !textOverLimit
      : pdfFile !== null;
  const canGenerate = hasContent && (isPro || hasCredits);
  const selectedCount = cards.filter((c) => c.selected).length;
  const allSelected = cards.length > 0 && cards.every((c) => c.selected);

  // Expected/informational errors (credit limits, content issues) use a softer colour;
  // unexpected failures (network, service errors) use red.
  const isInfoError = (msg: string) =>
    msg.includes("free generations") ||
    msg.includes("generation limit") ||
    msg.includes("Please provide more content") ||
    msg.includes("couldn't generate flashcards") ||
    msg.includes("internet connection") ||
    msg.includes("Please wait") ||
    // PDF-specific informational errors (user can fix these themselves)
    msg.includes("scanned images") ||
    msg.includes("password-protected") ||
    msg.includes("looks empty") ||
    msg.includes("doesn't look like a PDF") ||
    msg.includes("still downloading") ||
    msg.includes("Text is too long") ||
    msg.includes("Maximum is") ||
    // Service-layer informational errors (timeout, session expiry)
    msg.includes("took too long") ||
    msg.includes("session expired") ||
    msg.includes("Session expired") ||
    msg.includes("close this screen and sign in again");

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

  const handleGenerate = useDebouncePress(useCallback(async () => {
    // Client-side guard: match the Edge Function's text cap so the user sees
    // an accurate message instead of a generic 400 falling through to
    // "Something went wrong" in aiService.ts.
    if (inputTab === 'text' && textContent.length > MAX_TEXT_LENGTH) {
      setErrorMessage(
        `Text is too long — max ${MAX_TEXT_LENGTH.toLocaleString()} characters. Try trimming or splitting into smaller chunks.`,
      );
      return;
    }
    if (__DEV__) console.log('[AI Generate] Starting generation...', { type: inputTab, subjectName, chapterName, textLength: textContent.length, hasPdf: !!pdfFile });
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

      if (__DEV__) console.log('[AI Generate] Received', generated.length, 'cards');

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
      // aiService.ts already maps all errors to user-friendly messages
      let msg = err instanceof Error ? err.message : 'AI generation failed. Please try again.';
      // Pro subscribers can hit this if the webhook hasn't synced is_pro to the DB yet.
      // Remap the free-tier message to the correct pro cap message.
      if (isPro && msg.includes('free generations')) {
        msg = "You've reached your monthly generation limit (40/month). Purchase credit packs for additional generations.";
      }
      if (__DEV__) console.warn('[AI Generate]', msg);
      setErrorMessage(msg);
      setModalState('idle');
    }
  }, [inputTab, textContent, pdfFile, subjectName, chapterName, refreshCredits, isPro]));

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

  const handleSave = useDebouncePress(useCallback(async () => {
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
        ...(c.distractors?.length === 3 ? { distractors: c.distractors } : {}),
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
  }, [cards, chapterId, subjectId, onComplete, onClose]));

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

  // Credit costs: flashcards = 1 credit, insights = 2 credits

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
            style={[
              styles.textInput,
              textOverLimit && styles.textInputOverLimit,
            ]}
            placeholder="Paste your notes, lecture text, or textbook content..."
            placeholderTextColor={colors.secondaryText}
            value={textContent}
            onChangeText={setTextContent}
            multiline
            textAlignVertical="top"
            // Hard stop at the Edge Function cap so typing past it is blocked.
            maxLength={MAX_TEXT_LENGTH}
            testID="flashcards.input.text"
          />
          <Text
            style={[
              styles.charCount,
              textNearLimit && styles.charCountWarn,
              textOverLimit && styles.charCountError,
            ]}
            testID="flashcards.text.charCounter"
          >
            {textLength.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}
          </Text>
        </View>
      )}

      {/* PDF picker */}
      {inputTab === 'pdf' && (
        <TouchableOpacity style={styles.pdfRow} onPress={handlePickPdf} activeOpacity={0.7}>
          <FilePdf size={ms(24)} color={colors.secondaryText} />
          <Text style={styles.pdfText} numberOfLines={1}>
            {pdfFile ? `${pdfFile.name} (${formatFileSize(pdfFile.size)})` : 'Tap to choose a PDF'}
          </Text>
        </TouchableOpacity>
      )}
    </>
  );

  const renderGeneratingState = () => (
    <GeneratingState inputTab={inputTab} styles={styles} />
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
        overScrollMode="never"
      >
        {cards.map((card, index) => (
          <ReviewCardRow
            key={index}
            card={card}
            index={index}
            styles={styles}
            onToggle={handleToggleCard}
            onExpand={handleExpandCard}
            onEditFront={handleEditFront}
            onEditBack={handleEditBack}
          />
        ))}
      </ScrollView>
    </>
  );

  // Dynamic footer CTA based on modal state
  let footerNode: React.ReactNode = null;
  if (modalState === 'idle') {
    footerNode = (isPro || hasCredits) ? (
      <TouchableOpacity
        style={[styles.generateButton, !canGenerate && styles.buttonDisabled]}
        onPress={handleGenerate}
        disabled={!canGenerate}
        activeOpacity={0.8}
      >
        <Text style={styles.generateButtonText}>
          {isPro ? 'Generate with AI' : 'Generate with AI (1 credit)'}
        </Text>
      </TouchableOpacity>
    ) : (
      <TouchableOpacity
        style={[styles.generateButton, { marginTop: Spacing.sm }]}
        onPress={handleBuyCredits}
        activeOpacity={0.8}
      >
        <Text style={styles.generateButtonText}>Get More Credits</Text>
      </TouchableOpacity>
    );
  } else if (modalState === 'review') {
    footerNode = (
      <TouchableOpacity
        style={[styles.generateButton, selectedCount === 0 && styles.buttonDisabled]}
        onPress={handleSave}
        disabled={selectedCount === 0 || saving}
        activeOpacity={0.8}
      >
        <Text style={styles.generateButtonText}>
          {saving ? 'Saving...' : `Add Selected (${selectedCount})`}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      dismissable={modalState === 'idle'}
      footer={footerNode}
    >
      <KeyboardAwareScrollView
          style={styles.kavContainer}
          bounces={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bottomOffset={20}
        >
          {/* Title */}
          <Text style={styles.title}>Generate with AI</Text>

          {/* Error message */}
          {errorMessage && (
            <View style={styles.errorContainer}>
              <Text
                style={[
                  styles.errorText,
                  isInfoError(errorMessage) && styles.infoText,
                ]}
              >
                {errorMessage}
              </Text>
              {modalState === 'idle' && !isInfoError(errorMessage) && (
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
        </KeyboardAwareScrollView>
    </BottomSheet>
  );
}

// ── Skeleton Row (stagger animated) ──────────────────────────────────────────

function SkeletonRow({
  index,
  styles,
}: {
  index: number;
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

// ── Generating State (rotating messages + sparkle) ───────────────────────────

function GeneratingState({
  inputTab,
  styles,
}: {
  inputTab: InputTab;
  styles: ReturnType<typeof createStyles>;
}) {
  const messages = inputTab === 'pdf' ? PDF_LOADING_MESSAGES : LOADING_MESSAGES;
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % messages.length);
    }, 2500);
    return () => clearInterval(id);
  }, [messages.length]);

  const sparkleOpacity = useSharedValue(0.3);
  useEffect(() => {
    sparkleOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 800 }),
        withTiming(0.3, { duration: 800 }),
      ),
      -1,
      false,
    );
  }, [sparkleOpacity]);
  const sparkleStyle = useAnimatedStyle(() => ({ opacity: sparkleOpacity.value }));

  return (
    <View style={styles.generatingContainer}>
      {Array.from({ length: SKELETON_ROW_COUNT }).map((_, i) => (
        <SkeletonRow key={i} index={i} styles={styles} />
      ))}
      <View style={styles.analyzingRow}>
        <Animated.View style={sparkleStyle}>
          <Sparkle size={ms(16)} color="#8B5CF6" weight="fill" />
        </Animated.View>
        <Text style={styles.analyzingText} numberOfLines={1}>{messages[msgIndex]}</Text>
      </View>
    </View>
  );
}

// ── Review Card Row ──────────────────────────────────────────────────────────

const ReviewCardRow = React.memo(function ReviewCardRow({
  card,
  index,
  styles,
  onToggle,
  onExpand,
  onEditFront,
  onEditBack,
}: {
  card: ReviewCard;
  index: number;
  styles: ReturnType<typeof createStyles>;
  onToggle: (i: number) => void;
  onExpand: (i: number) => void;
  onEditFront: (i: number, v: string) => void;
  onEditBack: (i: number, v: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <Animated.View
      entering={FadeIn.delay(index * STAGGER_DELAY).duration(300).easing(EASE_OUT)}
      style={styles.reviewCard}
    >
      {/* Header row: checkbox + front text */}
      <View style={styles.reviewCardHeader}>
        <TouchableOpacity
          onPress={() => onToggle(index)}
          hitSlop={{ top: 11, bottom: 11, left: 11, right: 11 }}
          style={styles.checkboxHit}
        >
          <View style={[styles.checkbox, card.selected && styles.checkboxChecked]}>
            {card.selected && (
              <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                <Path
                  d="M2 6L5 9L10 3"
                  stroke={colors.primaryText}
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
            maxLength={200}
          />
          <Text style={[styles.editLabel, { marginTop: Spacing.sm }]}>BACK</Text>
          <TextInput
            style={styles.editInput}
            value={card.editedBack}
            onChangeText={(v) => onEditBack(index, v)}
            multiline
            textAlignVertical="top"
            maxLength={200}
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

const MODAL_MAX_HEIGHT = Math.min(sh(600), SCREEN_HEIGHT * 0.8);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    kavContainer: {
      maxHeight: MODAL_MAX_HEIGHT,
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
      borderWidth: 1,
      borderColor: colors.track,
      padding: Spacing.md,
      minHeight: sh(140),
      maxHeight: Math.min(sh(200), SCREEN_HEIGHT * 0.8),
    },
    charCount: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: Spacing.xs,
    },
    // Approaching the cap: warn before they hit the wall.
    charCountWarn: {
      color: colors.orange,
    },
    // Past the cap: hard stop, matches the Edge Function rejection.
    charCountError: {
      color: colors.red,
    },
    textInputOverLimit: {
      borderColor: colors.red,
    },

    // ── PDF picker ─────────────────────────────────────────────────────────
    pdfRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(10),
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.track,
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
      paddingVertical: Spacing.md,
      marginTop: Spacing.sm,
    },
    generateButtonText: {
      ...Typography.button,
      color: '#FFFFFF',
    },
    buttonDisabled: {
      opacity: 0.4,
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
    analyzingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: sw(6),
      marginTop: Spacing.lg,
    },
    analyzingText: {
      ...Typography.body,
      color: colors.purple,
      textAlign: 'center',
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
      maxHeight: Math.min(sh(360), SCREEN_HEIGHT * 0.8),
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
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: Spacing.sm,
      minHeight: sh(48),
    },

    // ── Error / Info ───────────────────────────────────────────────────────
    errorContainer: {
      marginBottom: Spacing.md,
    },
    errorText: {
      ...Typography.bodySmall,
      color: colors.red,
    },
    // Informational messages (credit limits, content too short) use a softer tone
    infoText: {
      color: colors.orange,
    },
    retryText: {
      ...Typography.caption,
      color: colors.accent,
      marginTop: Spacing.xs,
    },
  });
