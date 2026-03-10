import React, { useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import {
  User, Question, CaretRight, Download, Upload,
  BookOpen, ShieldSlash, Wrench, Check,
} from 'phosphor-react-native';
import { useFAB } from '@/src/components/common/FABContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { perf } from '@/src/lib/perf';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors, Shadows } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { exportAllData, pickAndReadFile, importData } from '@/src/services/dataTransferService';
import Constants from 'expo-constants';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { setFABAction } = useFAB();
  const { refreshSubjects } = useSubjects();
  const { alert } = useAlert();
  const { isAdFree, purchaseRemoveAds, restorePurchases, devToggleAdFree } = useSubscription();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lastNavTime = useRef(0);

  const guardedNav = useCallback((cb: () => void) => {
    const now = Date.now();
    if (now - lastNavTime.current < 500) return;
    lastNavTime.current = now;
    cb();
  }, []);

  useFocusEffect(
    useCallback(() => {
      perf.end('nav:home→settings');
      setFABAction(null);
    }, [setFABAction])
  );

  const handlePurchaseRemoveAds = async () => {
    setPurchasing(true);
    try {
      await purchaseRemoveAds();
      alert('Success', 'Ads have been removed. Enjoy an ad-free experience!');
    } catch (error: any) {
      if (!error?.userCancelled) {
        alert('Purchase Failed', 'Something went wrong. Please try again.');
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestorePurchases = async () => {
    setPurchasing(true);
    try {
      const restored = await restorePurchases();
      alert('Restored', restored ? 'Your ad-free purchase has been restored.' : 'No previous purchases found.');
    } catch {
      alert('Restore Failed', 'Could not restore purchases. Please try again.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAllData();
    } catch {
      alert('Export Failed', 'Something went wrong while exporting your data.');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async () => {
    try {
      const content = await pickAndReadFile();
      if (!content) return;
      alert(
        'Import Data',
        'This will replace all your existing data. Are you sure?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: async () => {
              setImporting(true);
              const result = await importData(content);
              setImporting(false);
              if (result.success) {
                await refreshSubjects();
                alert('Success', 'Your data has been imported successfully.');
              } else {
                alert('Import Failed', result.error ?? 'Something went wrong.');
              }
            },
          },
        ]
      );
    } catch {
      setImporting(false);
      alert('Import Failed', 'Could not read the selected file.');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        <Text style={styles.pageTitle}>Gear</Text>

        {/* ── Account ── */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/account'))}
            activeOpacity={0.6}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accent + '14' }]}>
                <User size={18} color={colors.accent} />
              </View>
              <Text style={styles.rowLabel}>Account</Text>
            </View>
            <CaretRight size={18} color={colors.gray} />
          </TouchableOpacity>
        </View>

        {/* ── Appearance ── */}
        {/* ── Subjects ── */}
        <Text style={styles.sectionLabel}>SUBJECTS</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/manage-subjects'))}
            activeOpacity={0.6}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accent + '14' }]}>
                <BookOpen size={18} color={colors.accent} />
              </View>
              <Text style={styles.rowLabel}>Manage Subjects</Text>
            </View>
            <CaretRight size={18} color={colors.gray} />
          </TouchableOpacity>
        </View>

        {/* ── Data ── */}
        <Text style={styles.sectionLabel}>DATA</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={handleExport}
            disabled={exporting || importing}
            activeOpacity={0.6}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accent + '14' }]}>
                <Download size={18} color={colors.accent} />
              </View>
              <Text style={styles.rowLabel}>Export Data</Text>
            </View>
            {exporting ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={18} color={colors.gray} />
            )}
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={handleImport}
            disabled={exporting || importing}
            activeOpacity={0.6}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accent + '14' }]}>
                <Upload size={18} color={colors.accent} />
              </View>
              <Text style={styles.rowLabel}>Import Data</Text>
            </View>
            {importing ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={18} color={colors.gray} />
            )}
          </TouchableOpacity>
        </View>

        {/* ── Support ── */}
        <Text style={styles.sectionLabel}>SUPPORT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/help-feedback'))}
            activeOpacity={0.6}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accent + '14' }]}>
                <Question size={18} color={colors.accent} />
              </View>
              <Text style={styles.rowLabel}>Help & Feedback</Text>
            </View>
            <CaretRight size={18} color={colors.gray} />
          </TouchableOpacity>
        </View>

        {/* ── Remove Ads ── */}
        {isAdFree ? (
          <>
            <Text style={styles.sectionLabel}>SUBSCRIPTION</Text>
            <View style={[styles.card, styles.adFreeCard]}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: colors.greenDim }]}>
                  <ShieldSlash size={18} color={colors.green} />
                </View>
                <View>
                  <Text style={styles.rowLabel}>Ad-Free</Text>
                  <Text style={styles.rowHint}>Enjoying an ad-free experience</Text>
                </View>
              </View>
              <Check size={18} color={colors.green} />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.sectionLabel}>SUBSCRIPTION</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.row}
                onPress={handlePurchaseRemoveAds}
                disabled={purchasing}
                activeOpacity={0.6}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.accentDim }]}>
                    <ShieldSlash size={18} color={colors.accent} />
                  </View>
                  <View>
                    <Text style={styles.rowLabel}>Remove Ads</Text>
                    <Text style={styles.rowHint}>One-time purchase — $1.99</Text>
                  </View>
                </View>
                {purchasing ? (
                  <ActivityIndicator size="small" color={colors.gray} />
                ) : (
                  <CaretRight size={18} color={colors.gray} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.restoreButton}
                onPress={handleRestorePurchases}
                disabled={purchasing}
                activeOpacity={0.6}
              >
                <Text style={styles.restoreText}>Restore Purchases</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ── Dev Tools ── */}
        {__DEV__ && devToggleAdFree && (
          <>
            <Text style={styles.sectionLabel}>DEV TOOLS</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => guardedNav(() => router.push('/(tabs)/settings/performance' as any))}
                activeOpacity={0.6}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.orangeDim }]}>
                    <Wrench size={18} color={colors.orange} />
                  </View>
                  <Text style={styles.rowLabel}>Performance</Text>
                </View>
                <CaretRight size={18} color={colors.gray} />
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.row}
                onPress={devToggleAdFree}
                activeOpacity={0.6}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.accentDim }]}>
                    <ShieldSlash size={18} color={colors.accent} />
                  </View>
                  <Text style={styles.rowLabel}>Toggle Ad-Free ({isAdFree ? 'ON' : 'OFF'})</Text>
                </View>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ── Footer ── */}
        <View style={styles.footer}>
          <Text style={styles.versionText}>Study Tracker v{APP_VERSION}</Text>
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
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: Spacing.md,
      paddingBottom: sh(120),
    },
    pageTitle: {
      ...Typography.h2,
      color: colors.primaryText,
      marginTop: Spacing.md,
      marginBottom: Spacing.mld,
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.gray,
      marginTop: Spacing.mld,
      marginBottom: Spacing.sm,
      paddingHorizontal: Spacing.xs,
    },

    // Grouped card
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      overflow: 'hidden',
      ...Shadows.card,
    },
    adFreeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
    },

    // Row inside card
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
    },
    rowNoPad: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.smd,
      paddingBottom: Spacing.sm,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },
    rowHint: {
      ...Typography.caption,
      color: colors.gray,
      marginTop: 1,
    },

    // Icon circle
    iconCircle: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Divider between rows
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: Spacing.md + 36 + Spacing.smd,
    },

    // Theme picker
    // Restore purchases
    restoreButton: {
      alignItems: 'center',
      paddingVertical: Spacing.sm,
      paddingBottom: Spacing.smd,
    },
    restoreText: {
      ...Typography.caption,
      color: colors.accent,
    },

    // Footer
    footer: {
      marginTop: Spacing.xl,
      alignItems: 'center',
      paddingBottom: Spacing.lg,
    },
    versionText: {
      ...Typography.captionSmall,
      color: colors.gray,
      opacity: 0.6,
    },
  });
