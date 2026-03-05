import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Mail, Star, ExternalLink, HelpCircle } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

export default function HelpFeedbackScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const handleSendFeedback = () => {
        // E.g. simple mailto link
        Linking.openURL('mailto:support@studytracker.com?subject=Study%20Tracker%20Feedback');
    };

    const handleRateApp = () => {
        // Replace with actual App Store / Play Store link later
        alert('Rate the App functionality will link to the App Store!');
    };

    return (
        <View style={[styles.outerContainer, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Help & Feedback</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Quick Guide / How to Use */}
                <Text style={styles.sectionTitle}>How to Use</Text>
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
                <Text style={styles.sectionTitle}>Support</Text>

                <TouchableOpacity style={styles.row} onPress={handleSendFeedback} activeOpacity={0.6}>
                    <View style={styles.rowLeft}>
                        <Mail size={20} color={colors.primaryText} />
                        <Text style={styles.rowLabel}>Send Feedback</Text>
                    </View>
                    <ExternalLink size={18} color={colors.secondaryText} />
                </TouchableOpacity>

                <TouchableOpacity style={[styles.row, { marginTop: Spacing.sm }]} onPress={handleRateApp} activeOpacity={0.6}>
                    <View style={styles.rowLeft}>
                        <Star size={20} color={colors.primaryText} />
                        <Text style={styles.rowLabel}>Rate the App</Text>
                    </View>
                    <ExternalLink size={18} color={colors.secondaryText} />
                </TouchableOpacity>

                {/* FAQ - (Optional static info) */}
                <Text style={styles.sectionTitle}>FAQ</Text>
                <View style={styles.faqCard}>
                    <View style={styles.faqHeader}>
                        <HelpCircle size={18} color={colors.focusBlue} />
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
        outerContainer: {
            flex: 1,
            backgroundColor: colors.offWhite,
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.white,
        },
        backButton: {
            padding: Spacing.xs,
        },
        headerTitle: {
            ...Typography.h3,
            color: colors.primaryText,
        },
        scrollView: {
            flex: 1,
        },
        scrollContent: {
            padding: Spacing.md,
            paddingBottom: sh(100), // clear bottom area safely
        },
        sectionTitle: {
            ...Typography.bodyBold,
            color: colors.primaryText,
            marginTop: Spacing.lg,
            marginBottom: Spacing.sm,
            paddingHorizontal: Spacing.xs,
        },
        // Guide Custom styling
        guideCard: {
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            borderWidth: 1,
            borderColor: colors.border,
        },
        guideTitle: {
            ...Typography.bodyBold,
            color: colors.primaryText,
            marginBottom: Spacing.sm,
        },
        guideText: {
            ...Typography.body,
            color: colors.secondaryText,
            lineHeight: ms(24),
        },
        // Standard row styling for buttons
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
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
        // FAQ styling
        faqCard: {
            backgroundColor: colors.white,
            borderRadius: BorderRadius.md,
            padding: Spacing.md,
            borderWidth: 1,
            borderColor: colors.border,
        },
        faqHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.xs,
            marginBottom: Spacing.xs,
        },
        faqQuestion: {
            ...Typography.bodyBold,
            color: colors.primaryText,
        },
        faqAnswer: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
            lineHeight: ms(20),
        },
    });
