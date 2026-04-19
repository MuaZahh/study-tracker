import React, { useMemo } from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import type { MatchTile as MatchTileType } from '@/src/lib/matchEngine';

export type TileState = 'default' | 'selected' | 'correct' | 'wrong' | 'matched';

interface MatchTileProps {
  tile: MatchTileType;
  state: TileState;
  onPress: () => void;
}

function dynamicFont(length: number) {
  if (length <= 15) return { fontSize: ms(15, 0.3), lineHeight: ms(21, 0.3) };
  if (length <= 30) return { fontSize: ms(13, 0.3), lineHeight: ms(18, 0.3) };
  if (length <= 50) return { fontSize: ms(12, 0.3), lineHeight: ms(17, 0.3) };
  if (length <= 80) return { fontSize: ms(11, 0.3), lineHeight: ms(15, 0.3) };
  return { fontSize: ms(11, 0.3), lineHeight: ms(14, 0.3) };
}

export const MatchTile = React.memo(function MatchTile({ tile, state, onPress }: MatchTileProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isMatched = state === 'matched';

  const tileStyle = [
    styles.tile,
    state === 'selected' && { backgroundColor: colors.accentDim, borderColor: colors.accent, borderWidth: 2 },
    state === 'correct' && { backgroundColor: colors.greenDim, borderColor: colors.green, borderWidth: 2 },
    state === 'wrong' && { backgroundColor: colors.redDim, borderColor: colors.red, borderWidth: 2 },
    isMatched && styles.matched,
  ];

  const font = dynamicFont(tile.text.length);

  return (
    <TouchableOpacity
      style={tileStyle}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={isMatched}
    >
      <Text style={[styles.text, font]} numberOfLines={4} maxFontSizeMultiplier={1.2}>
        {tile.text}
      </Text>
    </TouchableOpacity>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: ms(10),
      paddingVertical: ms(10),
      borderWidth: 2,
      borderColor: 'transparent',
    },
    text: {
      fontFamily: FontFamily.medium,
      color: colors.primaryText,
      textAlign: 'center',
    },
    matched: {
      opacity: 0,
    },
  });
