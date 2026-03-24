import React, { useState, useEffect, useMemo, useCallback, useRef, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/src/components/common/ThemeContext';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { SUBJECT_COLORS, FROSTED_GLASS, PICKER_COLORS } from '@/src/constants/subjectColors';
import { ICON_MAP, ICON_NAMES, resolveIcon } from '@/src/constants/icons';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { Subject } from '@/src/types/database';
import { useDebouncePress } from '@/src/lib/useDebouncePress';

// Hue gradient: full rainbow spectrum
const HUE_GRADIENT_COLORS = [
  '#FF0000', '#FF8000', '#FFFF00', '#80FF00',
  '#00FF00', '#00FF80', '#00FFFF', '#0080FF',
  '#0000FF', '#8000FF', '#FF00FF', '#FF0080', '#FF0000',
] as const;

function hueToRgb(hue: number): [number, number, number] {
  const h = ((hue % 360) + 360) % 360;
  const c = 1;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function hexToHue(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return 0;
  let hue = 0;
  const d = max - min;
  if (max === r) hue = ((g - b) / d + 6) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return hue * 60;
}

function isValidHex(hex: string): boolean {
  return /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(hex.trim());
}

function normalizeHex(hex: string): string {
  let h = hex.trim();
  if (!h.startsWith('#')) h = '#' + h;
  if (h.length === 4) {
    h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  }
  return h.toUpperCase();
}

const HUE_BAR_WIDTH = 280;

const IconCell = memo(function IconCell({
  iconName,
  isSelected,
  accentColor,
  grayColor,
  bgColor,
  onPress,
}: {
  iconName: string;
  isSelected: boolean;
  accentColor: string;
  grayColor: string;
  bgColor: string;
  onPress: () => void;
}) {
  const IconComp = ICON_MAP[iconName];
  return (
    <TouchableOpacity
      style={[
        iconCellStyle,
        { backgroundColor: isSelected ? accentColor + '22' : bgColor, borderColor: isSelected ? accentColor : 'transparent' },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <IconComp size={20} color={isSelected ? accentColor : grayColor} />
    </TouchableOpacity>
  );
});

const iconCellStyle: any = {
  width: ms(40, 0.3),
  height: ms(40, 0.3),
  borderRadius: ms(10, 0.2),
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 1.5,
};

export interface EditSubjectUpdates {
  name: string;
  icon_name: string;
  color_index?: number;
  custom_color?: string;
}

interface EditSubjectModalProps {
  visible: boolean;
  subject: Subject | null;
  onSave: (id: string, updates: EditSubjectUpdates) => void;
  onClose: () => void;
}

export function EditSubjectModal({ visible, subject, onSave, onClose }: EditSubjectModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState('');
  const [selectedIconName, setSelectedIconName] = useState('BookOpen');
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [customHex, setCustomHex] = useState('');
  const [huePosition, setHuePosition] = useState(50);
  const [hueBarWidth, setHueBarWidth] = useState(HUE_BAR_WIDTH);

  useEffect(() => {
    if (visible && subject) {
      setName(subject.name);
      setSelectedIconName(subject.icon_name || 'BookOpen');

      // Resolve current color
      if (subject.custom_color) {
        setSelectedColorIndex(-1);
        setCustomHex(subject.custom_color);
        setHuePosition((hexToHue(subject.custom_color) / 360) * 100);
      } else if (subject.color_index != null && SUBJECT_COLORS[subject.color_index]) {
        setSelectedColorIndex(subject.color_index);
        setCustomHex(SUBJECT_COLORS[subject.color_index].accent);
        setHuePosition((hexToHue(SUBJECT_COLORS[subject.color_index].accent) / 360) * 100);
      } else {
        // Hash-based fallback -- find matching index or treat as custom
        const resolved = resolveSubjectAccent(subject);
        const matchIdx = SUBJECT_COLORS.findIndex(c => c.accent === resolved.accent);
        if (matchIdx >= 0) {
          setSelectedColorIndex(matchIdx);
          setCustomHex(resolved.accent);
          setHuePosition((hexToHue(resolved.accent) / 360) * 100);
        } else {
          setSelectedColorIndex(-1);
          setCustomHex(resolved.accent);
          setHuePosition((hexToHue(resolved.accent) / 360) * 100);
        }
      }
    }
  }, [visible, subject]);

  const lastHueUpdateRef = useRef(0);
  const handleHueTouch = useCallback((locationX: number) => {
    const now = Date.now();
    if (now - lastHueUpdateRef.current < 60) return;
    lastHueUpdateRef.current = now;

    const pct = Math.max(0, Math.min(100, (locationX / hueBarWidth) * 100));
    setHuePosition(pct);
    const hue = (pct / 100) * 360;
    const [r, g, b] = hueToRgb(hue);
    const hex = rgbToHex(r, g, b);
    setCustomHex(hex);
    setSelectedColorIndex(-1);
  }, [hueBarWidth]);

  const isCustom = selectedColorIndex === -1;
  const accentColor = isCustom && isValidHex(customHex)
    ? normalizeHex(customHex)
    : SUBJECT_COLORS[selectedColorIndex]?.accent ?? SUBJECT_COLORS[0].accent;

  const selectedColor = { accent: accentColor, bg: FROSTED_GLASS };

  const SelectedIconComponent = useMemo(() => resolveIcon(selectedIconName), [selectedIconName]);

  const handleIconPress = useCallback((iconName: string) => {
    setSelectedIconName(iconName);
  }, []);

  const handleSubmit = useDebouncePress(() => {
    const trimmed = name.trim();
    if (!trimmed || !subject) return;
    const isCustomColor = selectedColorIndex === -1 && isValidHex(customHex);
    onSave(subject.id, {
      name: trimmed,
      icon_name: selectedIconName,
      color_index: isCustomColor ? undefined : selectedColorIndex,
      custom_color: isCustomColor ? normalizeHex(customHex) : undefined,
    });
  });

  const handleClose = () => {
    onClose();
  };

  const renderIconItem = useCallback(({ item }: { item: string }) => (
    <IconCell
      iconName={item}
      isSelected={selectedIconName === item}
      accentColor={selectedColor.accent}
      grayColor={colors.gray}
      bgColor={colors.card2}
      onPress={() => handleIconPress(item)}
    />
  ), [selectedIconName, selectedColor.accent, colors.gray, colors.card2, handleIconPress]);

  const iconKeyExtractor = useCallback((item: string) => item, []);

  if (!subject) return null;

  return (
    <BottomSheet visible={visible} onClose={handleClose}>
      <KeyboardAwareScrollView
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bottomOffset={20}
        >
          {/* Title */}
          <Text style={styles.title}>Edit Subject</Text>

          {/* Preview Row */}
          <View style={styles.previewRow}>
            <View style={[styles.previewCircleSmall, { backgroundColor: selectedColor.accent + '1A' }]}>
              <SelectedIconComponent size={20} color={selectedColor.accent} />
            </View>
            <Text style={[styles.previewName, !name.trim() && { color: colors.secondaryText }]} numberOfLines={1}>
              {name.trim() || 'Subject Name'}
            </Text>
          </View>

          {/* Name input */}
          <Text style={styles.fieldLabel}>SUBJECT NAME</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Mathematics"
            placeholderTextColor={colors.secondaryText}
            value={name}
            onChangeText={setName}
            maxLength={50}
            returnKeyType="done"
          />

          {/* Icon picker */}
          <Text style={styles.fieldLabel}>ICON</Text>
          <FlatList
            horizontal
            data={ICON_NAMES}
            keyExtractor={iconKeyExtractor}
            renderItem={renderIconItem}
            showsHorizontalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            style={styles.iconScrollView}
            contentContainerStyle={styles.iconScrollContent}
            initialNumToRender={10}
            maxToRenderPerBatch={15}
            windowSize={5}
            removeClippedSubviews
            getItemLayout={(_, index) => ({ length: 48, offset: 48 * index, index })}
          />

          {/* Color picker */}
          <Text style={styles.fieldLabel}>COLOR</Text>
          <View style={styles.colorRow}>
            {PICKER_COLORS.map((c) => {
              const realIndex = SUBJECT_COLORS.indexOf(c);
              const isSel = selectedColorIndex === realIndex;
              return (
                <TouchableOpacity
                  key={realIndex}
                  style={[styles.colorSwatch, { backgroundColor: c.accent }]}
                  onPress={() => {
                    setSelectedColorIndex(realIndex);
                    setCustomHex(c.accent);
                    setHuePosition((hexToHue(c.accent) / 360) * 100);
                  }}
                  activeOpacity={0.7}
                >
                  {isSel && (
                    <View style={styles.colorCheck}>
                      <Svg width={12} height={12} viewBox="0 0 24 24">
                        <SvgCircle cx={12} cy={12} r={4} fill="#FFFFFF" />
                      </Svg>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
            <View
              style={[
                styles.colorSwatch,
                isCustom && isValidHex(customHex)
                  ? { backgroundColor: normalizeHex(customHex) }
                  : styles.customColorSwatch,
              ]}
            >
              {isCustom && isValidHex(customHex) && (
                <View style={styles.colorCheck}>
                  <Svg width={12} height={12} viewBox="0 0 24 24">
                    <SvgCircle cx={12} cy={12} r={4} fill="#FFFFFF" />
                  </Svg>
                </View>
              )}
            </View>
          </View>

          {/* Hue bar */}
          <View style={styles.hueBarContainer}>
            <LinearGradient
              colors={HUE_GRADIENT_COLORS}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.hueBar}
              onLayout={(e) => setHueBarWidth(e.nativeEvent.layout.width)}
            >
              <View
                style={styles.hueTouchArea}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={(e) => handleHueTouch(e.nativeEvent.locationX)}
                onResponderMove={(e) => handleHueTouch(e.nativeEvent.locationX)}
              />
            </LinearGradient>
            <View style={[styles.hueThumb, { left: `${huePosition}%`, backgroundColor: isValidHex(customHex) ? normalizeHex(customHex) : '#FFF' }]} />
          </View>

          {/* Hex input */}
          <View style={styles.hexInputRow}>
            <View style={[styles.hexPreview, { backgroundColor: isValidHex(customHex) ? normalizeHex(customHex) : colors.card2 }]} />
            <TextInput
              style={styles.hexInput}
              placeholder="e.g. #60A5FA"
              placeholderTextColor={colors.secondaryText}
              value={customHex}
              onChangeText={(text) => {
                setCustomHex(text);
                setSelectedColorIndex(-1);
              }}
              maxLength={9}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          </View>

          {/* Submit */}
          <TouchableOpacity
            style={[styles.submitButton, !name.trim() && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!name.trim()}
          >
            <Text style={styles.submitButtonText}>Save Changes</Text>
          </TouchableOpacity>
        </KeyboardAwareScrollView>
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
    previewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.lg,
    },
    previewCircleSmall: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewName: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
    },
    fieldLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.xs,
    },
    input: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.track,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    iconScrollView: {
      maxHeight: sh(48),
      marginBottom: Spacing.md,
    },
    iconScrollContent: {
      gap: sw(8),
      paddingHorizontal: Spacing.sm,
    },
    colorRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: Spacing.md,
      paddingHorizontal: 2,
    },
    colorSwatch: {
      width: ms(34, 0.3),
      height: ms(34, 0.3),
      borderRadius: ms(17, 0.2),
      alignItems: 'center',
      justifyContent: 'center',
    },
    customColorSwatch: {
      backgroundColor: colors.card2,
      borderWidth: 1.5,
      borderColor: colors.track,
      borderStyle: 'dashed',
    },
    colorCheck: {
      width: 12,
      height: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hueBarContainer: {
      position: 'relative',
      marginBottom: Spacing.md,
      height: 32,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    hueBar: {
      height: sh(24),
      borderRadius: ms(12, 0.2),
    },
    hueTouchArea: {
      ...StyleSheet.absoluteFillObject,
    },
    hueThumb: {
      position: 'absolute',
      width: ms(28, 0.3),
      height: ms(28, 0.3),
      borderRadius: ms(14, 0.2),
      borderWidth: 3,
      borderColor: colors.accent,
      marginLeft: ms(-14, 0.3),
      top: 2,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 4,
      elevation: 4,
    },
    hexInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.lg,
    },
    hexPreview: {
      width: ms(32, 0.3),
      height: ms(32, 0.3),
      borderRadius: ms(16, 0.2),
    },
    hexInput: {
      flex: 1,
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.track,
      padding: Spacing.sm,
      ...Typography.body,
      color: colors.primaryText,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
    },
    submitButtonDisabled: {
      opacity: 0.4,
    },
    submitButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
