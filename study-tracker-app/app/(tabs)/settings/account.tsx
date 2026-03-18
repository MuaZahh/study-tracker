import React, { useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, CaretRight, Pencil, Lock, SignOut, Trash } from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const lastNavTime = useRef(0);
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const fullName = user?.user_metadata?.full_name ?? 'User';
  const email = user?.email ?? '';

  const initials = (() => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0]?.[0] ?? '?').toUpperCase();
  })();

  const guardedNav = useCallback((cb: () => void) => {
    const now = Date.now();
    if (now - lastNavTime.current < 500) return;
    lastNavTime.current = now;
    cb();
  }, []);

  const handleSignOut = () => {
    alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch {
            alert('Error', 'Failed to sign out. Please try again.');
          }
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    alert('Delete Account', 'Are you sure? This will permanently delete your account and all your data. This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteAccount();
          } catch {
            alert('Error', 'Failed to delete account. Please try again.');
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Account</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {/* Profile row — Spotify-style horizontal */}
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.name} numberOfLines={1}>{fullName}</Text>
            <Text style={styles.email} numberOfLines={1}>{email}</Text>
          </View>
        </View>

        {/* Profile section */}
        <Text style={styles.sectionLabel}>PROFILE</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/edit-profile'))}
            activeOpacity={0.6}
            testID="account.row.edit-profile"
          >
            <View style={styles.rowLeft}>
              <Pencil size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Edit Profile</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/change-password'))}
            activeOpacity={0.6}
            testID="account.row.change-password"
          >
            <View style={styles.rowLeft}>
              <Lock size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Change Password</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>
        </View>

        {/* Danger zone */}
        <Text style={styles.sectionLabel}>DANGER ZONE</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={handleSignOut}
            activeOpacity={0.6}
            testID="account.row.sign-out"
          >
            <View style={styles.rowLeft}>
              <SignOut size={18} color={colors.destructiveRed} />
              <Text style={styles.dangerLabel}>Sign Out</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={handleDeleteAccount}
            activeOpacity={0.6}
            disabled={deleting}
            testID="account.row.delete-account"
          >
            <View style={styles.rowLeft}>
              {deleting ? (
                <ActivityIndicator size="small" color={colors.destructiveRed} />
              ) : (
                <Trash size={18} color={colors.destructiveRed} />
              )}
              <Text style={[styles.dangerLabel, deleting && { opacity: 0.5 }]}>Delete Account</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
      ...Typography.h2,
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

    // Profile — horizontal row (Spotify pattern)
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.md,
      paddingVertical: Spacing.lg,
    },
    avatar: {
      width: ms(56),
      height: ms(56),
      borderRadius: ms(28),
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: ms(20, 0.3),
      fontFamily: FontFamily.bold,
      color: '#FFF',
    },
    profileInfo: {
      flex: 1,
    },
    name: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    email: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 2,
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },

    // Grouped card
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      flex: 1,
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },
    dangerLabel: {
      ...Typography.body,
      color: colors.destructiveRed,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
    },
  });
