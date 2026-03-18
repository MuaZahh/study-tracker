import { createClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { validateSupabaseEndpoint } from './networkSecurity';

// Chunked storage adapter for Supabase auth tokens.
// expo-secure-store has a ~2048 byte limit per key on some platforms,
// but Supabase JWTs can be ~2800+ bytes. This adapter splits large values
// across multiple keys and reassembles them on read.
const CHUNK_SIZE = 1800;

const chunkedStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) return value;
      // Check for chunked value
      const chunk0 = await SecureStore.getItemAsync(`${key}_chunk_0`);
      if (chunk0 === null) return null;
      const parts: string[] = [chunk0];
      let i = 1;
      while (true) {
        const chunk = await SecureStore.getItemAsync(`${key}_chunk_${i}`);
        if (chunk === null) break;
        parts.push(chunk);
        i++;
      }
      return parts.join('');
    } catch (e) {
      if (__DEV__) console.log('[chunkedStorage] getItem FAILED:', key, e);
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      // Clean up any existing chunks first
      await chunkedStorage.removeItem(key);
      if (value.length <= CHUNK_SIZE) {
        await SecureStore.setItemAsync(key, value);
      } else {
        const chunks = Math.ceil(value.length / CHUNK_SIZE);
        for (let i = 0; i < chunks; i++) {
          await SecureStore.setItemAsync(
            `${key}_chunk_${i}`,
            value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          );
        }
      }
    } catch (e) {
      if (__DEV__) console.log('[chunkedStorage] setItem FAILED for key:', key, 'valueLen:', value.length, 'error:', e);
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key);
      // Clean up chunks
      let i = 0;
      while (true) {
        const chunkKey = `${key}_chunk_${i}`;
        const exists = await SecureStore.getItemAsync(chunkKey);
        if (exists === null) break;
        await SecureStore.deleteItemAsync(chunkKey);
        i++;
      }
    } catch {
      // Silent fail
    }
  },
};

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Exported for services that call Supabase Edge Functions directly (need apikey header) */
export { SUPABASE_ANON_KEY };

if (!SUPABASE_URL) {
  throw new Error('Missing environment variable: EXPO_PUBLIC_SUPABASE_URL');
}
if (!SUPABASE_ANON_KEY) {
  throw new Error('Missing environment variable: EXPO_PUBLIC_SUPABASE_ANON_KEY');
}

// Validate endpoint security before constructing the client.
// Throws immediately if the URL is not HTTPS or not a recognised Supabase host.
validateSupabaseEndpoint(SUPABASE_URL);

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: chunkedStorage,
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
export function extractTokensFromUrl(url: string): { access_token: string; refresh_token: string } | null {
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
  try {
    const parsed = new URL(url);
    const isAppScheme = parsed.protocol === 'studytrackerapp:';
    const isRecovery = parsed.pathname.includes('reset-password') ||
      parsed.searchParams.get('type') === 'recovery' ||
      new URLSearchParams(parsed.hash.slice(1)).get('type') === 'recovery';
    return isAppScheme && isRecovery;
  } catch {
    return false;
  }
}

// Process a deep link URL — handles password reset token extraction
async function handleDeepLink(url: string) {
  if (__DEV__) {
    const sanitizedUrl = url.replace(/(access_token|refresh_token)=[^&#]*/g, '$1=[REDACTED]');
    console.log('[DeepLink] Received:', sanitizedUrl);
  }

  // Skip Google OAuth callbacks — handled by signInWithGoogle via WebBrowser
  if (url.includes('google-auth')) return;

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
