import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, CaretRight, Pencil, Lock, SignOut, Trash } from 'phosphor-react-native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const { user, signOut, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const { colors } = useTheme();
  const { alert } = useAlert();
  const { profileName } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  const email = user?.email ?? '';
  const fullName = profileName || user?.user_metadata?.full_name || 'User';

  const initials = (() => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0]?.[0] ?? '?').toUpperCase();
  })();

  const guardedNav = useDebouncePress(useCallback((cb: () => void) => {
    cb();
  }, []), 500);

  const handleSignOut = useDebouncePress(() => {
    alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch {
            alert('Sign Out Failed', 'Unable to sign out. Please try again.');
          }
        },
      },
    ]);
  });

  const handleDeleteAccount = useDebouncePress(() => {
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
            alert('Couldn\'t Delete Account', 'Unable to delete your account. Please try again.');
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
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
        <Text style={styles.headerTitle}>Account</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.xxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {/* ── Profile hero ── */}
        <View style={styles.profileHero}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initials}</Text>
          </View>
          <Text style={styles.name}>{fullName}</Text>
          <Text style={styles.email}>{email}</Text>
        </View>

        {/* ── Profile card (edit + password) ── */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/edit-profile'))}
            activeOpacity={0.6}
            testID="account.row.edit-profile"
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
          >
            <View style={styles.rowLeft}>
              <Pencil size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Edit Profile</Text>
            </View>
            <CaretRight size={16} color={colors.secondaryText} weight="bold" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/change-password'))}
            activeOpacity={0.6}
            testID="account.row.change-password"
            accessibilityRole="button"
            accessibilityLabel="Change password"
          >
            <View style={styles.rowLeft}>
              <Lock size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Change Password</Text>
            </View>
            <CaretRight size={16} color={colors.secondaryText} weight="bold" />
          </TouchableOpacity>
        </View>

        {/* ── Sign out + delete card ── */}
        <View style={[styles.card, { marginTop: Spacing.md }]}>
          <TouchableOpacity
            style={styles.row}
            onPress={handleSignOut}
            activeOpacity={0.6}
            testID="account.row.sign-out"
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <View style={styles.rowLeft}>
              <SignOut size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Sign Out</Text>
            </View>
            <CaretRight size={16} color={colors.secondaryText} weight="bold" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={[styles.row, deleting && { opacity: 0.4 }]}
            onPress={handleDeleteAccount}
            activeOpacity={0.6}
            disabled={deleting}
            testID="account.row.delete-account"
            accessibilityRole="button"
            accessibilityLabel="Delete account"
          >
            <View style={styles.rowLeft}>
              {deleting ? (
                <ActivityIndicator size="small" color={colors.red} />
              ) : (
                <Trash size={18} color={colors.red} />
              )}
              <Text style={[styles.rowLabel, { color: colors.red }]}>Delete Account</Text>
            </View>
            <CaretRight size={16} color={colors.red} weight="bold" />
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

    // Profile hero — centered avatar + name + email
    profileHero: {
      alignItems: 'center',
      paddingTop: Spacing.lg,
      paddingBottom: Spacing.xl,
    },
    avatar: {
      width: ms(80),
      height: ms(80),
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card,
      borderWidth: 2,
      borderColor: colors.track,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    initials: {
      fontSize: ms(28),
      fontFamily: FontFamily.bold,
      color: colors.primaryText,
    },
    name: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
    },
    email: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      textAlign: 'center',
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginBottom: Spacing.xs,
    },

    // Grouped card
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      minHeight: ms(48),
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      flex: 1,
    },
    rowLabel: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
    },

    // Sign out — standalone button
  });
