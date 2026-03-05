import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {
  Calculator,
  BookOpen,
  Atom,
  FlaskConical,
  Leaf,
  Globe,
  Landmark,
  Monitor,
  TrendingUp,
  Pen,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const ICON_OPTIONS: { key: string; label: string; Icon: LucideIcon }[] = [
  { key: 'Calculator', label: 'Math', Icon: Calculator },
  { key: 'Atom', label: 'Physics', Icon: Atom },
  { key: 'FlaskConical', label: 'Chemistry', Icon: FlaskConical },
  { key: 'Leaf', label: 'Biology', Icon: Leaf },
  { key: 'BookOpen', label: 'English', Icon: BookOpen },
  { key: 'Landmark', label: 'History', Icon: Landmark },
  { key: 'Globe', label: 'Geography', Icon: Globe },
  { key: 'Monitor', label: 'Computer', Icon: Monitor },
  { key: 'TrendingUp', label: 'Economics', Icon: TrendingUp },
  { key: 'Pen', label: 'Literature', Icon: Pen },
];

interface AddSubjectModalProps {
  visible: boolean;
  onSubmit: (name: string, iconName: string) => void;
  onClose: () => void;
}

export function AddSubjectModal({ visible, onSubmit, onClose }: AddSubjectModalProps) {
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Calculator');
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (visible) {
      setName('');
      setSelectedIcon('Calculator');
    }
  }, [visible]);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed, selectedIcon);
  };

  const handleClose = () => {
    setName('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>New Subject</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter subject name"
            placeholderTextColor={colors.secondaryText}
            value={name}
            onChangeText={setName}
            maxLength={50}
            autoFocus
            returnKeyType="done"
          />
          <Text style={styles.charCount}>{name.length}/50</Text>

          <Text style={styles.iconLabel}>Choose an icon</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.iconRow}
          >
            {ICON_OPTIONS.map(({ key, label, Icon }) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.iconOption,
                  selectedIcon === key && styles.iconOptionSelected,
                ]}
                onPress={() => setSelectedIcon(key)}
                activeOpacity={0.7}
              >
                <Icon
                  size={24}
                  color={selectedIcon === key ? colors.focusBlue : colors.secondaryText}
                  strokeWidth={1.5}
                />
                <Text
                  style={[
                    styles.iconOptionLabel,
                    selectedIcon === key && styles.iconOptionLabelSelected,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={[styles.submitButton, !name.trim() && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={!name.trim()}
          >
            <Text style={styles.submitButtonText}>Add Subject</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleClose} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.white,
      borderTopLeftRadius: BorderRadius.lg,
      borderTopRightRadius: BorderRadius.lg,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    input: {
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    charCount: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'right',
      marginBottom: Spacing.xs,
    },
    iconLabel: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginBottom: Spacing.sm,
    },
    iconRow: {
      paddingBottom: Spacing.lg,
      gap: Spacing.sm,
    },
    iconOption: {
      alignItems: 'center',
      justifyContent: 'center',
      width: ms(64),
      height: ms(64),
      borderRadius: BorderRadius.md,
      backgroundColor: colors.offWhite,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    iconOptionSelected: {
      borderColor: colors.focusBlue,
      backgroundColor: colors.focusBlue + '20',
    },
    iconOptionLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginTop: 2,
    },
    iconOptionLabelSelected: {
      color: colors.focusBlue,
    },
    submitButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
    },
    submitButtonDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      ...Typography.button,
    },
    cancelButton: {
      alignItems: 'center',
      paddingVertical: Spacing.md,
      marginTop: Spacing.xs,
    },
    cancelText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
  });
