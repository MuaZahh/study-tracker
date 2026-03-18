import React, { useState, useMemo, useCallback, useRef, Component, type ReactNode, type ErrorInfo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import {
  User, Question, CaretRight, Download, Upload,
  BookOpen, Wrench, Sparkle, CalendarBlank, ChartLineUp,
} from 'phosphor-react-native';
import { useFAB } from '@/src/components/common/FABContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { perf } from '@/src/lib/perf';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useBoot } from '@/src/lib/BootContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { sh } from '@/src/constants/responsive';
import { exportAllData, pickAndReadFile, importData } from '@/src/services/dataTransferService';
import Constants from 'expo-constants';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

// ── Error Boundary — catches silent render crashes ──────────────────────────
class SettingsErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[SettingsScreen] RENDER CRASH:', error.message, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#0B0E14' }}>
          <Text style={{ color: '#EF4444', fontSize: 16, fontWeight: '700', marginBottom: 8 }}>Settings crashed</Text>
          <Text style={{ color: '#9CA3AF', fontSize: 13, textAlign: 'center' }}>{this.state.error.message}</Text>
          <TouchableOpacity
            onPress={() => this.setState({ error: null })}
            style={{ marginTop: 16, paddingVertical: 10, paddingHorizontal: 20, backgroundColor: '#1D2430', borderRadius: 8 }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 14 }}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function SettingsScreenWithBoundary() {
  return (
    <SettingsErrorBoundary>
      <SettingsScreenInner />
    </SettingsErrorBoundary>
  );
}

function SettingsScreenInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { setFABAction } = useFAB();
  const { refreshSubjects } = useSubjects();
  const { reboot } = useBoot();
  const { alert } = useAlert();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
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
                reboot();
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
        <Text style={styles.pageTitle}>Settings</Text>

        {/* ── Account section ── */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/account'))}
            activeOpacity={0.6}
            testID="settings.row.account"
          >
            <View style={styles.rowLeft}>
              <User size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Account</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/manage-subjects'))}
            activeOpacity={0.6}
            testID="settings.row.manage-subjects"
          >
            <View style={styles.rowLeft}>
              <BookOpen size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Manage Subjects</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/credits'))}
            activeOpacity={0.6}
            testID="settings.row.credits"
          >
            <View style={styles.rowLeft}>
              <Sparkle size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Credits & Purchases</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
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
          >
            <View style={styles.rowLeft}>
              <Download size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Export Data</Text>
            </View>
            {exporting ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={16} color={colors.grayDark} />
            )}
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={handleImport}
            disabled={exporting || importing}
            activeOpacity={0.6}
            testID="settings.row.import"
          >
            <View style={styles.rowLeft}>
              <Upload size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Import Data</Text>
            </View>
            {importing ? (
              <ActivityIndicator size="small" color={colors.gray} />
            ) : (
              <CaretRight size={16} color={colors.grayDark} />
            )}
          </TouchableOpacity>
        </View>

        {/* ── Tools section ── */}
        <Text style={styles.sectionLabel}>TOOLS</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/todays-plan'))}
            activeOpacity={0.6}
            testID="settings.row.todays-plan"
          >
            <View style={styles.rowLeft}>
              <CalendarBlank size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Today's Plan</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => guardedNav(() => router.push('/(tabs)/settings/insights-dashboard'))}
            activeOpacity={0.6}
            testID="settings.row.insights"
          >
            <View style={styles.rowLeft}>
              <ChartLineUp size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Study Insights</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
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
          >
            <View style={styles.rowLeft}>
              <Question size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Help & Feedback</Text>
            </View>
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>
        </View>

        {/* ── Dev Tools ── */}
        {__DEV__ && (
          <>
            <Text style={styles.sectionLabel}>DEV TOOLS</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => guardedNav(() => router.push('/(tabs)/settings/performance' as any))}
                activeOpacity={0.6}
              >
                <View style={styles.rowLeft}>
                  <Wrench size={22} color={colors.secondaryText} />
                  <Text style={styles.rowLabel}>Performance</Text>
                </View>
                <CaretRight size={16} color={colors.grayDark} />
              </TouchableOpacity>
            </View>
          </>
        )}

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
      paddingBottom: sh(120),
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
      color: colors.gray,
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
    rowHint: {
      ...Typography.captionSmall,
      color: colors.gray,
      marginTop: 1,
    },

    // Inset divider inside cards
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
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
