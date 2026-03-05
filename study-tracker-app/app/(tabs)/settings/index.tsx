import React, { useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { User, HelpCircle, ChevronRight, Download, Upload, Check, Activity, BookOpen, ShieldOff } from 'lucide-react-native';
import { useFAB } from '@/src/components/common/FABContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { perf } from '@/src/lib/perf';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { Typography, Spacing, BorderRadius, ThemeColors, THEMES } from '@/src/constants/theme';
import { ms, sh, sw } from '@/src/constants/responsive';
import { exportAllData, pickAndReadFile, importData } from '@/src/services/dataTransferService';
import Constants from 'expo-constants';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, theme, setTheme } = useTheme();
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

  // Clear FAB action on settings screen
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
    } catch (error) {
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
    } catch (error) {
      setImporting(false);
      alert('Import Failed', 'Could not read the selected file.');
    }
  };

  return (
    <View style={[styles.outerContainer, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Settings</Text>

        {/* Account */}
        <TouchableOpacity
          style={styles.row}
          onPress={() => guardedNav(() => router.push('/(tabs)/settings/account'))}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <User size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Account</Text>
          </View>
          <ChevronRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>

        {/* Remove Ads */}
        {isAdFree ? (
          <View style={[styles.row, { marginTop: Spacing.sm }]}>
            <View style={styles.rowLeft}>
              <ShieldOff size={20} color={colors.successGreen} />
              <Text style={styles.rowLabel}>Ad-Free</Text>
            </View>
            <Check size={20} color={colors.successGreen} />
          </View>
        ) : (
          <>
            <TouchableOpacity
              style={[styles.row, { marginTop: Spacing.sm }]}
              onPress={handlePurchaseRemoveAds}
              disabled={purchasing}
              activeOpacity={0.6}
            >
              <View style={styles.rowLeft}>
                <ShieldOff size={20} color={colors.focusBlue} />
                <Text style={styles.rowLabel}>Remove Ads — $1.99</Text>
              </View>
              {purchasing ? (
                <ActivityIndicator size="small" color={colors.secondaryText} />
              ) : (
                <ChevronRight size={20} color={colors.secondaryText} />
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
          </>
        )}

        {/* Subjects */}
        <Text style={styles.sectionTitle}>Subjects</Text>
        <TouchableOpacity
          style={styles.row}
          onPress={() => guardedNav(() => router.push('/(tabs)/settings/manage-subjects'))}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <BookOpen size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Manage Subjects</Text>
          </View>
          <ChevronRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>

        {/* Appearance */}
        <Text style={styles.sectionTitle}>Appearance</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.themeScroll}
        >
          {THEMES.map((t) => {
            const isActive = t.key === theme;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.themeCard, isActive && { borderColor: colors.focusBlue }]}
                onPress={() => setTheme(t.key)}
                activeOpacity={0.7}
              >
                <View style={styles.themePreview}>
                  <View style={[styles.themeCircle, { backgroundColor: t.accent }]}>
                    {isActive && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                  <View style={[styles.themeSwatch, { backgroundColor: t.colors.offWhite, borderColor: t.colors.border }]}>
                    <View style={[styles.themeSwatchLine, { backgroundColor: t.colors.primaryText }]} />
                    <View style={[styles.themeSwatchLineShort, { backgroundColor: t.colors.secondaryText }]} />
                  </View>
                </View>
                <Text style={[styles.themeLabel, isActive && { color: colors.focusBlue, fontWeight: '600' }]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Data */}
        <Text style={styles.sectionTitle}>Data</Text>
        <TouchableOpacity
          style={styles.row}
          onPress={handleExport}
          disabled={exporting || importing}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <Download size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Export Data</Text>
          </View>
          {exporting ? (
            <ActivityIndicator size="small" color={colors.secondaryText} />
          ) : (
            <ChevronRight size={20} color={colors.secondaryText} />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.row, { marginTop: Spacing.sm }]}
          onPress={handleImport}
          disabled={exporting || importing}
          activeOpacity={0.6}
        >
          <View style={styles.rowLeft}>
            <Upload size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Import Data</Text>
          </View>
          {importing ? (
            <ActivityIndicator size="small" color={colors.secondaryText} />
          ) : (
            <ChevronRight size={20} color={colors.secondaryText} />
          )}
        </TouchableOpacity>

        {/* Help & Feedback */}
        <TouchableOpacity
          style={[styles.row, styles.rowMarginTop]}
          activeOpacity={0.6}
          onPress={() => guardedNav(() => router.push('/(tabs)/settings/help-feedback'))}
        >
          <View style={styles.rowLeft}>
            <HelpCircle size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Help & Feedback</Text>
          </View>
          <ChevronRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>

        {/* Performance */}
        <TouchableOpacity
          style={[styles.row, { marginTop: Spacing.sm }]}
          activeOpacity={0.6}
          onPress={() => guardedNav(() => router.push('/(tabs)/settings/performance' as any))}
        >
          <View style={styles.rowLeft}>
            <Activity size={20} color={colors.primaryText} />
            <Text style={styles.rowLabel}>Performance</Text>
          </View>
          <ChevronRight size={20} color={colors.secondaryText} />
        </TouchableOpacity>

        {/* Dev-only: toggle ad-free for testing */}
        {__DEV__ && devToggleAdFree && (
          <>
            <Text style={styles.sectionTitle}>Dev Tools</Text>
            <TouchableOpacity
              style={styles.row}
              onPress={devToggleAdFree}
              activeOpacity={0.6}
            >
              <View style={styles.rowLeft}>
                <ShieldOff size={20} color={colors.focusBlue} />
                <Text style={styles.rowLabel}>Toggle Ad-Free ({isAdFree ? 'ON' : 'OFF'})</Text>
              </View>
            </TouchableOpacity>
          </>
        )}

        {/* Version info at bottom */}
        <View style={styles.footer}>
          <Text style={styles.versionText}>Study Tracker Version {APP_VERSION}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outerContainer: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: Spacing.md,
      paddingBottom: sh(100), // clear the tab bar + FAB
    },
    title: {
      ...Typography.h1,
      color: colors.primaryText,
      paddingVertical: Spacing.md,
    },
    sectionTitle: {
      ...Typography.bodyBold,
      color: colors.primaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
    },
    rowMarginTop: {
      marginTop: Spacing.lg,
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
    // Theme picker
    themeScroll: {
      gap: Spacing.sm,
      paddingVertical: 2,
    },
    themeCard: {
      width: sw(80),
      alignItems: 'center',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.md,
      padding: Spacing.sm,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    themePreview: {
      alignItems: 'center',
      gap: 6,
    },
    themeCircle: {
      width: ms(36),
      height: ms(36),
      borderRadius: ms(18),
      alignItems: 'center',
      justifyContent: 'center',
    },
    themeSwatch: {
      width: sw(56),
      height: sh(28),
      borderRadius: 6,
      borderWidth: 1,
      padding: 6,
      justifyContent: 'center',
      gap: 4,
    },
    themeSwatchLine: {
      height: 3,
      borderRadius: 1.5,
      width: '80%',
    },
    themeSwatchLineShort: {
      height: 3,
      borderRadius: 1.5,
      width: '50%',
    },
    themeLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginTop: 6,
    },
    restoreButton: {
      alignSelf: 'center',
      marginTop: Spacing.sm,
    },
    restoreText: {
      ...Typography.caption,
      color: colors.focusBlue,
    },
    // Footer styling
    footer: {
      marginTop: Spacing.xl * 2,
      alignItems: 'center',
    },
    versionText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
  });
