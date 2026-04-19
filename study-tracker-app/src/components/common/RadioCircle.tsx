import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme } from './ThemeContext';
import { ms } from '@/src/constants/responsive';

interface RadioCircleProps {
  readonly selected: boolean;
  /** Outer diameter in pixels (default: 20) */
  readonly size?: number;
  /** Accessible label for screen readers */
  readonly accessibilityLabel?: string;
}

/**
 * Circle radio indicator with inner dot.
 * Used for single-select contexts like timezone picker.
 */
function RadioCircleComponent({
  selected,
  size = 20,
  accessibilityLabel,
}: RadioCircleProps) {
  const { colors } = useTheme();
  const s = ms(size);
  const dotSize = Math.round(s * 0.5);

  return (
    <View
      accessible
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (selected ? 'Selected' : 'Not selected')}
      style={[
        styles.outer,
        {
          width: s,
          height: s,
          borderRadius: s / 2,
        },
        selected
          ? { borderColor: colors.accent }
          : { borderColor: colors.border },
      ]}
    >
      {selected && (
        <View
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: colors.accent,
          }}
        />
      )}
    </View>
  );
}

export const RadioCircle = memo(RadioCircleComponent);

const styles = StyleSheet.create({
  outer: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
