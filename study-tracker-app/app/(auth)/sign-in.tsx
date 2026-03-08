import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {Envelope, Lock, Eye, EyeSlash} from 'phosphor-react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import * as SplashScreen from 'expo-splash-screen';
import * as db from '@/src/services/supabaseService';

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </Svg>
  );
}

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { colors } = useTheme();
  const { alert } = useAlert();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(false);
    setGoogleLoading(false);
  }, []));

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await db.signInWithGoogle();
      if (!result) {
        setGoogleLoading(false); // user cancelled
        return;
      }
      // AuthContext detects SIGNED_IN event and redirects automatically
      // Don't call setGoogleLoading(false) — component will unmount
    } catch (err: any) {
      setGoogleLoading(false);
      alert('Google Sign-In Failed', err.message ?? 'Something went wrong.');
    }
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      alert('Error', 'Please fill in all fields.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
    } catch (error: any) {
      alert('Sign In Failed', error.message ?? 'Something went wrong.');
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.headerArea}>
            <Text style={styles.brand}>Recall</Text>
          </View>

          <View style={styles.formArea}>
            <Text style={styles.heading}>Welcome</Text>
            <Text style={styles.subtitle}>Sign in to your account</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
              <View style={styles.inputWrapper}>
                <Envelope size={18} color={colors.secondaryText} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.grayDark}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputWrapper}>
                <Lock size={18} color={colors.secondaryText} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.grayDark}
                  secureTextEntry={!showPassword}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={styles.input}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showPassword ? (
                    <EyeSlash size={18} color={colors.secondaryText} />
                  ) : (
                    <Eye size={18} color={colors.secondaryText} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              style={styles.forgotRow}
            >
              <Text style={styles.forgotLink}>Forgot Password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleSignIn}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.accentText} />
              ) : (
                <Text style={styles.buttonText}>Sign In</Text>
              )}
            </TouchableOpacity>

            {/* OR divider */}
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google button */}
            <TouchableOpacity
              style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
              onPress={handleGoogleSignIn}
              activeOpacity={0.85}
              disabled={googleLoading}
            >
              {googleLoading ? (
                <ActivityIndicator size="small" color={colors.secondaryText} />
              ) : (
                <>
                  <GoogleLogo />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.spacer} />
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.bottomLink}>
        <Text style={styles.switchText}>
          Don't have an account?{' '}
          <Text style={styles.switchLink} onPress={() => router.replace('/(auth)/auth-choice')}>
            Sign Up
          </Text>
        </Text>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    flex: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: Spacing.lg,
    },
    headerArea: {
      paddingTop: Spacing.xl,
      paddingBottom: Spacing.sm,
    },
    brand: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    formArea: {
      paddingTop: Spacing.xl * 2,
    },
    heading: {
      ...Typography.display,
      fontSize: 36,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      marginBottom: Spacing.md,
    },
    inputGroup: {
      marginBottom: Spacing.md,
    },
    label: {
      ...Typography.bodySmall,
      color: colors.primaryText,
      marginBottom: 6,
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      gap: Spacing.smd,
    },
    input: {
      flex: 1,
      paddingVertical: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
    },
    forgotRow: {
      alignSelf: 'flex-end',
      marginBottom: Spacing.xl,
      marginTop: Spacing.xs,
    },
    forgotLink: {
      ...Typography.bodySmallBold,
      color: colors.accent,
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 2,
      alignItems: 'center',
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    buttonText: {
      ...Typography.button,
      color: colors.accentText,
    },
    divider: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: Spacing.md,
      gap: Spacing.sm,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dividerText: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    googleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md + 2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    googleButtonText: {
      ...Typography.button,
      color: colors.primaryText,
    },
    spacer: {
      flex: 1,
      minHeight: Spacing.xl,
    },
    bottomLink: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.lg,
      alignItems: 'center',
    },
    switchText: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
    },
    switchLink: {
      ...Typography.bodyBold,
      color: colors.accent,
    },
  });
