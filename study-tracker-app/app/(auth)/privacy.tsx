import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

export default function PrivacyScreen() {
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
        <Text style={styles.headerTitle}>Privacy Policy</Text>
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

        <Text style={styles.sectionTitle}>1. Data We Collect</Text>
        <Text style={styles.body}>
          <Text style={styles.bold}>Account data:</Text> Name and email address for authentication.{'\n\n'}
          <Text style={styles.bold}>Study data:</Text> Subjects, chapters, flashcards, past papers, study sessions, timer sessions, and revision schedules.{'\n\n'}
          <Text style={styles.bold}>Usage data:</Text> App interactions, feature usage, and crash reports.{'\n\n'}
          <Text style={styles.bold}>Purchase data:</Text> Subscription status and credit balance. Payment details are handled by Google Play or the App Store, not by us.{'\n\n'}
          <Text style={styles.bold}>Theme preferences:</Text> Your selected theme is stored locally on your device.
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
          • RevenueCat — subscription and purchase management{'\n'}
          • Google/Apple — authentication and payment processing{'\n'}
          • Sentry — crash reporting (anonymous, no personal data)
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
    bold: {
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
  });
