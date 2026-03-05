import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '@/src/components/common/AuthContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import * as SplashScreen from 'expo-splash-screen';

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { colors, isDark } = useTheme();
  const { alert } = useAlert();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Reset loading spinner when navigating back to this screen
  useFocusEffect(useCallback(() => { setLoading(false); }, []));

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      alert('Error', 'Please fill in all fields.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      // Keep spinner — root layout routing will redirect and unmount this screen
    } catch (error: any) {
      alert('Sign In Failed', error.message ?? 'Something went wrong.');
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.offWhite }}>
      <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: 'center' }}>

        {/* Heading */}
        <Text style={{ fontSize: 32, fontWeight: 'bold', color: colors.primaryText, marginBottom: 8 }}>Welcome</Text>
        <Text style={{ fontSize: 16, color: colors.secondaryText, marginBottom: 40 }}>Sign in to continue, or create an account below.</Text>

        {/* Email */}
        <Text style={{ fontWeight: '600', fontSize: 15, color: colors.primaryText, marginBottom: 8 }}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Enter your email"
          placeholderTextColor={colors.secondaryText}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ backgroundColor: colors.white, borderRadius: 12, padding: 16, marginBottom: 20, fontSize: 16, color: colors.primaryText }}
        />

        {/* Password */}
        <Text style={{ fontWeight: '600', fontSize: 15, color: colors.primaryText, marginBottom: 8 }}>Password</Text>
        <View style={{ backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            placeholderTextColor={colors.secondaryText}
            secureTextEntry={!showPassword}
            autoCorrect={false}
            autoCapitalize="none"
            style={{ flex: 1, paddingVertical: 16, fontSize: 16, color: colors.primaryText }}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            {showPassword ? (
              <EyeOff size={20} color={colors.secondaryText} />
            ) : (
              <Eye size={20} color={colors.secondaryText} />
            )}
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => router.push('/(auth)/forgot-password')}>
          <Text style={{ color: colors.focusBlue, textAlign: 'right', marginBottom: 32, fontWeight: '500', fontSize: 14 }}>Forgot Password?</Text>
        </TouchableOpacity>

        {/* Sign In Button */}
        <TouchableOpacity
          style={{ backgroundColor: colors.focusBlue, borderRadius: 14, paddingVertical: 18, alignItems: 'center', opacity: loading ? 0.6 : 1 }}
          onPress={handleSignIn}
          activeOpacity={0.8}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: 'white', fontWeight: '700', fontSize: 16 }}>Sign In</Text>
          )}
        </TouchableOpacity>

      </View>

      {/* Bottom link */}
      <View style={{ paddingHorizontal: 24, paddingBottom: 32, alignItems: 'center' }}>
        <TouchableOpacity onPress={() => router.replace('/(auth)/sign-up')}>
          <Text style={{ textAlign: 'center', color: colors.secondaryText, fontSize: 16 }}>
            Don't have an account? <Text style={{ color: colors.focusBlue, fontWeight: '600' }}>Sign Up</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
