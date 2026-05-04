import React, { useState, useMemo, useCallback, Component, type ReactNode, type ErrorInfo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import {
  User, Question, CaretRight, Download, Upload,
  BookOpen, Sparkle, Palette, FileText, ShieldCheck,
} from 'phosphor-react-native';
import { useFAB } from '@/src/components/common/FABContext';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { perf } from '@/src/lib/perf';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useBoot } from '@/src/lib/BootContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { exportAllData, pickAndReadFile, importData } from '@/src/services/dataTransferService';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import Constants from 'expo-constants';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

// ── Error Boundary — catches silent render crashes ──────────────────────────
class SettingsErrorBoundary extends Component<{ children: ReactNode; colors: ThemeColors }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (__DEV__) console.error('[SettingsScreen] RENDER CRASH:', error.message, info.componentStack);
  }

  render() {
    const { colors } = this.props;
    if (this.state.error) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, backgroundColor: colors.offWhite }}>
          <Text style={{ ...Typography.bodyLead, fontFamily: FontFamily.bold, color: colors.red, marginBottom: Spacing.sm }}>Settings crashed</Text>
          <Text style={{ ...Typography.captionSmall, color: colors.secondaryText, textAlign: 'center' }}>Unable to process. Please restart the app and try again.</Text>
          <TouchableOpacity
            onPress={() => this.setState({ error: null })}
            style={{ marginTop: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.mld, backgroundColor: colors.card2, borderRadius: BorderRadius.sm }}
          >
            <Text style={{ ...Typography.bodySmall, color: colors.primaryText }}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function SettingsScreenWithBoundary() {
  const { colors } = useTheme();
  return (
    <SettingsErrorBoundary colors={colors}>
      <SettingsScreenInner />
    </SettingsErrorBoundary>
  );
}

function SettingsScreenInner() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const { setFABAction } = useFAB();
  const handleScroll = useHideTabBarOnScroll();
  const { refreshSubjects } = useSubjects();
  const { reboot } = useBoot();
  const { alert } = useAlert();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const guardedNav = useDebouncePress(useCallback((cb: () => void) => {
    cb();
  }, []), 500);

  useFocusEffect(
    useCallback(() => {
      perf.end('nav:home→settings');
      setFABAction(null);
    }, [setFABAction])
  );

  const handleExport = useDebouncePress(async () => {
    setExporting(true);
    try {
      await exportAllData();
    } catch {
      alert('Export Failed', 'Unable to export your data. Please try again.');
    } finally {
      setExporting(false);
    }
  });

  const handleImport = useDebouncePress(async () => {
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
                reboot();
                alert('Success', 'Your data has been imported successfully.');
              } else {
                alert('Import Failed', result.error ?? 'Unable to import your data. Please try again.');
              }
            },
          },
        ]
      );
    } catch {
      setImporting(false);
      alert('Import Failed', 'Could not read the selected file.');
    }
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: ms(72, 0.3) + Math.max(bottomInset, Spacing.smd) + Spacing.md }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={true}
        bounces={false}
        overScrollMode="never"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <Text style={styles.pageTitle}>Settings</Text>

        {/* ── Account section ── */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/account'))}
            activeOpacity={0.6}
            testID="settings.row.account"
            accessibilityRole="button"
            accessibilityLabel="Account"
          >
            <View style={styles.rowLeft}>
              <User size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Account</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/manage-subjects'))}
            activeOpacity={0.6}
            testID="settings.row.manage-subjects"
            accessibilityRole="button"
            accessibilityLabel="Manage Subjects"
          >
            <View style={styles.rowLeft}>
              <BookOpen size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Manage Subjects</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/credits'))}
            activeOpacity={0.6}
            testID="settings.row.credits"
            accessibilityRole="button"
            accessibilityLabel="Credits and Purchases"
          >
            <View style={styles.rowLeft}>
              <Sparkle size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Credits & Purchases</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/customization'))}
            activeOpacity={0.6}
            testID="settings.row.customization"
            accessibilityRole="button"
            accessibilityLabel="Customization"
          >
            <View style={styles.rowLeft}>
              <Palette size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Customization</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>
        </View>

        {/* ── Data section ── */}
        <Text style={styles.sectionLabel}>DATA</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={handleExport}
            disabled={exporting || importing}
            activeOpacity={0.6}
            testID="settings.row.export"
            accessibilityRole="button"
            accessibilityLabel="Export Data"
          >
            <View style={styles.rowLeft}>
              <Download size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Export Data</Text>
            </View>
            {exporting ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={16} color={colors.grayDark} weight="bold" />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={handleImport}
            disabled={exporting || importing}
            activeOpacity={0.6}
            testID="settings.row.import"
            accessibilityRole="button"
            accessibilityLabel="Import Data"
          >
            <View style={styles.rowLeft}>
              <Upload size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Import Data</Text>
            </View>
            {importing ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={16} color={colors.grayDark} weight="bold" />
            )}
          </TouchableOpacity>
        </View>

        {/* ── Support section ── */}
        <Text style={styles.sectionLabel}>SUPPORT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/help-feedback'))}
            activeOpacity={0.6}
            testID="settings.row.help"
            accessibilityRole="button"
            accessibilityLabel="Help and Feedback"
          >
            <View style={styles.rowLeft}>
              <Question size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Help & Feedback</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>
        </View>

        {/* ── Legal section ── */}
        <Text style={styles.sectionLabel}>LEGAL</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/terms' as any))}
            activeOpacity={0.6}
            testID="settings.row.terms"
            accessibilityRole="button"
            accessibilityLabel="Terms of Service"
          >
            <View style={styles.rowLeft}>
              <FileText size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Terms of Service</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/privacy' as any))}
            activeOpacity={0.6}
            testID="settings.row.privacy"
            accessibilityRole="button"
            accessibilityLabel="Privacy Policy"
          >
            <View style={styles.rowLeft}>
              <ShieldCheck size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Privacy Policy</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>
        </View>

        {/* ── Footer ── */}
        <View style={styles.footer}>
          <Text style={styles.versionText}>Recall v{APP_VERSION}</Text>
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
      paddingBottom: Spacing.xxl,
    },
    pageTitle: {
      ...Typography.h1,
      color: colors.primaryText,
      marginTop: Spacing.md,
      marginBottom: Spacing.sm,
    },

    // Section labels
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },

    // Grouped card
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
    },

    // Rows inside cards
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
      color: colors.primaryText,
    },

    // Footer
    footer: {
      marginTop: Spacing.xl,
      alignItems: 'center',
      paddingBottom: Spacing.lg,
    },
    versionText: {
      ...Typography.captionSmall,
      color: colors.grayDark,
    },
  });
