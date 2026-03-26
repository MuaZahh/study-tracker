import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {Rocket} from 'phosphor-react-native';
import * as Sentry from '@sentry/react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { completeOnboarding } from '@/src/services/supabaseService';
import { supabase } from '@/src/lib/supabase';
import { getSubject } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { getGMTOffset } from '@/src/constants/timezones';

function toUserMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('User already registered')) return 'An account with this email already exists.';
  if (msg.includes('Password should be')) return 'Password does not meet requirements.';
  if (msg.includes('row-level security')) return 'Unable to complete setup. Please try again.';
  return 'Unable to complete setup. Please try again.';
}

type Status = 'saving' | 'done' | 'error';

export default function Step4CompleteScreen() {
    const { data, updateData } = useOnboarding();
    const { signUp, setOnboarded, setPendingOAuthFlow } = useAuth();
    const { colors } = useTheme();
    const router = useRouter();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [status, setStatus] = useState<Status>('saving');
    const [errorMsg, setErrorMsg] = useState('');
    const savingRef = useRef(false);

    // Compute summary stats from onboarding data
    const summaryStats = useMemo(() => {
        let totalChapters = 0;
        data.selectedSubjects.forEach(sel => {
            const subjectDef = getSubject(sel.boardId, sel.tierId, sel.subjectId);
            totalChapters += subjectDef?.chapters?.length ?? 0;
        });

        const tz = data.timezoneOffset;
        const tzLabel = tz ? getGMTOffset(tz) : null;

        return {
            subjectCount: data.selectedSubjects.length,
            chapterCount: totalChapters,
            timezone: tzLabel,
        };
    }, [data]);

    useEffect(() => {
        saveOnboardingData();
    }, []);

    const saveOnboardingData = async () => {
        if (savingRef.current) return;
        savingRef.current = true;
        try {
            setStatus('saving');

            // If critical onboarding data is missing (e.g. app reloaded, state lost),
            // redirect back to step 1 to restart the flow.
            // Note: selectedSubjects CAN be empty (user tapped "skip for now").
            if (!data.timezoneOffset) {
                savingRef.current = false;
                router.replace('/(auth)/onboarding/step1-boards');
                return;
            }

            // Only create an account for email sign-up.
            // Google users are already authenticated (session exists from OAuth).
            // Check session directly instead of relying on isGoogleAuth flag (which can be lost on reload).
            const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
            if (sessionError) throw new Error('Unable to verify your session. Please go back and try again.');
            const alreadyAuthenticated = !!currentSession;
            if (__DEV__) console.log('[step4] alreadyAuthenticated:', alreadyAuthenticated, 'isGoogleAuth:', data.isGoogleAuth, 'credentials:', !!data.credentials);
            if (!alreadyAuthenticated) {
                const creds = data.credentials;
                if (!creds) throw new Error('Your sign-up details were lost. Please start over.');
                try {
                    await signUp(creds.email, creds.password, creds.fullName);
                    // Clear password from memory after sign-up
                    updateData({ credentials: null });
                } catch (err: any) {
                    const msg = err?.message ?? '';
                    if (msg.toLowerCase().includes('already registered')) {
                        throw new Error('An account with this email already exists. Please go back and sign in instead.');
                    }
                    throw err;
                }
            }

            // Wait for the profile row (created by DB trigger after sign-up) to exist
            const { data: { user }, error: getUserError } = await supabase.auth.getUser();
            if (getUserError) throw new Error('Something went wrong during setup. Please go back and try again.');
            if (!user) throw new Error('Not authenticated. Please go back and try again.');
            let profileFound = false;
            for (let i = 0; i < 10; i++) {
                const { data: profile, error: profileError } = await supabase
                    .from('profiles')
                    .select('id')
                    .eq('id', user.id)
                    .single();
                if (profileError && profileError.code !== 'PGRST116') {
                    throw new Error('Unable to complete setup. Please try again.');
                }
                if (profile) { profileFound = true; break; }
                await new Promise(r => setTimeout(r, 500));
            }
            if (!profileFound) throw new Error('Setup is taking longer than expected. Please try again.');

            // Save onboarding data (user is already authenticated from sign-up screen)
            const subjectPayloads = data.selectedSubjects.map(sel => {
                const subjectDef = getSubject(sel.boardId, sel.tierId, sel.subjectId);
                return {
                    boardId: sel.boardId,
                    tierId: sel.tierId,
                    subjectId: sel.subjectId,
                    subjectName: subjectDef?.name ?? sel.subjectId,
                    syllabusYear: subjectDef?.syllabusYear,
                    chapters: subjectDef?.chapters ?? [],
                };
            });

            await completeOnboarding(subjectPayloads, data.timezoneOffset, data.weeklyGoalHours);

            // setOnboarded(true) is called in handleGoHome — not here — so the
            // user sees the "done" screen before the routing effect redirects.
            setStatus('done');
        } catch (err: any) {
            if (__DEV__) console.error('Onboarding save error:', err);
            Sentry.captureException(err);
            setErrorMsg(toUserMessage(err));
            setStatus('error');
            savingRef.current = false; // Allow retry
        }
    };

    const handleGoHome = useDebouncePress(() => {
        // Mark as onboarded in AuthContext BEFORE navigating — otherwise
        // the routing effect sees session+!onboarded and redirects back to onboarding.
        setOnboarded(true);
        setPendingOAuthFlow(false);
        router.replace('/(tabs)' as any);
    });

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.content}>
                {status === 'saving' && (
                    <>
                        <ActivityIndicator size="large" color={colors.accent} />
                        <Text style={styles.loadingText}>Setting up Recall...</Text>
                    </>
                )}

                {status === 'done' && (
                    <>
                        <View style={styles.iconCircle}>
                            <Rocket size={48} color={colors.primaryText} />
                        </View>
                        <Text style={styles.heroTitle}>You're all set!</Text>
                        <Text style={styles.heroSubtitle}>
                            Your subjects and chapters are ready to go. Time to start crushing those exams.
                        </Text>

                        {/* Summary pills */}
                        <View style={styles.summaryRow}>
                            {summaryStats.subjectCount > 0 && (
                                <View style={styles.summaryPill}>
                                    <View style={styles.summaryDot} />
                                    <Text style={styles.summaryText}>
                                        {summaryStats.subjectCount} subject{summaryStats.subjectCount !== 1 ? 's' : ''}
                                    </Text>
                                </View>
                            )}
                            {summaryStats.chapterCount > 0 && (
                                <View style={styles.summaryPill}>
                                    <View style={styles.summaryDot} />
                                    <Text style={styles.summaryText}>
                                        {summaryStats.chapterCount} chapter{summaryStats.chapterCount !== 1 ? 's' : ''}
                                    </Text>
                                </View>
                            )}
                            {summaryStats.timezone && (
                                <View style={styles.summaryPill}>
                                    <View style={styles.summaryDot} />
                                    <Text style={styles.summaryText}>{summaryStats.timezone}</Text>
                                </View>
                            )}
                        </View>
                    </>
                )}

                {status === 'error' && (
                    <>
                        <Text style={styles.errorTitle}>Setup Failed</Text>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                        <TouchableOpacity
                            style={[styles.button, { backgroundColor: colors.destructiveRed }]}
                            onPress={saveOnboardingData}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel="Retry setup"
                            testID="onboarding-complete.button.retry"
                        >
                            <Text style={styles.buttonText}>Try Again</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>

            {status === 'done' && (
                <View style={styles.footer}>
                    <TouchableOpacity
                        style={styles.button}
                        onPress={handleGoHome}
                        activeOpacity={0.8}
                        testID="onboarding-complete.button.start"
                        accessibilityRole="button"
                        accessibilityLabel="Get started"
                    >
                        <Text style={styles.buttonText}>Let's crush it!</Text>
                    </TouchableOpacity>
                </View>
            )}
        </SafeAreaView>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: colors.offWhite,
        },
        content: {
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: Spacing.xxl,
        },
        iconCircle: {
            width: 96,
            height: 96,
            borderRadius: BorderRadius.full,
            backgroundColor: colors.successGreen,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: Spacing.xl,
        },
        heroTitle: {
            ...Typography.h1,
            color: colors.primaryText,
            textAlign: 'center',
            marginBottom: Spacing.sm,
        },
        heroSubtitle: {
            ...Typography.body,
            color: colors.secondaryText,
            textAlign: 'center',
            lineHeight: ms(24, 0.3),
        },
        summaryRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: Spacing.sm,
            marginTop: Spacing.lg,
        },
        summaryPill: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card,
            borderRadius: BorderRadius.full,
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.smd,
            gap: Spacing.sm,
        },
        summaryDot: {
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.successGreen,
        },
        summaryText: {
            ...Typography.bodySmall,
            color: colors.secondaryText,
        },
        loadingText: {
            ...Typography.body,
            color: colors.secondaryText,
            marginTop: Spacing.lg,
            textAlign: 'center',
        },
        errorTitle: {
            ...Typography.h1,
            color: colors.destructiveRed,
            marginBottom: Spacing.sm,
        },
        errorText: {
            ...Typography.body,
            color: colors.secondaryText,
            textAlign: 'center',
            marginBottom: Spacing.xl,
        },
        footer: {
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            backgroundColor: colors.offWhite,
        },
        button: {
            backgroundColor: colors.accent,
            borderRadius: BorderRadius.md,
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: Spacing.xs,
        },
        buttonText: {
            ...Typography.button,
            color: colors.accentText,
        },
    });
