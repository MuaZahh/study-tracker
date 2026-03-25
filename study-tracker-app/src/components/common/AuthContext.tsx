import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import * as Sentry from '@sentry/react-native';
import { supabase } from '@/src/lib/supabase';
import { SecureStorage } from '@/src/lib/secureStorage';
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
  /** When true, _layout.tsx routing is suppressed. Google OAuth handlers
   *  set this before calling signInWithGoogle() so that the screen itself
   *  can decide where to navigate (sign-out + alert, or onboarding). */
  pendingOAuthFlow: boolean;
  setPendingOAuthFlow: (val: boolean) => void;
  /** Google user data that survives auth screen unmount/remount caused by
   *  OAuth deep link corrupting Expo Router state. Stored here (in the
   *  provider tree above the router) rather than in local useState. */
  pendingGoogleUser: { name: string; email: string } | null;
  setPendingGoogleUser: (user: { name: string; email: string } | null) => void;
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
  pendingOAuthFlow: false,
  setPendingOAuthFlow: () => { },
  pendingGoogleUser: null,
  setPendingGoogleUser: () => { },
  signIn: async () => { },
  signUp: async () => { },
  signOut: async () => { },
  updateProfile: async () => { },
  updatePassword: async () => { },
  deleteAccount: async () => { },
});

export const useAuth = () => useContext(AuthContext);

// Cache key is per-user to prevent stale onboarded values from a previous account
const getProfileCacheKey = (userId: string) => `auth_onboarded.${userId}`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);
  const [pendingOAuthFlow, setPendingOAuthFlow] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<{ name: string; email: string } | null>(null);
  const profileFetchedRef = useRef(false);

  // Use ref for user ID to avoid re-creating this callback when user changes
  const userIdRef = useRef<string | null>(null);
  useEffect(() => { userIdRef.current = user?.id ?? null; }, [user]);

  const cacheOnboarded = useCallback(async (val: boolean, userId?: string) => {
    const uid = userId ?? userIdRef.current;
    if (!uid) return;
    try { await SecureStorage.setItem(getProfileCacheKey(uid), JSON.stringify(val)); } catch (err) {
      if (__DEV__) console.warn('[AuthContext] cacheOnboarded write failed:', err);
    }
  }, []); // Stable — no deps, uses ref for userId

  // Fetch profile onboarded status — called at most once per auth event
  const fetchProfile = useCallback(async (userId: string) => {
    // Read cache first — if found, unblock UI immediately
    let cacheHit = false;
    try {
      const cached = await SecureStorage.getItem(getProfileCacheKey(userId));
      if (cached !== null) {
        setOnboarded(JSON.parse(cached));
        cacheHit = true;
        setLoading(false); // Unblock — we have a known onboarded value
      }
    } catch (err) {
      if (__DEV__) console.warn('[AuthContext] fetchProfile cache read failed:', err);
    }

    // Network sync — if cache missed, this is the ONLY way to get onboarded value
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('onboarded')
        .eq('id', userId)
        .single();
      if (error) {
        // PGRST116 = row not found — user was deleted or profile missing. Force sign-out.
        if (error.code === 'PGRST116' || error.message?.includes('JWT')) {
          if (__DEV__) console.warn('[AuthContext] profile not found or invalid JWT — signing out');
          supabase.auth.signOut().catch(() => {});
        } else {
          if (__DEV__) console.warn('[AuthContext] fetchProfile network sync failed:', error.message);
        }
        if (!cacheHit) setLoading(false); // Unblock even on error
        return;
      }
      const serverVal = profile?.onboarded ?? false;
      // Always trust the server value — the server is the source of truth.
      // setOnboarded(true) in step4 is the only client-side override, and
      // it's followed by completeOnboarding() which writes to the DB, so
      // the server catches up within milliseconds.
      setOnboarded(serverVal);
      cacheOnboarded(serverVal, userId).catch(() => {});
      if (!cacheHit) setLoading(false); // Unblock after network if cache missed
    } catch (err) {
      if (__DEV__) console.warn('[AuthContext] fetchProfile unexpected error:', err);
      if (!cacheHit) setLoading(false); // Always unblock
    }
  }, [cacheOnboarded]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      perf.log('auth:stateChange', event);

      setSession(s);
      setUser(s?.user ?? null);

      if (s?.user) {
        // Attach user ID to Sentry scope for crash attribution (no PII)
        Sentry.setUser({ id: s.user.id });
        if (!profileFetchedRef.current) {
          profileFetchedRef.current = true;
          // fetchProfile reads cache -> sets onboarded -> calls setLoading(false).
          // Loading stays true until onboarded is known, so _layout.tsx routing
          // never evaluates with stale onboarded=false for a returning user.
          fetchProfile(s.user.id).catch((err) =>
            { if (__DEV__) console.error('[AuthContext] fetchProfile threw unexpectedly:', err); }
          );
        }
      } else {
        // No session — clear state and unblock immediately
        Sentry.setUser(null);
        profileFetchedRef.current = false;
        setOnboarded(false);
        setLoading(false);
        cacheOnboarded(false).catch((err) =>
          { if (__DEV__) console.warn('[AuthContext] cacheOnboarded(false) failed:', err); }
        );
      }

      // Token refresh failed, signed out, or initial session invalid — wipe stale local data
      if (
        (event === 'TOKEN_REFRESHED' && !s) ||
        event === 'SIGNED_OUT' ||
        (event === 'INITIAL_SESSION' && !s)
      ) {
        cacheClearAll();
        SecureStorage.clear().catch(() => { });
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile, cacheOnboarded]);

  const handleSignIn = useCallback(async (email: string, password: string) => {
    perf.start('auth:signIn');
    profileFetchedRef.current = false; // Allow profile fetch for new sign-in
    // Per-user cache keys make cross-account pollution impossible — no need to clear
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
    setPendingOAuthFlow(false);
    setPendingGoogleUser(null);
    profileFetchedRef.current = false;
    try {
      await authService.signOut();
      cacheClearAll();
      await SecureStorage.clear();
    } catch (err) {
      if (__DEV__) console.warn('[AuthContext] signOut cleanup failed:', err);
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
    setLoading(true);
    try {
      await authService.deleteAccount();
      // Sign out first — clears Supabase session tokens from storage
      await supabase.auth.signOut().catch(() => { });
      // Then clear app-level caches
      cacheClearAll();
      await SecureStorage.clear();
      setSession(null);
      setUser(null);
      setOnboarded(false);
      setPendingOAuthFlow(false);
      setPendingGoogleUser(null);
      profileFetchedRef.current = false;
    } catch (err) {
      Sentry.captureException(err);
      if (__DEV__) console.error('[AuthContext] deleteAccount failed:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      setLoading,
      onboarded,
      setOnboarded: (val: boolean) => { setOnboarded(val); cacheOnboarded(val, user?.id).catch(() => {}); },
      pendingOAuthFlow,
      setPendingOAuthFlow,
      pendingGoogleUser,
      setPendingGoogleUser,
      signIn: handleSignIn,
      signUp: handleSignUp,
      signOut: handleSignOut,
      updateProfile: handleUpdateProfile,
      updatePassword: handleUpdatePassword,
      deleteAccount: handleDeleteAccount,
    }),
    [user, session, loading, onboarded, pendingOAuthFlow, pendingGoogleUser, handleSignIn, handleSignUp, handleSignOut, handleUpdateProfile, handleUpdatePassword, handleDeleteAccount, cacheOnboarded]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
