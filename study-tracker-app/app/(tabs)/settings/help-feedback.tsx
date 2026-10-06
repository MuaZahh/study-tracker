import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, Share, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, Envelope, Star, ShareNetwork, ArrowSquareOut, Question } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

const FAQ_ITEMS = [
  {
    question: 'How does Spaced Repetition work?',
    answer: 'When you create a study session, the app automatically schedules revisions at increasing intervals (e.g., 1 day, 3 days, 1 week, 2 weeks) to help you combat the forgetting curve.',
  },
  {
    question: 'Can I export my data?',
    answer: 'Yes! Go to Settings → Export Data to save a backup of all your subjects, chapters, study sessions, past papers, and flashcards as a JSON file.',
  },
  {
    question: 'What are flashcards for?',
    answer: 'Flashcards let you create quick-review cards for key concepts within each subject. Tap to flip between the question and answer sides.',
  },
  {
    question: 'How do difficult chapters work?',
    answer: 'When logging a past paper, you can mark chapters you struggled with. The app tracks these across papers to highlight your weakest areas and prioritize revision.',
  },
];

export default function HelpFeedbackScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  const handleSendFeedback = useDebouncePress(async () => {
    try {
      const url = 'mailto:recall.hotline@gmail.com?subject=Recall%20Feedback';
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        alert('No Email App', 'Please install an email app or email us at recall.hotline@gmail.com.');
        return;
      }
      await Linking.openURL(url);
    } catch {
      alert('Can\'t Open Email', 'Could not open your email app. You can email us directly at support@recallapp.com.');
    }
  });

  const handleRateApp = useDebouncePress(async () => {
    try {
      // TODO: Replace with actual App Store link
      const storeUrl = Platform.select({
        ios: 'https://apps.apple.com/app/id000000000',
        default: 'https://play.google.com/store/apps/details?id=com.muazah.studytrackerapp',
      });
      await Linking.openURL(storeUrl!);
    } catch {
      alert('Can\'t Open Store', 'Could not open the app store. Please try again.');
    }
  });

  const handleShareApp = useDebouncePress(async () => {
    try {
      await Share.share({
        message: 'Check out Recall — it helps you study smarter with spaced repetition and past paper tracking!',
      });
    } catch {
      // User dismissed share dialog — not a real error
    }
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Help & Feedback</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {/* Getting Started guide */}
        <Text style={styles.sectionLabel}>HOW TO USE</Text>
        <View style={styles.guideCard}>
          <Text style={styles.guideTitle}>Getting Started</Text>
          <Text style={styles.guideStep}>1. Add your subjects and their chapters</Text>
          <Text style={styles.guideStep}>2. Create study sessions — revisions are auto-scheduled</Text>
          <Text style={styles.guideStep}>3. Log past papers and mark difficult chapters</Text>
          <Text style={styles.guideStep}>4. Use flashcards for quick concept review</Text>
          <Text style={styles.guideStep}>5. Check Insights for performance recommendations</Text>
        </View>

        {/* FAQ */}
        <Text style={styles.sectionLabel}>FAQ</Text>
        {FAQ_ITEMS.map((faq, index) => (
          <View key={index} style={styles.faqCard}>
            <View style={styles.faqHeader}>
              <Question size={16} color={colors.accent} />
              <Text style={styles.faqQuestion}>{faq.question}</Text>
            </View>
            <Text style={styles.faqAnswer}>{faq.answer}</Text>
          </View>
        ))}

        {/* Feedback */}
        <Text style={styles.sectionLabel}>FEEDBACK</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={handleSendFeedback} activeOpacity={0.6}>
            <View style={styles.rowLeft}>
              <Envelope size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Send Feedback</Text>
            </View>
            <ArrowSquareOut size={16} color={colors.secondaryText} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={handleRateApp} activeOpacity={0.6}>
            <View style={styles.rowLeft}>
              <Star size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>{Platform.OS === 'android' ? 'Rate on Play Store' : 'Rate on App Store'}</Text>
            </View>
            <ArrowSquareOut size={16} color={colors.secondaryText} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={handleShareApp} activeOpacity={0.6}>
            <View style={styles.rowLeft}>
              <ShareNetwork size={18} color={colors.secondaryText} />
              <Text style={styles.rowLabel}>Share App</Text>
            </View>
            <ArrowSquareOut size={16} color={colors.secondaryText} />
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
      paddingBottom: sh(120),
    },

    // Section labels — matches settings index pattern
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },

    // Getting Started guide
    guideCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
    },
    guideTitle: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    guideStep: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      lineHeight: ms(22, 0.3),
      paddingVertical: sh(3),
    },

    // FAQ cards
    faqCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginBottom: Spacing.sm,
    },
    faqHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.xs,
    },
    faqQuestion: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
    },
    faqAnswer: {
      ...Typography.body,
      color: colors.secondaryText,
      lineHeight: ms(20, 0.3),
      paddingLeft: Spacing.lg,
    },

    // Grouped card for links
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
  });
