import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Camera, X, ImageSquare } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sh, ms } from '@/src/constants/responsive';
import { Flashcard } from '@/src/types/database';
import { pickImage, uploadFlashcardImage, deleteFlashcardImage } from '@/src/services/imageUploadService';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import * as db from '@/src/services/supabaseService';

const MAX_CHARS = 200;

interface AddFlashcardModalProps {
  visible: boolean;
  editingFlashcard: Flashcard | null;
  onSubmit: (front: string, back: string) => Promise<Flashcard>;
  /** Called after text + image saves are all complete, with the final flashcard (including image URLs). */
  onSaved?: (flashcard: Flashcard) => void;
  onClose: () => void;
}

export function AddFlashcardModal({ visible, editingFlashcard, onSubmit, onSaved, onClose }: AddFlashcardModalProps) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [frontImageUri, setFrontImageUri] = useState<string | null>(null);
  const [backImageUri, setBackImageUri] = useState<string | null>(null);
  const [frontImageChanged, setFrontImageChanged] = useState(false);
  const [backImageChanged, setBackImageChanged] = useState(false);
  const [saving, setSaving] = useState(false);

  const isEditing = editingFlashcard !== null;
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { user } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const frontInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) {
      setFront(editingFlashcard?.front ?? '');
      setBack(editingFlashcard?.back ?? '');
      setFrontImageUri(editingFlashcard?.front_image_url ?? null);
      setBackImageUri(editingFlashcard?.back_image_url ?? null);
      setFrontImageChanged(false);
      setBackImageChanged(false);
    }
  }, [visible, editingFlashcard]);

  // Defer autofocus until the BottomSheet finishes animating in (350ms open duration).
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => frontInputRef.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, [visible]);

  const canSubmit = front.trim().length > 0 && back.trim().length > 0;

  const handlePickImage = useCallback((side: 'front' | 'back') => {
    alert('Add Image', undefined, [
      {
        text: 'Take Photo',
        icon: Camera,
        onPress: async () => {
          const picked = await pickImage('camera');
          if (picked) {
            if (side === 'front') {
              setFrontImageUri(picked.uri);
              setFrontImageChanged(true);
            } else {
              setBackImageUri(picked.uri);
              setBackImageChanged(true);
            }
          }
        },
      },
      {
        text: 'Choose from Library',
        icon: ImageSquare,
        onPress: async () => {
          const picked = await pickImage('library');
          if (picked) {
            if (side === 'front') {
              setFrontImageUri(picked.uri);
              setFrontImageChanged(true);
            } else {
              setBackImageUri(picked.uri);
              setBackImageChanged(true);
            }
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [alert]);

  const handleRemoveImage = useCallback((side: 'front' | 'back') => {
    if (side === 'front') {
      setFrontImageUri(null);
      setFrontImageChanged(true);
    } else {
      setBackImageUri(null);
      setBackImageChanged(true);
    }
  }, []);

  const handleClose = useCallback(() => {
    setFront('');
    setBack('');
    setFrontImageUri(null);
    setBackImageUri(null);
    setFrontImageChanged(false);
    setBackImageChanged(false);
    onClose();
  }, [onClose]);

  const handleSubmit = useDebouncePress(useCallback(async () => {
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    if (!trimmedFront || !trimmedBack) return;

    const userId = user?.id;
    if (!userId) {
      alert('Error', 'You must be signed in to save flashcards');
      return;
    }

    setSaving(true);
    try {
      let flashcard = await onSubmit(trimmedFront, trimmedBack);

      // Track image URL updates to build the final flashcard state
      let updatedFrontImageUrl = flashcard.front_image_url;
      let updatedBackImageUrl = flashcard.back_image_url;

      // Handle front image upload/delete
      if (frontImageChanged) {
        if (frontImageUri) {
          const url = await uploadFlashcardImage(userId, flashcard.id, 'front', frontImageUri);
          await db.updateFlashcard(flashcard.id, { front_image_url: url });
          updatedFrontImageUrl = url;
        } else {
          await deleteFlashcardImage(userId, flashcard.id, 'front');
          await db.updateFlashcard(flashcard.id, { front_image_url: null });
          updatedFrontImageUrl = null;
        }
      }

      // Handle back image upload/delete
      if (backImageChanged) {
        if (backImageUri) {
          const url = await uploadFlashcardImage(userId, flashcard.id, 'back', backImageUri);
          await db.updateFlashcard(flashcard.id, { back_image_url: url });
          updatedBackImageUrl = url;
        } else {
          await deleteFlashcardImage(userId, flashcard.id, 'back');
          await db.updateFlashcard(flashcard.id, { back_image_url: null });
          updatedBackImageUrl = null;
        }
      }

      // Build final flashcard with image URLs for the parent's local state
      const finalFlashcard: Flashcard = {
        ...flashcard,
        front_image_url: updatedFrontImageUrl,
        back_image_url: updatedBackImageUrl,
      };

      // Notify parent with the complete flashcard (including image URLs)
      onSaved?.(finalFlashcard);

      // Now safe to close — all work is done
      setSaving(false);
      handleClose();
      return;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save flashcard';
      alert('Error', message);
    } finally {
      setSaving(false);
    }
  }, [front, back, frontImageUri, backImageUri, frontImageChanged, backImageChanged, onSubmit, onSaved, user, alert, handleClose]));

  const renderImageSection = (side: 'front' | 'back') => {
    const uri = side === 'front' ? frontImageUri : backImageUri;

    if (!uri) {
      return (
        <TouchableOpacity
          style={styles.addImageRow}
          activeOpacity={0.7}
          onPress={() => handlePickImage(side)}
        >
          <Camera size={ms(18)} color={colors.secondaryText} />
          <Text style={styles.addImageText}>Add Image</Text>
        </TouchableOpacity>
      );
    }

    return (
      <View style={styles.imageContainer}>
        <Image
          source={{ uri }}
          style={styles.imagePreview}
          resizeMode="contain"
        />
        <TouchableOpacity
          style={styles.imageRemoveBtn}
          activeOpacity={0.7}
          onPress={() => handleRemoveImage(side)}
        >
          <X size={ms(14)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
      </View>
    );
  };

  const footerNode = (
    <TouchableOpacity
      style={[styles.submitButton, (!canSubmit || saving) && styles.submitButtonDisabled]}
      onPress={handleSubmit}
      activeOpacity={0.8}
      disabled={!canSubmit || saving}
    >
      {saving ? (
        <ActivityIndicator color={colors.accentText} size="small" />
      ) : (
        <Text style={styles.submitButtonText}>
          {isEditing ? 'Save Changes' : 'Save Flashcard'}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <BottomSheet visible={visible} onClose={handleClose} footer={footerNode}>
      <KeyboardAwareScrollView
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bottomOffset={20}
        >
          {/* Title */}
          <Text style={styles.title}>
            {isEditing ? 'Edit Flashcard' : 'Add Flashcard'}
          </Text>

          {/* Front input area */}
          <Text style={styles.overlineLabel}>FRONT</Text>
          <TextInput
            ref={frontInputRef}
            style={[styles.input, styles.inputMultiline]}
            placeholder="Type the question or term..."
            placeholderTextColor={colors.secondaryText}
            value={front}
            onChangeText={setFront}
            maxLength={MAX_CHARS}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{front.length} / {MAX_CHARS}</Text>
          {renderImageSection('front')}

          {/* Divider */}
          <View style={styles.divider} />

          {/* Back input area */}
          <Text style={styles.overlineLabel}>BACK</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            placeholder="Type the answer or definition..."
            placeholderTextColor={colors.secondaryText}
            value={back}
            onChangeText={setBack}
            maxLength={MAX_CHARS}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{back.length} / {MAX_CHARS}</Text>
          {renderImageSection('back')}

        </KeyboardAwareScrollView>
    </BottomSheet>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    overlineLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
    },
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.track,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      minHeight: ms(80, 0.2),
    },
    inputMultiline: {
      maxHeight: ms(120, 0.3),
    },
    charCount: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: 4,
      marginBottom: Spacing.sm,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: Spacing.sm,
    },
    addImageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.sm,
    },
    addImageText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    imageContainer: {
      marginTop: Spacing.xs,
      marginBottom: Spacing.sm,
    },
    imagePreview: {
      width: '100%',
      height: 100,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.card2,
    },
    imageRemoveBtn: {
      position: 'absolute',
      top: Spacing.xs,
      right: Spacing.xs,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.overlayDim,
      alignItems: 'center',
      justifyContent: 'center',
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.sm,
    },
    submitButtonDisabled: {
      opacity: 0.4,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
