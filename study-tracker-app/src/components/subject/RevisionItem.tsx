import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CheckCircle, Circle } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';

interface RevisionItemProps {
  chapterName: string;
  cycle: string;
  completed: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export const RevisionItem = React.memo(function RevisionItem({ chapterName, cycle, completed, disabled, onToggle }: RevisionItemProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.card, disabled && styles.cardDisabled]}>
      <View style={styles.info}>
        <Text style={styles.chapterName}>{chapterName}</Text>
        <Text style={styles.cycle}>{cycle} revision</Text>
      </View>
      {disabled ? (
        <Circle size={28} color={colors.border} />
      ) : (
        <TouchableOpacity onPress={onToggle} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          {completed ? (
            <CheckCircle size={28} color={colors.successGreen} />
          ) : (
            <Circle size={28} color={colors.secondaryText} />
          )}
        </TouchableOpacity>
      )}
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.sm,
      ...Shadows.card,
    },
    cardDisabled: {
      opacity: 0.5,
    },
    info: {
      flex: 1,
    },
    chapterName: {
      ...Typography.bodyBold,
      color: colors.primaryText,
    },
    cycle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
  });
