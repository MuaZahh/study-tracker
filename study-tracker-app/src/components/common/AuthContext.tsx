import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/src/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as authService from '@/src/services/supabaseService';
import { cacheClearAll } from '@/src/lib/dataCache';
import { perf } from '@/src/lib/perf';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  setLoading: (val: boolean) => void;
  onboarded: boolean;
  setOnboarded: (val: boolean) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (fullName: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  setLoading: () => { },
  onboarded: false,
  setOnboarded: () => { },
  signIn: async () => { },
  signUp: async () => { },
  signOut: async () => { },
  updateProfile: async () => { },
  updatePassword: async () => { },
  deleteAccount: async () => { },
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);

  const PROFILE_CACHE_KEY = 'auth:onboarded';

  // Save onboarded to AsyncStorage whenever it changes
  const cacheOnboarded = useCallback(async (val: boolean) => {
    try { await AsyncStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(val)); } catch { }
  }, []);

  useEffect(() => {
    // Check initial session
    perf.start('auth:getSession');
    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      perf.end('auth:getSession');
      setSession(s);
      setUser(s?.user ?? null);

      if (s?.user) {
        // 1. Read cached profile FIRST (fast, ~5ms)
        perf.start('auth:cachedProfile');
        try {
          const cached = await AsyncStorage.getItem(PROFILE_CACHE_KEY);
          if (cached !== null) {
            const cachedVal = JSON.parse(cached);
            setOnboarded(cachedVal);
            perf.end('auth:cachedProfile');
            setLoading(false); // Spinner drops here — fast!
            perf.log('auth:ready', 'session found (from cache)');
          } else {
            perf.log('auth:cachedProfile', 'miss');
          }
        } catch {
          perf.log('auth:cachedProfile', 'error');
        }

        // 2. Verify with Supabase in background (slow, but updates if different)
        perf.start('auth:fetchProfile');
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('onboarded')
            .eq('id', s.user.id)
            .single();
          const serverVal = profile?.onboarded ?? false;
          setOnboarded(serverVal);
          cacheOnboarded(serverVal);
          perf.end('auth:fetchProfile');
        } catch {
          perf.log('auth:fetchProfile', 'failed');
        }
        // If cache was a miss, we're still loading — drop it now
        setLoading(false);
        perf.log('auth:ready', 'session found (verified)');
      } else {
        setLoading(false);
        perf.log('auth:ready', 'no session');
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, s) => {
      perf.log('auth:stateChange', event);
      // Only set loading for sign-out / expired sessions.
      // SIGNED_IN must NOT set loading — doing so unmounts the navigator Stack
      // and destroys in-flight navigation (e.g. sign-up → onboarding push).
      if (event === 'SIGNED_OUT' || (event === 'INITIAL_SESSION' && !s)) {
        setLoading(true);
      }

      setSession(s);
      setUser(s?.user ?? null);

      if (event === 'SIGNED_IN' && s?.user) {
        perf.start('auth:signInProfile');
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('onboarded')
            .eq('id', s.user.id)
            .single();
          setOnboarded(profile?.onboarded ?? false);
          cacheOnboarded(profile?.onboarded ?? false);
          perf.end('auth:signInProfile');
        } catch {
          setOnboarded(false);
          perf.log('auth:signInProfile', 'failed');
        }
        setLoading(false); // Profile fetched — routing can now proceed
      }

      if (event === 'SIGNED_OUT') {
        setOnboarded(false);
        setLoading(false); // State cleared — routing can redirect to sign-in
      }

      // INITIAL_SESSION with no session = stored session was expired/invalid
      if (event === 'INITIAL_SESSION' && !s) {
        setOnboarded(false);
        cacheOnboarded(false);
        perf.log('auth:sessionExpired', 'stored session invalid, redirecting to sign-in');
        setLoading(false);
      }

      // If token refresh failed, clear stale data and force sign-out state
      if (event === 'TOKEN_REFRESHED' && !s) {
        setSession(null);
        setUser(null);
        setOnboarded(false);
        cacheClearAll();
        AsyncStorage.clear().catch(() => { });
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSignIn = useCallback(async (email: string, password: string) => {
    perf.start('auth:signIn');
    await authService.signIn(email, password);
    perf.end('auth:signIn');
  }, []);

  const handleSignUp = useCallback(async (email: string, password: string, fullName: string) => {
    await authService.signUp(email, password, fullName);
  }, []);

  const handleSignOut = useCallback(async () => {
    perf.log('auth:signOut', 'starting');
    setLoading(true);
    setSession(null);
    setUser(null);
    setOnboarded(false);
    try {
      await authService.signOut();
      cacheClearAll();
      await AsyncStorage.clear();
    } catch { }
    perf.log('auth:signOut', 'complete');
    setLoading(false);
  }, []);

  const handleUpdateProfile = useCallback(async (fullName: string) => {
    await authService.updateProfile(fullName);
    perf.log('auth:profileUpdated', fullName);
    // Refresh user data
    const { data: { user: updatedUser } } = await supabase.auth.getUser();
    setUser(updatedUser);
  }, []);

  const handleUpdatePassword = useCallback(async (newPassword: string) => {
    await authService.updatePassword(newPassword);
  }, []);

  const handleDeleteAccount = useCallback(async () => {
    await authService.deleteAccount();
    cacheClearAll();
    await AsyncStorage.clear();
    setSession(null);
    setUser(null);
    setOnboarded(false);
    // Sign out so listeners (e.g. ThemeContext) receive the SIGNED_OUT event
    await supabase.auth.signOut().catch(() => { });
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      setLoading,
      onboarded,
      setOnboarded: (val: boolean) => { setOnboarded(val); cacheOnboarded(val); },
      signIn: handleSignIn,
      signUp: handleSignUp,
      signOut: handleSignOut,
      updateProfile: handleUpdateProfile,
      updatePassword: handleUpdatePassword,
      deleteAccount: handleDeleteAccount,
    }),
    [user, session, loading, onboarded, handleSignIn, handleSignUp, handleSignOut, handleUpdateProfile, handleUpdatePassword, handleDeleteAccount]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
