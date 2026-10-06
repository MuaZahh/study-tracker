import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

export default function TermsScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Terms of Service</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + Spacing.xl }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        <Text style={styles.lastUpdated}>Last updated: March 26, 2026</Text>

        <Text style={styles.sectionTitle}>1. Acceptance</Text>
        <Text style={styles.body}>
          By using Recall, you agree to these terms. If you don't agree, don't use the app.
        </Text>

        <Text style={styles.sectionTitle}>2. Account</Text>
        <Text style={styles.body}>
          You must be 13 or older to create an account. You are responsible for keeping your account secure. One account per person. We may suspend accounts that violate these terms.
        </Text>

        <Text style={styles.sectionTitle}>3. Subscription & Credits</Text>
        <Text style={styles.body}>
          Recall+ is an auto-renewing subscription offered on a weekly or monthly billing period. Each subscription renews automatically at the end of its billing period unless cancelled at least 24 hours before renewal. AI credit packs are one-time consumable purchases and are non-refundable once used.{'\n\n'}
          Free tier includes 5 credits per month. Flashcard generation costs 1 credit, AI insight generation costs 2 credits. Recall+ includes 40 flashcard generations per month, 4 AI insights per week, and access to premium themes.{'\n\n'}
          Subscriptions are managed through Google Play or the App Store. You can cancel anytime through your store's subscription settings. Cancellation stops auto-renewal but retains access until the end of the current billing period.
        </Text>

        <Text style={styles.sectionTitle}>4. AI Features</Text>
        <Text style={styles.body}>
          AI-generated flashcards and insights are provided as study aids only. AI content may contain errors — always verify with your course materials. We do not guarantee AI accuracy or exam outcomes.
        </Text>

        <Text style={styles.sectionTitle}>5. Your Data</Text>
        <Text style={styles.body}>
          You own your study data including subjects, chapters, flashcards, and notes. You can export your data at any time via Settings. You can delete your account and all associated data at any time.
        </Text>

        <Text style={styles.sectionTitle}>6. Prohibited Use</Text>
        <Text style={styles.body}>
          Do not share accounts, attempt to manipulate credit balances, reverse-engineer the app, or use the AI features to generate harmful content.
        </Text>

        <Text style={styles.sectionTitle}>7. Limitation of Liability</Text>
        <Text style={styles.body}>
          Recall is provided "as is" without warranty of any kind. We are not liable for exam results, data loss, or service interruptions.
        </Text>

        <Text style={styles.sectionTitle}>8. Changes</Text>
        <Text style={styles.body}>
          We may update these terms from time to time. Continued use of the app after changes are posted constitutes acceptance of the updated terms.
        </Text>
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
      paddingVertical: sh(12),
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
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: Spacing.mld,
      paddingBottom: sh(60),
    },
    lastUpdated: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginBottom: sh(20),
    },
    sectionTitle: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      marginTop: sh(20),
      marginBottom: sh(8),
    },
    body: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
    },
  });
