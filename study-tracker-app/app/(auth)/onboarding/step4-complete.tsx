import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Rocket } from 'lucide-react-native';
import { useOnboarding } from '@/src/components/onboarding/OnboardingContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { completeOnboarding } from '@/src/services/supabaseService';
import { supabase } from '@/src/lib/supabase';
import { getSubject } from '@/src/data/onboarding/curriculums';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import StepProgressBar from '@/src/components/onboarding/StepProgressBar';

type Status = 'saving' | 'done' | 'error';

export default function Step4CompleteScreen() {
    const router = useRouter();
    const { data } = useOnboarding();
    const { signUp, signIn, setOnboarded } = useAuth();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [status, setStatus] = useState<Status>('saving');
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        createAccountAndSave();
    }, []);

    const createAccountAndSave = async () => {
        try {
            setStatus('saving');

            // 1. Create the account (or sign in if it already exists from a previous attempt)
            if (!data.credentials) throw new Error('Missing sign-up credentials.');
            try {
                await signUp(
                    data.credentials.email,
                    data.credentials.password,
                    data.credentials.fullName
                );
            } catch (signUpErr: any) {
                if (signUpErr?.message?.toLowerCase().includes('already registered')) {
                    try {
                        await signIn(data.credentials.email, data.credentials.password);
                    } catch {
                        throw new Error(
                            'An account with this email already exists but the password does not match. Please go back and sign in instead.'
                        );
                    }
                } else {
                    throw signUpErr;
                }
            }

            // 2. Wait for the profile row (created by DB trigger) to exist
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated after sign-up.');
            let profileFound = false;
            for (let i = 0; i < 10; i++) {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('id')
                    .eq('id', user.id)
                    .single();
                if (profile) { profileFound = true; break; }
                await new Promise(r => setTimeout(r, 500));
            }
            if (!profileFound) throw new Error('Profile setup timed out. Please try again.');

            // 3. Now save onboarding data (user is authenticated)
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

            await completeOnboarding(subjectPayloads, data.timezoneOffset);

            setOnboarded(true);
            setStatus('done');
        } catch (err: any) {
            console.error('Onboarding save error:', err);
            setErrorMsg(err.message ?? 'Something went wrong. Please try again.');
            setStatus('error');
        }
    };

    const handleGoHome = () => {
        router.replace('/(tabs)' as any);
    };

    return (
        <SafeAreaView style={styles.container}>
            <StepProgressBar currentStep={4} />

            <View style={styles.content}>
                {status === 'saving' && (
                    <>
                        <ActivityIndicator size="large" color={colors.focusBlue} />
                        <Text style={styles.loadingText}>Setting up your study tracker...</Text>
                    </>
                )}

                {status === 'done' && (
                    <>
                        <View style={styles.iconCircle}>
                            <Rocket size={48} color="#FFF" />
                        </View>
                        <Text style={styles.heroTitle}>You're all set!</Text>
                        <Text style={styles.heroSubtitle}>
                            Your subjects and chapters are ready to go. Time to start crushing those exams.
                        </Text>
                    </>
                )}

                {status === 'error' && (
                    <>
                        <Text style={styles.errorTitle}>Oops!</Text>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                        <TouchableOpacity
                            style={[styles.button, { backgroundColor: colors.destructiveRed }]}
                            onPress={createAccountAndSave}
                            activeOpacity={0.8}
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
                    >
                        <Text style={styles.buttonText}>Let's crush it! 🚀</Text>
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
            paddingHorizontal: Spacing.lg * 2,
        },
        iconCircle: {
            width: 96,
            height: 96,
            borderRadius: 48,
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
            lineHeight: 24,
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
            backgroundColor: colors.focusBlue,
            borderRadius: BorderRadius.md,
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: Spacing.xs,
        },
        buttonText: {
            ...Typography.button,
            color: '#FFF',
        },
    });
