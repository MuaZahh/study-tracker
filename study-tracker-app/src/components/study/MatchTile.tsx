import React, { useMemo } from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import type { MatchTile as MatchTileType } from '@/src/lib/matchEngine';

export type TileState = 'default' | 'selected' | 'correct' | 'wrong' | 'matched';

interface MatchTileProps {
  tile: MatchTileType;
  state: TileState;
  onPress: () => void;
}

export function MatchTile({ tile, state, onPress }: MatchTileProps) {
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

  return (
    <TouchableOpacity
      style={tileStyle}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={isMatched}
    >
      <Text style={styles.text} numberOfLines={3} ellipsizeMode="tail">
        {tile.text}
      </Text>
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      padding: ms(8),
      borderWidth: 2,
      borderColor: 'transparent',
    },
    text: {
      ...Typography.body,
      color: colors.primaryText,
      textAlign: 'center',
    },
    matched: {
      opacity: 0,
    },
  });
