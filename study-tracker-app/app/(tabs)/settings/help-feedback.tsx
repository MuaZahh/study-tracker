import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretLeft, Envelope, Star, ArrowSquareOut, Question} from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors, Shadows } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

export default function HelpFeedbackScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleSendFeedback = () => {
    Linking.openURL('mailto:support@studytracker.com?subject=Study%20Tracker%20Feedback');
  };

  const handleRateApp = () => {
    alert('Rate the App functionality will link to the App Store!');
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title}>Help & Feedback</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Quick Guide */}
        <Text style={styles.sectionTitle}>HOW TO USE</Text>
        <View style={styles.guideCard}>
          <Text style={styles.guideTitle}>Getting Started</Text>
          <Text style={styles.guideText}>
            • Add subjects and their chapters.{'\n'}
            • Create study sessions with spaced repetition.{'\n'}
            • Log your past papers and select difficult chapters.{'\n'}
            • Check the Insights tab for performance metrics and smart recommendations.
          </Text>
        </View>

        {/* Contact & Support */}
        <Text style={styles.sectionTitle}>SUPPORT</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={handleSendFeedback} activeOpacity={0.6}>
            <View style={styles.rowLeft}>
              <Envelope size={20} color={colors.primaryText} />
              <Text style={styles.rowLabel}>Send Feedback</Text>
            </View>
            <ArrowSquareOut size={18} color={colors.secondaryText} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={handleRateApp} activeOpacity={0.6}>
            <View style={styles.rowLeft}>
              <Star size={20} color={colors.primaryText} />
              <Text style={styles.rowLabel}>Rate the App</Text>
            </View>
            <ArrowSquareOut size={18} color={colors.secondaryText} />
          </TouchableOpacity>
        </View>

        {/* FAQ */}
        <Text style={styles.sectionTitle}>FAQ</Text>

        <View style={styles.faqCard}>
          <View style={styles.faqHeader}>
            <Question size={18} color={colors.accent} />
            <Text style={styles.faqQuestion}>How does Spaced Repetition work?</Text>
          </View>
          <Text style={styles.faqAnswer}>
            When you create a study session, the app automatically schedules revisions at increasing intervals (e.g., 1 day, 3 days, 1 week, 2 weeks) to help you combat the forgetting curve.
          </Text>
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
    title: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      padding: Spacing.md,
      paddingBottom: sh(100),
    },
    sectionTitle: {
      ...Typography.overline,
      color: colors.gray,
      marginTop: Spacing.lg,
      marginBottom: Spacing.sm,
      paddingHorizontal: Spacing.xs,
    },
    guideCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Shadows.card,
    },
    guideTitle: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    guideText: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(24),
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      ...Shadows.card,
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
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
    },
    faqCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Shadows.card,
    },
    faqHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      marginBottom: Spacing.xs,
    },
    faqQuestion: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    faqAnswer: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      lineHeight: ms(20),
    },
  });
