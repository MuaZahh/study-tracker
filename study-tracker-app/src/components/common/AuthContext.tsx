import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { Session, User, AuthResponse } from '@supabase/supabase-js';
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
  signIn: (email: string, password: string) => Promise<void>;
  /** Resolves once Supabase signup completes — check `session` for immediate access (omit if email confirm is enforced). */
  signUp: (email: string, password: string, fullName?: string) => Promise<AuthResponse['data']>;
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
  signIn: async () => { },
  signUp: async () => ({ user: null, session: null }),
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
  const profileFetchedRef = useRef(false);

  // Ref mirror of pendingOAuthFlow — the auth listener closure captures stale
  // state, but refs give it the live value. When OAuth is pending, the listener
  // must NOT run fetchProfile (the Google sign-in handler is the sole decision-maker).
  const pendingOAuthRef = useRef(false);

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
        if (error.code === 'PGRST116') {
          // Row not found — profile doesn't exist yet (new user) or was deleted.
          // Do NOT sign out here — the profile may be about to be created by
          // a DB trigger, and signing out mid-flow destroys active OAuth sessions.
          if (__DEV__) console.warn('[AuthContext] profile not found (PGRST116) — treating as not onboarded');
          setOnboarded(false);
        } else if (error.message?.includes('JWT')) {
          if (__DEV__) console.warn('[AuthContext] invalid JWT — signing out');
          Sentry.captureException(new Error('Invalid JWT detected'), { extra: { errorMessage: error.message } });
          supabase.auth.signOut().catch((signOutErr) => {
            Sentry.captureException(signOutErr, { tags: { location: 'AuthContext.jwtSignOut' } });
          });
        } else {
          if (__DEV__) console.warn('[AuthContext] fetchProfile network sync failed:', error.message);
        }
        if (!cacheHit) setLoading(false);
        return;
      }
      const serverVal = profile?.onboarded ?? false;
      // Always trust the server value — the server is the source of truth.
      // setOnboarded(true) in step4 is the only client-side override, and
      // it's followed by completeOnboarding() which writes to the DB, so
      // the server catches up within milliseconds.
      setOnboarded(serverVal);
      cacheOnboarded(serverVal, userId).catch((err) => { if (__DEV__) console.warn('[AuthContext] cacheOnboarded failed:', err); });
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

          // During Google OAuth, the sign-in handler checks the profile itself
          // and sets onboarded explicitly. Running fetchProfile here would race
          // with that check and can read stale data (e.g. old profile not yet
          // deleted after account deletion). Skip it — the Google handler will
          // call setOnboarded + setLoading(false) when it's done.
          if (pendingOAuthRef.current) {
            if (__DEV__) console.log('[AuthContext] OAuth pending — skipping fetchProfile');
            // Fetch profile is skipped — still unblock dependents (SubjectsProvider,
            // BootProvider, routing effect). Tabs routing remains gated via `pendingOAuthFlow`.
            setLoading(false);
          } else {
            fetchProfile(s.user.id).catch((err) =>
              { if (__DEV__) console.error('[AuthContext] fetchProfile threw unexpectedly:', err); }
            );
          }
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
        SecureStorage.clear().catch((err) => { if (__DEV__) console.warn('[AuthContext] SecureStorage.clear failed:', err); });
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

  const handleSignUp = useCallback(async (email: string, password: string, fullName: string = '') => {
    profileFetchedRef.current = false;
    return authService.signUp(email, password, fullName);
  }, []);

  const handleSignOut = useCallback(async () => {
    setLoading(true);
    setSession(null);
    setUser(null);
    setOnboarded(false);
    pendingOAuthRef.current = false;
    setPendingOAuthFlow(false);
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
    const { data: { user: updatedUser }, error } = await supabase.auth.getUser();
    if (error) {
      Sentry.captureException(error, { extra: { action: 'handleUpdateProfile.getUser' } });
      throw new Error('Profile updated but could not refresh. Please restart the app.');
    }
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
      await supabase.auth.signOut().catch((err) => {
        Sentry.captureException(err, { tags: { location: 'AuthContext.deleteAccount.signOut' } });
      });
      // Then clear app-level caches
      cacheClearAll();
      await SecureStorage.clear();
      setSession(null);
      setUser(null);
      setOnboarded(false);
      pendingOAuthRef.current = false;
      setPendingOAuthFlow(false);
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
      setOnboarded: (val: boolean) => { setOnboarded(val); cacheOnboarded(val, user?.id).catch((err) => { if (__DEV__) console.warn('[AuthContext] setOnboarded cache failed:', err); }); },
      pendingOAuthFlow,
      setPendingOAuthFlow: (val: boolean) => { pendingOAuthRef.current = val; setPendingOAuthFlow(val); },
      signIn: handleSignIn,
      signUp: handleSignUp,
      signOut: handleSignOut,
      updateProfile: handleUpdateProfile,
      updatePassword: handleUpdatePassword,
      deleteAccount: handleDeleteAccount,
    }),
    [user, session, loading, onboarded, pendingOAuthFlow, handleSignIn, handleSignUp, handleSignOut, handleUpdateProfile, handleUpdatePassword, handleDeleteAccount, cacheOnboarded]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
