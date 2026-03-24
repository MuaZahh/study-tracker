// src/components/study/StudyOptionsSheet.tsx
import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Shuffle, ArrowCounterClockwise } from 'phosphor-react-native';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

type CardOrientation = 'front' | 'back';

interface StudyOptionsSheetProps {
  visible: boolean;
  onClose: () => void;
  shuffled: boolean;
  onToggleShuffle: () => void;
  cardOrientation?: CardOrientation;
  onChangeOrientation?: (orientation: CardOrientation) => void;
  onRestart: () => void;
  restartLabel?: string;
}

export function StudyOptionsSheet({
  visible,
  onClose,
  shuffled,
  onToggleShuffle,
  cardOrientation,
  onChangeOrientation,
  onRestart,
  restartLabel = 'Restart Flashcards',
}: StudyOptionsSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const showOrientation = cardOrientation !== undefined && onChangeOrientation !== undefined;

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Options</Text>

      {/* Shuffle toggle */}
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.iconButton, shuffled && { backgroundColor: colors.accentDim }]}
          onPress={onToggleShuffle}
          activeOpacity={0.7}
        >
          <Shuffle
            size={ms(22)}
            color={shuffled ? colors.accent : colors.secondaryText}
            weight={shuffled ? 'fill' : 'regular'}
          />
        </TouchableOpacity>
        <Text style={styles.rowLabel}>Shuffle</Text>
      </View>

      {/* Card Orientation — only for modes that support it */}
      {showOrientation && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>CARD ORIENTATION</Text>
          <Text style={styles.sectionHint}>Which side shows first</Text>
          <View style={styles.segmentedControl}>
            <TouchableOpacity
              style={[styles.segment, cardOrientation === 'front' && styles.segmentActive]}
              onPress={() => onChangeOrientation!('front')}
              activeOpacity={0.7}
            >
              <Text style={[styles.segmentText, cardOrientation === 'front' && styles.segmentTextActive]}>
                Front
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segment, cardOrientation === 'back' && styles.segmentActive]}
              onPress={() => onChangeOrientation!('back')}
              activeOpacity={0.7}
            >
              <Text style={[styles.segmentText, cardOrientation === 'back' && styles.segmentTextActive]}>
                Back
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Restart */}
      <TouchableOpacity style={styles.restartRow} onPress={onRestart} activeOpacity={0.7}>
        <ArrowCounterClockwise size={ms(18)} color={colors.orange} />
        <Text style={styles.restartText}>{restartLabel}</Text>
      </TouchableOpacity>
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
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.lg,
    },
    iconButton: {
      width: ms(44),
      height: ms(44),
      borderRadius: ms(22),
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },
    section: {
      marginBottom: Spacing.lg,
    },
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },
    sectionHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: Spacing.smd,
    },
    segmentedControl: {
      flexDirection: 'row',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      padding: 3,
    },
    segment: {
      flex: 1,
      paddingVertical: Spacing.sm,
      alignItems: 'center',
      borderRadius: BorderRadius.sm,
    },
    segmentActive: {
      backgroundColor: colors.accent,
    },
    segmentText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    segmentTextActive: {
      color: colors.accentText,
      fontFamily: FontFamily.semiBold,
    },
    restartRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    restartText: {
      ...Typography.body,
      color: colors.orange,
      fontFamily: FontFamily.semiBold,
    },
  });
