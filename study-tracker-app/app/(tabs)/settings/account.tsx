import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretLeft, CaretRight, Pencil, Lock} from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const navigatingRef = useRef(false);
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

  const handleSignOut = () => {
    alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch (error: any) {
            alert('Error', error.message ?? 'Failed to sign out.');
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
            setDeleting(false);
          } catch (error: any) {
            alert('Error', error.message ?? 'Failed to delete account.');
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
        <Text style={styles.title}>Account</Text>
        <View style={styles.backButton} />
      </View>

      {/* Profile info */}
      <View style={styles.profileSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.name}>{fullName}</Text>
        <Text style={styles.email}>{email}</Text>
      </View>

      {/* Menu rows */}
      <View style={styles.menuSection}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => {
            if (navigatingRef.current) return;
            navigatingRef.current = true;
            router.push('/(tabs)/settings/edit-profile');
            setTimeout(() => { navigatingRef.current = false; }, 1000);
          }}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <Pencil size={18} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Edit Profile</Text>
          </View>
          <CaretRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() => {
            if (navigatingRef.current) return;
            navigatingRef.current = true;
            router.push('/(tabs)/settings/change-password');
            setTimeout(() => { navigatingRef.current = false; }, 1000);
          }}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <Lock size={18} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Change Password</Text>
          </View>
          <CaretRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>
      </View>

      <View style={styles.spacer} />

      {/* Sign Out */}
      <TouchableOpacity
        style={styles.signOutButton}
        onPress={handleSignOut}
        activeOpacity={0.7}
      >
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>

      {/* Delete Account */}
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={handleDeleteAccount}
        activeOpacity={0.7}
        disabled={deleting}
      >
        {deleting ? (
          <ActivityIndicator color={colors.destructiveRed} />
        ) : (
          <Text style={styles.deleteText}>Delete Account</Text>
        )}
      </TouchableOpacity>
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
    title: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    profileSection: {
      alignItems: 'center',
      paddingVertical: Spacing.lg,
    },
    avatar: {
      width: ms(80),
      height: ms(80),
      borderRadius: ms(40),
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.sm,
    },
    avatarText: {
      ...Typography.h2,
      color: '#FFF',
    },
    name: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    email: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    menuSection: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      marginHorizontal: Spacing.md,
      marginTop: Spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
    },
    spacer: {
      flex: 1,
    },
    signOutButton: {
      borderWidth: 1.5,
      borderColor: colors.destructiveRed,
      borderRadius: BorderRadius.md,
      marginHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
    },
    signOutText: {
      ...Typography.button,
      color: colors.destructiveRed,
    },
    deleteButton: {
      alignItems: 'center',
      paddingVertical: Spacing.md,
      marginTop: Spacing.md,
      marginBottom: Spacing.lg,
    },
    deleteText: {
      ...Typography.bodyLead,
      color: colors.destructiveRed,
    },
  });
