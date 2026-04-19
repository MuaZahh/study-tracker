import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from './ThemeContext';
import { ms } from '@/src/constants/responsive';

type CheckboxVariant = 'square' | 'circle';
type CheckboxColor = 'green' | 'accent';

interface CheckboxProps {
  readonly checked: boolean;
  /** Shape variant (default: 'square') */
  readonly variant?: CheckboxVariant;
  /** Checked color — green for completion, accent for selection (default: 'green') */
  readonly color?: CheckboxColor;
  /** Size of the checkbox in pixels (default: 22) */
  readonly size?: number;
  /** Accessible label for screen readers. Defaults to checked/unchecked state. */
  readonly accessibilityLabel?: string;
}

/**
 * Unified checkbox used across the app.
 * - square + green: completion (chapters, revisions, tasks, ToS)
 * - circle + accent: selection (onboarding, manage subjects)
 */
function CheckboxComponent({
  checked,
  variant = 'square',
  color = 'green',
  size = 22,
  accessibilityLabel,
}: CheckboxProps) {
  const { colors } = useTheme();
  const s = ms(size, 0.3);
  const iconSize = Math.round(s * 0.55);
  const isCircle = variant === 'circle';
  const fillColor = color === 'green' ? colors.green : colors.accentText;
  const checkStroke = color === 'green' ? colors.offWhite : colors.accent;

  return (
    <View
      accessible
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel ?? (checked ? 'Checked' : 'Unchecked')}
      style={[
        styles.base,
        {
          width: s,
          height: s,
          borderRadius: isCircle ? s / 2 : s * 0.27,
        },
        checked
          ? { backgroundColor: fillColor, borderColor: fillColor }
          : { borderColor: colors.border },
      ]}
    >
      {checked && (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 12 12" fill="none">
          <Path
            d="M2 6L5 9L10 3"
            stroke={checkStroke}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </View>
  );
}

export const Checkbox = memo(CheckboxComponent);

const styles = StyleSheet.create({
  base: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
