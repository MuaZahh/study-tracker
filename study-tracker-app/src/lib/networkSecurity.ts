/**
 * Network security utilities.
 *
 * Note: True certificate pinning requires native modules (EAS build).
 * This module provides runtime validation as an additional layer.
 * For full pinning, configure in eas.json or app.config.js plugins.
 *
 * Production EAS builds: configure SSL pinning via a native plugin such as
 * `react-native-ssl-pinning` with the `expo-build-properties` plugin, or use
 * the OkHttp/NSURLSession certificate-pinning options in your Expo plugin.
 * See CLAUDE.md § Security Patterns for details.
 */

const SUPABASE_HOST_SUFFIX = '.supabase.co';

/**
 * Validate that a Supabase endpoint URL uses HTTPS and targets the expected
 * Supabase host suffix.  Throws on any violation so the client is never
 * constructed with an insecure or mis-configured URL.
 *
 * @param url - The Supabase project URL (e.g. https://xyz.supabase.co)
 * @returns `true` when the URL is valid (always — throws instead of returning false)
 */
export function validateSupabaseEndpoint(url: string): true {
  if (!url.startsWith('https://')) {
    throw new Error('Supabase URL must use HTTPS');
  }

  try {
    const { hostname } = new URL(url);
    if (!hostname.endsWith(SUPABASE_HOST_SUFFIX)) {
      throw new Error(
        `Invalid Supabase endpoint: hostname "${hostname}" does not end with "${SUPABASE_HOST_SUFFIX}"`,
      );
    }
  } catch (err) {
    // Re-throw our own errors verbatim; wrap URL-parse errors with context.
    if (err instanceof Error && err.message.startsWith('Invalid Supabase')) {
      throw err;
    }
    throw new Error(`Invalid Supabase URL format: ${url}`);
  }

  return true;
}
