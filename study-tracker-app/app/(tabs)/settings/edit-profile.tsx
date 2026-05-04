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
import { CaretLeft, User, Envelope } from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  if (msg.includes('row-level security')) return 'Unable to update profile. Please try again.';
  return 'Unable to update profile. Please try again.';
}

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const { user, updateProfile } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { profileName: contextName, setProfileName } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  const initialName = contextName || user?.user_metadata?.full_name || '';
  const [name, setName] = useState(initialName);
  const [originalName] = useState(initialName);
  const [loading, setLoading] = useState(false);

  const hasChanged = name.trim() !== originalName.trim();

  const handleSave = useDebouncePress(async () => {
    if (!name.trim()) {
      alert('Error', 'Name cannot be empty.');
      return;
    }
    setLoading(true);
    try {
      await updateProfile(name.trim());
      setProfileName(name.trim());
      alert('Saved', 'Profile updated successfully.');
      router.back();
    } catch (error: any) {
      alert('Error', toUserMessage(error));
    } finally {
      setLoading(false);
    }
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <CaretLeft size={24} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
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
            testID="edit-profile.input.name"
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
          style={[styles.saveButton, (!hasChanged || loading) && styles.saveButtonDisabled]}
          onPress={handleSave}
          activeOpacity={0.7}
          disabled={!hasChanged || loading}
          testID="edit-profile.button.save"
          accessibilityRole="button"
          accessibilityLabel="Save profile"
        >
          {loading ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.saveButtonText}>Save</Text>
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
      borderWidth: 1,
      borderColor: colors.border,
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
      borderRadius: BorderRadius.full,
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
