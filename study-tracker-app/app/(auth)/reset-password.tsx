import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, Lock, Eye, EyeSlash } from 'phosphor-react-native';
import * as db from '@/src/services/supabaseService';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  return 'Something went wrong. Please try again.';
}

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lastSubmitTime = useRef<number>(0);

  const handleUpdate = async () => {
    if (Date.now() - lastSubmitTime.current < 2000) return;
    lastSubmitTime.current = Date.now();

    if (!newPassword || !confirmPassword) {
      alert('Error', 'Please fill in all fields.');
      return;
    }
    if (newPassword.length < 8) {
      alert('Error', 'Password must be at least 8 characters.');
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      alert('Error', 'Password must contain at least one uppercase letter.');
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      alert('Error', 'Password must contain at least one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      alert('Error', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await db.resetPassword(newPassword);
      alert('Success', 'Password updated successfully. Please sign in with your new password.', [
        { text: 'OK', onPress: () => router.replace('/(auth)/sign-in') },
      ]);
    } catch (error: any) {
      alert('Error', toUserMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior="padding"
    >
      {/* Header with back arrow */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Set New Password</Text>
        <View style={styles.backButton} />
      </View>

      <View style={styles.body}>
        <Text style={styles.subtitle}>Enter your new password below</Text>

        <View style={styles.form}>
          <Text style={styles.label}>NEW PASSWORD</Text>
          <View style={[
            styles.inputWrapper,
            focusedField === 'newPassword' && styles.inputWrapperFocused,
          ]}>
            <Lock size={18} color={colors.secondaryText} />
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              onFocus={() => setFocusedField('newPassword')}
              onBlur={() => setFocusedField(null)}
              placeholder="At least 8 characters"
              placeholderTextColor={colors.secondaryText}
              secureTextEntry={!showNewPassword}
              autoCorrect={false}
              autoCapitalize="none"
              maxLength={128}
            />
            <TouchableOpacity
              onPress={() => setShowNewPassword(prev => !prev)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {showNewPassword ? (
                <EyeSlash size={18} color={colors.secondaryText} />
              ) : (
                <Eye size={18} color={colors.secondaryText} />
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.passwordHint}>
            8+ characters, one uppercase letter, one number.
          </Text>

          <Text style={[styles.label, { marginTop: Spacing.md }]}>CONFIRM PASSWORD</Text>
          <View style={[
            styles.inputWrapper,
            focusedField === 'confirmPassword' && styles.inputWrapperFocused,
          ]}>
            <Lock size={18} color={colors.secondaryText} />
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              onFocus={() => setFocusedField('confirmPassword')}
              onBlur={() => setFocusedField(null)}
              placeholder="Confirm new password"
              placeholderTextColor={colors.secondaryText}
              maxLength={128}
              secureTextEntry={!showConfirmPassword}
              autoCorrect={false}
              autoCapitalize="none"
            />
            <TouchableOpacity
              onPress={() => setShowConfirmPassword(prev => !prev)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {showConfirmPassword ? (
                <EyeSlash size={18} color={colors.secondaryText} />
              ) : (
                <Eye size={18} color={colors.secondaryText} />
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleUpdate}
            activeOpacity={0.8}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.accentText} />
            ) : (
              <Text style={styles.buttonText}>Update Password</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
    },
    backButton: {
      width: ms(44),
      height: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    body: {
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      marginBottom: Spacing.xl,
    },
    form: {
      gap: 0,
    },
    label: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    inputWrapperFocused: {
      borderWidth: 1.5,
      borderColor: colors.accent + '4D',
    },
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    passwordHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 6,
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.lg,
    },
    buttonDisabled: {
      opacity: 0.4,
    },
    buttonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
