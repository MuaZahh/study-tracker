import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, Lock } from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { supabase } from '@/src/lib/supabase';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

export default function ChangePasswordScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const { user, updatePassword } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  const allFieldsFilled = currentPassword.length > 0 && newPassword.length > 0 && confirmPassword.length > 0;

  const handleUpdate = useDebouncePress(async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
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
      // Verify current password before updating
      const email = user?.email;
      if (!email) {
        alert('Error', 'Unable to verify account. Please try again.');
        return;
      }
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (signInError) {
        alert('Error', 'Current password is incorrect.');
        return;
      }
      await updatePassword(newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      alert('Success', 'Password updated successfully.');
      router.back();
    } catch (error: any) {
      const msg = error instanceof Error ? error.message : String(error);
      const userMsg = msg.includes('Password should be') || msg.includes('at least')
        ? 'Password does not meet requirements.'
        : 'Failed to update password. Please try again.';
      alert('Error', userMsg);
    } finally {
      setLoading(false);
    }
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Change Password</Text>
        <View style={styles.backButton} />
      </View>

      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.xxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        bottomOffset={20}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {/* Current password */}
        <Text style={styles.sectionLabel}>CURRENT PASSWORD</Text>
        <View style={styles.inputWrapper}>
          <Lock size={20} color={colors.secondaryText} />
          <TextInput
            style={styles.input}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Enter current password"
            placeholderTextColor={colors.secondaryText}
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={128}
            testID="change-password.input.current"
          />
        </View>

        {/* New password */}
        <Text style={styles.sectionLabel}>NEW PASSWORD</Text>
        <View style={styles.inputWrapper}>
          <Lock size={20} color={colors.secondaryText} />
          <TextInput
            style={styles.input}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Enter new password"
            placeholderTextColor={colors.secondaryText}
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={128}
            testID="change-password.input.new"
          />
        </View>
        <Text style={styles.hint}>At least 8 characters, one uppercase, one number</Text>

        {/* Confirm password */}
        <Text style={styles.sectionLabel}>CONFIRM PASSWORD</Text>
        <View style={styles.inputWrapper}>
          <Lock size={20} color={colors.secondaryText} />
          <TextInput
            style={styles.input}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter new password"
            placeholderTextColor={colors.secondaryText}
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={128}
            testID="change-password.input.confirm"
          />
        </View>

        {/* Update button */}
        <TouchableOpacity
          style={[styles.updateButton, (!allFieldsFilled || loading) && styles.updateButtonDisabled]}
          onPress={handleUpdate}
          activeOpacity={0.7}
          disabled={!allFieldsFilled || loading}
          testID="change-password.button.update"
        >
          {loading ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.updateButtonText}>Update Password</Text>
          )}
        </TouchableOpacity>
      </KeyboardAwareScrollView>
    </View>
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
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: Spacing.md,
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },

    // Input wrapper with icon
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
      paddingVertical: Spacing.smd,
    },
    input: {
      ...Typography.body,
      color: colors.primaryText,
      padding: 0,
      flex: 1,
    },
    hint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },

    // Update button
    updateButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.xl,
    },
    updateButtonDisabled: {
      opacity: 0.4,
    },
    updateButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
