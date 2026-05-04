import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from './ThemeContext';
import { FontFamily, Spacing } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

// Metro resolves `require()` statically; use a relative path so the icon
// always bundles (TS `@/*` aliases are not applied to every require() pipeline).
const ICON = require('../../../assets/branding/recall-icon.png');

interface RecallLogoProps {
  /** Base height of the R icon in pixels before responsive scaling (default: 30). */
  readonly size?: number;
}

/**
 * Recall brand lockup — purple R icon + "Recall" wordmark.
 * Automatically scales with screen size via ms().
 */
export function RecallLogo({ size = 30 }: RecallLogoProps) {
  const { colors } = useTheme();
  const s = ms(size, 0.3);
  const fontSize = s * 0.8;

  return (
    <View style={styles.container}>
      <Image
        source={ICON}
        style={{ width: s, height: s }}
        resizeMode="contain"
      />
      <Text style={[styles.wordmark, { fontSize, color: colors.primaryText }]}>
        Recall
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wordmark: {
    fontFamily: FontFamily.bold,
    letterSpacing: -0.5,
  },
});
