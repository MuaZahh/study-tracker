import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Sparkle, X } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, ThemeColors, Spacing, BorderRadius } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';

// ── Props ────────────────────────────────────────────────────────────────────

interface RecallPlusBannerProps {
  onPress: () => void;
  onDismiss: () => void;
}

// ── Component ────────────────────────────────────────────────────────────────

export const RecallPlusBanner = React.memo(function RecallPlusBanner({ onPress, onDismiss }: RecallPlusBannerProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.banner}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={styles.row}>
        <Sparkle size={ms(18, 0.3)} color={colors.purple} weight="fill" />
        <Text style={styles.label} numberOfLines={1}>
          Get more AI generations with Recall+
        </Text>
        <TouchableOpacity
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          onPress={onDismiss}
        >
          <X size={ms(18, 0.3)} color={colors.secondaryText} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      backgroundColor: colors.purpleDim,
      borderRadius: BorderRadius.lg,
      padding: sw(Spacing.md),
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    label: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },
  });
