import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';

const SUPABASE_URL = 'https://xsapgtmbbtszqisaktpu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rMNrZp9zcb1qTws4X6OjHw_4fch0uU3';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'implicit',
  },
});

// Generate the correct redirect URL for the current environment
// In Expo Go: exp://192.168.x.x:8081/--/reset-password
// In standalone: studytrackerapp://reset-password
export function getRedirectUrl(path: string = '') {
  return Linking.createURL(path);
}

// Extract access_token and refresh_token from a URL fragment (#access_token=...&refresh_token=...)
function extractTokensFromUrl(url: string): { access_token: string; refresh_token: string } | null {
  // Tokens can be in the fragment (#) or as query params (?)
  let paramString = '';

  const hashIndex = url.indexOf('#');
  if (hashIndex !== -1) {
    paramString = url.substring(hashIndex + 1);
  } else {
    const queryIndex = url.indexOf('?');
    if (queryIndex !== -1) {
      paramString = url.substring(queryIndex + 1);
    }
  }

  if (!paramString) return null;

  const params = new URLSearchParams(paramString);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');

  if (access_token && refresh_token) {
    return { access_token, refresh_token };
  }
  return null;
}

// Check if a URL is a password reset deep link
export function isResetPasswordUrl(url: string): boolean {
  return url.includes('reset-password') || url.includes('type=recovery');
}

// Process a deep link URL — extract tokens and set the session
async function handleDeepLink(url: string) {
  if (__DEV__) console.log('[DeepLink] Received:', url);
  const tokens = extractTokensFromUrl(url);
  if (tokens) {
    if (__DEV__) console.log('[DeepLink] Setting session from tokens');
    await supabase.auth.setSession(tokens);
  }
}

// Initialize deep link handler for password reset
// Handles both cold-start (app was closed) and warm-start (app was open)
export function initDeepLinkListener() {
  // Cold start: check for URL that opened the app
  Linking.getInitialURL().then((url) => {
    if (url) handleDeepLink(url);
  });

  // Warm start: listen for URLs while app is running
  const subscription = Linking.addEventListener('url', ({ url }) => {
    handleDeepLink(url);
  });

  return () => {
    subscription.remove();
  };
}
