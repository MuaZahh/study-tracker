import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';
import { PencilSimple, Trash } from 'phosphor-react-native';
import { Flashcard } from '@/src/types/database';

interface FlashcardItemProps {
  flashcard: Flashcard;
  onEdit: (f: Flashcard) => void;
  onDelete: (id: string) => void;
}

// Ring constants
const RING_SIZE = ms(36, 0.3);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_STROKE = 3;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

export const FlashcardItem = React.memo(function FlashcardItem({
  flashcard, onEdit, onDelete,
}: FlashcardItemProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Two-tone ring: green = correct proportion, red = wrong proportion
  const totalAttempts = flashcard.correct_count + flashcard.wrong_count;
  const greenPortion = totalAttempts > 0 ? flashcard.correct_count / totalAttempts : 0;
  const redPortion = totalAttempts > 0 ? flashcard.wrong_count / totalAttempts : 0;
  const greenOffset = CIRCUMFERENCE * (1 - greenPortion);
  const redOffset = CIRCUMFERENCE * (1 - redPortion);
  // Red arc starts where green arc ends
  const redRotation = -90 + (greenPortion * 360);

  const showManageSheet = () => {
    alert('Manage Flashcard', undefined, [
      { text: 'Edit Flashcard', icon: PencilSimple, onPress: () => onEdit(flashcard) },
      { text: 'Delete Flashcard', icon: Trash, style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    alert(
      'Delete Flashcard',
      'Delete this flashcard?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(flashcard.id) },
      ]
    );
  };

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onLongPress={showManageSheet}
      delayLongPress={400}
    >
      {/* Mini progress ring */}
      <View style={styles.ringContainer}>
        <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
          {/* Track (gray background) */}
          <SvgCircle
            cx={RING_CX} cy={RING_CY} r={RING_R}
            fill="none" stroke={colors.track} strokeWidth={RING_STROKE}
          />
          {/* Green arc (known) */}
          {greenPortion > 0 && (
            <SvgCircle
              cx={RING_CX} cy={RING_CY} r={RING_R}
              fill="none" stroke={colors.green} strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE} strokeDashoffset={greenOffset}
              rotation={-90} origin={`${RING_CX}, ${RING_CY}`}
            />
          )}
          {/* Red arc (unknown) */}
          {redPortion > 0 && (
            <SvgCircle
              cx={RING_CX} cy={RING_CY} r={RING_R}
              fill="none" stroke={colors.red} strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE} strokeDashoffset={redOffset}
              rotation={redRotation} origin={`${RING_CX}, ${RING_CY}`}
            />
          )}
        </Svg>
        {/* Study count inside ring */}
        <View style={styles.ringCenter}>
          <Text style={[styles.ringText, { color: flashcard.times_studied > 0 ? colors.primaryText : colors.gray }]}>
            {flashcard.times_studied > 0 ? flashcard.times_studied : '–'}
          </Text>
        </View>
      </View>

      {/* Text content */}
      <View style={styles.textContainer}>
        <Text style={styles.frontText} numberOfLines={2}>{flashcard.front}</Text>
        <Text style={styles.backText} numberOfLines={1}>{flashcard.back}</Text>
      </View>
    </TouchableOpacity>
  );
}, (prev, next) =>
  prev.flashcard.id === next.flashcard.id &&
  prev.flashcard.front === next.flashcard.front &&
  prev.flashcard.back === next.flashcard.back &&
  prev.flashcard.confidence === next.flashcard.confidence &&
  prev.flashcard.times_studied === next.flashcard.times_studied &&
  prev.flashcard.correct_count === next.flashcard.correct_count &&
  prev.flashcard.wrong_count === next.flashcard.wrong_count &&
  prev.flashcard.front_image_url === next.flashcard.front_image_url &&
  prev.flashcard.back_image_url === next.flashcard.back_image_url
);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginBottom: sh(10),
      minHeight: ms(44),
    },
    ringContainer: {
      width: RING_SIZE,
      height: RING_SIZE,
      marginRight: Spacing.smd,
    },
    ringCenter: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringText: {
      ...Typography.overline,
      fontFamily: FontFamily.semiBold,
    },
    textContainer: {
      flex: 1,
      minWidth: 0,
    },
    frontText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    backText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
  });
