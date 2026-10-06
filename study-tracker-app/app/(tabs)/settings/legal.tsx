import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh, sw } from '@/src/constants/responsive';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

type Tab = 'terms' | 'privacy';

export default function LegalScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<Tab>('terms');
  const handleScroll = useHideTabBarOnScroll();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Legal</Text>
        <View style={styles.backButton} />
      </View>

      {/* Tab selector */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'terms' && styles.tabActive]}
          onPress={() => setActiveTab('terms')}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'terms' && styles.tabTextActive]}>
            Terms of Service
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'privacy' && styles.tabActive]}
          onPress={() => setActiveTab('privacy')}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'privacy' && styles.tabTextActive]}>
            Privacy Policy
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {activeTab === 'terms' ? <TermsContent styles={styles} /> : <PrivacyContent styles={styles} />}
      </ScrollView>
    </View>
  );
}

function TermsContent({ styles }: { styles: ReturnType<typeof createStyles> }) {
  return (
    <>
      <Text style={styles.lastUpdated}>Last updated: March 22, 2026</Text>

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
        Recall+ is an auto-renewing subscription offered on a weekly or monthly billing period. Each subscription renews automatically at the end of its billing period unless cancelled at least 24 hours before renewal. Prices are shown in your local currency at the point of purchase in Google Play or the App Store. AI credit packs are one-time consumable purchases and are non-refundable once used.{'\n\n'}
        Free tier includes 5 credits per month. Flashcard generation costs 1 credit; AI insight generation costs 2 credits. Recall+ includes 40 AI flashcard generations per month, 4 AI insights per week, and access to premium themes.{'\n\n'}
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
        Recall is provided "as is" without warranty of any kind. We are not liable for exam results, data loss, or service interruptions. Our maximum liability is limited to the amount you have paid us in the preceding 12 months.
      </Text>

      <Text style={styles.sectionTitle}>8. Changes</Text>
      <Text style={styles.body}>
        We may update these terms from time to time. Continued use of the app after changes are posted constitutes acceptance of the updated terms.
      </Text>
    </>
  );
}

function PrivacyContent({ styles }: { styles: ReturnType<typeof createStyles> }) {
  return (
    <>
      <Text style={styles.lastUpdated}>Last updated: March 22, 2026</Text>

      <Text style={styles.sectionTitle}>1. Data We Collect</Text>
      <Text style={styles.body}>
        <Text style={styles.bold}>Account data:</Text> Name and email address for authentication.{'\n\n'}
        <Text style={styles.bold}>Study data:</Text> Subjects, chapters, flashcards, past papers, study sessions, timer sessions, and revision schedules.{'\n\n'}
        <Text style={styles.bold}>Usage data:</Text> App interactions, feature usage, and crash reports.{'\n\n'}
        <Text style={styles.bold}>Purchase data:</Text> Subscription status and credit balance. Payment details are handled by Google Play or the App Store, not by us.
      </Text>

      <Text style={styles.sectionTitle}>2. How We Use Your Data</Text>
      <Text style={styles.body}>
        To provide and improve the app, generate personalized AI insights and flashcards, sync your data across devices, and process purchases and manage subscriptions.
      </Text>

      <Text style={styles.sectionTitle}>3. AI Processing</Text>
      <Text style={styles.body}>
        Your study data is sent to OpenAI's API to generate flashcards and insights. The data sent is limited to what is needed for generation, such as subject names, chapter names, flashcard content, and study patterns. We do not use your data to train AI models. AI-generated content is stored in your account only.
      </Text>

      <Text style={styles.sectionTitle}>4. Data Storage</Text>
      <Text style={styles.body}>
        Account and study data is stored on Supabase, hosted on AWS. Local device storage uses encrypted secure storage. All data is transmitted over HTTPS.
      </Text>

      <Text style={styles.sectionTitle}>5. Data Sharing</Text>
      <Text style={styles.body}>
        We do not sell your data. We do not share your data with advertisers. Third-party services with limited access:{'\n\n'}
        • Supabase — database hosting{'\n'}
        • OpenAI — AI generation{'\n'}
        • RevenueCat — subscription management{'\n'}
        • Google/Apple — payment processing
      </Text>

      <Text style={styles.sectionTitle}>6. Your Rights</Text>
      <Text style={styles.body}>
        You can export all your data at any time from Settings. You can delete your account and all data at any time from Settings → Account → Delete Account. Data deletion is permanent and irreversible.
      </Text>

      <Text style={styles.sectionTitle}>7. Children</Text>
      <Text style={styles.body}>
        Recall is designed for students aged 13 and older. We do not knowingly collect data from children under 13. If we learn that we have collected data from a child under 13, we will delete it promptly.
      </Text>

      <Text style={styles.sectionTitle}>8. Changes</Text>
      <Text style={styles.body}>
        We may update this policy as needed. Changes take effect when posted in the app.
      </Text>

      <Text style={styles.sectionTitle}>9. Contact</Text>
      <Text style={styles.body}>
        For questions about this policy, contact us at recall.hotline@gmail.com.
      </Text>
    </>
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

    // Tabs
    tabRow: {
      flexDirection: 'row',
      marginHorizontal: Spacing.md,
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: sh(4),
    },
    tab: {
      flex: 1,
      paddingVertical: sh(10),
      borderRadius: BorderRadius.sm,
      alignItems: 'center',
    },
    tabActive: {
      backgroundColor: colors.accent,
    },
    tabText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    tabTextActive: {
      color: colors.accentText,
    },

    // Content
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: Spacing.mld,
      paddingBottom: sh(100),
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
    bold: {
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
