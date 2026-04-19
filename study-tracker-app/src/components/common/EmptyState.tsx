import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { IconProps } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, SCREEN_WIDTH } from '@/src/constants/responsive';

interface EmptyStateProps {
  icon: React.ComponentType<IconProps>;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
}

export function EmptyState({ icon: Icon, title, subtitle, ctaLabel, onCtaPress }: EmptyStateProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        <Icon size={ms(32)} color={colors.accent} weight="duotone" />
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {ctaLabel && onCtaPress && (
        <TouchableOpacity style={styles.ctaButton} onPress={onCtaPress} activeOpacity={0.7}>
          <Text style={styles.ctaText}>{ctaLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.xxl,
      paddingHorizontal: Spacing.lg,
    },
    iconCircle: {
      width: ms(64),
      height: ms(64),
      borderRadius: 9999,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.xs,
    },
    subtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      maxWidth: Math.min(280, SCREEN_WIDTH * 0.75),
    },
    ctaButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.lg,
      marginTop: Spacing.md,
    },
    ctaText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
