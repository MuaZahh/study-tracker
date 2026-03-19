import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, User, Envelope } from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  if (msg.includes('row-level security')) return 'Something went wrong. Please try again.';
  return 'Something went wrong. Please try again.';
}

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, updateProfile } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState(user?.user_metadata?.full_name ?? '');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      alert('Error', 'Name cannot be empty.');
      return;
    }
    setLoading(true);
    try {
      await updateProfile(name.trim());
      alert('Saved', 'Profile updated successfully.');
      router.back();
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
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
      >
        {/* Name field */}
        <Text style={styles.sectionLabel}>NAME</Text>
        <View style={styles.inputWrapper}>
          <User size={20} color={colors.secondaryText} />
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            maxLength={30}
            placeholder="Enter your name"
            placeholderTextColor={colors.secondaryText}
          />
        </View>
        <Text style={styles.charCounter}>{name.length}/30</Text>

        {/* Email field (read-only) */}
        <Text style={styles.sectionLabel}>EMAIL</Text>
        <View style={styles.inputWrapper}>
          <Envelope size={20} color={colors.secondaryText} />
          <Text style={styles.readOnlyValue}>{user?.email ?? ''}</Text>
        </View>
        <Text style={styles.hint}>Email cannot be changed</Text>

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleSave}
          activeOpacity={0.7}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.saveButtonText}>Save</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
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
      paddingBottom: sh(120),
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
    readOnlyValue: {
      ...Typography.body,
      color: colors.secondaryText,
      flex: 1,
    },
    charCounter: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'right',
      marginTop: Spacing.xs,
    },
    hint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },

    // Save button
    saveButton: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.xl,
    },
    saveButtonDisabled: {
      opacity: 0.4,
    },
    saveButtonText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
