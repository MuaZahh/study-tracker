import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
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

const PROFILE_CACHE_KEY = 'auth:onboarded';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);
  const profileFetchedRef = useRef(false);

  const cacheOnboarded = useCallback(async (val: boolean) => {
    try { await AsyncStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(val)); } catch (err) {
      console.warn('[AuthContext] cacheOnboarded write failed:', err);
    }
  }, []);

  // Fetch profile onboarded status — called at most once per auth event
  const fetchProfile = useCallback(async (userId: string) => {
    // Read cache first — unblocks UI immediately without waiting for network
    try {
      const cached = await AsyncStorage.getItem(PROFILE_CACHE_KEY);
      if (cached !== null) {
        setOnboarded(JSON.parse(cached));
      }
    } catch (err) {
      console.warn('[AuthContext] fetchProfile cache read failed:', err);
    }
    setLoading(false); // Unblock after cache read — network syncs in background

    // Background network sync
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('onboarded')
        .eq('id', userId)
        .single();
      if (error) {
        console.warn('[AuthContext] fetchProfile network sync failed:', error.message);
        return;
      }
      const serverVal = profile?.onboarded ?? false;
      // Guard: never overwrite true with false from a slow background sync
      // (race condition where network returns before completeOnboarding writes)
      setOnboarded(prev => {
        const next = prev === true && serverVal === false ? prev : serverVal;
        if (next !== prev) cacheOnboarded(next).catch(() => {});
        return next;
      });
    } catch (err) {
      console.warn('[AuthContext] fetchProfile unexpected error:', err);
    }
  }, [cacheOnboarded]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      perf.log('auth:stateChange', event);

      setSession(s);
      setUser(s?.user ?? null);

      // Always unblock loading immediately — never await anything here.
      // fetchProfile runs in background and updates onboarded reactively.
      setLoading(false);

      if (s?.user) {
        if (!profileFetchedRef.current) {
          profileFetchedRef.current = true;
          fetchProfile(s.user.id).catch((err) =>
            console.error('[AuthContext] fetchProfile threw unexpectedly:', err)
          );
        }
      } else {
        // No session — clear state
        profileFetchedRef.current = false;
        setOnboarded(false);
        cacheOnboarded(false).catch((err) =>
          console.warn('[AuthContext] cacheOnboarded(false) failed:', err)
        );
      }

      // Token refresh failed — wipe local data
      if (event === 'TOKEN_REFRESHED' && !s) {
        cacheClearAll();
        AsyncStorage.clear().catch(() => { });
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile, cacheOnboarded]);

  const handleSignIn = useCallback(async (email: string, password: string) => {
    perf.start('auth:signIn');
    profileFetchedRef.current = false; // Allow profile fetch for new sign-in
    await authService.signIn(email, password);
    perf.end('auth:signIn');
  }, []);

  const handleSignUp = useCallback(async (email: string, password: string, fullName: string) => {
    profileFetchedRef.current = false;
    await authService.signUp(email, password, fullName);
  }, []);

  const handleSignOut = useCallback(async () => {
    setLoading(true);
    setSession(null);
    setUser(null);
    setOnboarded(false);
    profileFetchedRef.current = false;
    try {
      await authService.signOut();
      cacheClearAll();
      await AsyncStorage.clear();
    } catch (err) {
      console.warn('[AuthContext] signOut cleanup failed:', err);
    }
    setLoading(false);
  }, []);

  const handleUpdateProfile = useCallback(async (fullName: string) => {
    await authService.updateProfile(fullName);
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
    profileFetchedRef.current = false;
    await supabase.auth.signOut().catch(() => { });
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      setLoading,
      onboarded,
      setOnboarded: (val: boolean) => { setOnboarded(val); cacheOnboarded(val).catch(() => {}); },
      signIn: handleSignIn,
      signUp: handleSignUp,
      signOut: handleSignOut,
      updateProfile: handleUpdateProfile,
      updatePassword: handleUpdatePassword,
      deleteAccount: handleDeleteAccount,
    }),
    [user, session, loading, onboarded, handleSignIn, handleSignUp, handleSignOut, handleUpdateProfile, handleUpdatePassword, handleDeleteAccount, cacheOnboarded]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
