import * as SecureStore from 'expo-secure-store';
import * as Sentry from '@sentry/react-native';

// Timeout wrapper — prevents app from hanging if SecureStore blocks
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => {
      Sentry.addBreadcrumb({ category: 'storage', message: `SecureStorage timed out after ${ms}ms`, level: 'warning' });
      resolve(fallback);
    }, ms)),
  ]);
}

// Chunked storage adapter — splits values >1800 bytes across multiple keys
// to work around expo-secure-store's ~2048 byte limit on some platforms.
const CHUNK_SIZE = 1800;

export const SecureStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return await withTimeout(
        (async () => {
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
        })(),
        3000,
        null,
      );
    } catch (err) {
      if (__DEV__) console.warn('[SecureStorage] getItem failed:', err);
      Sentry.captureException(err);
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      // Clean up any existing chunks first
      await SecureStorage.removeItem(key);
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
    } catch (err) {
      if (__DEV__) console.warn('[SecureStorage] setItem failed:', err);
      Sentry.captureException(err);
    }
  },
  removeItem: async (key: string): Promise<void> => {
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
    } catch (err) {
      if (__DEV__) console.warn('[SecureStorage] removeItem failed:', err);
      Sentry.captureException(err);
    }
  },
  clear: async (): Promise<void> => {
    // Static keys — update this list when adding new SecureStorage.setItem() calls.
    // theme_mode is intentionally EXCLUDED — theme persists across sign-out.
    const KNOWN_KEYS = [
      // auth_onboarded.{userId} — per-user cache, cleaned dynamically (not in static list)
      'insight_rotation_state',  // bootPreloader.ts — home insight carousel position
      'revision_purge_week',     // bootPreloader.ts — weekly revision purge marker
      'homeData_cache',          // bootPreloader.ts, BootContext.tsx — precomputed home data
      'boot_result_cache',       // BootContext.tsx — cached boot result
      'subjects_cache',          // SubjectsContext.tsx — cached subjects list
      // 'theme_mode' — PRESERVED across sign-out (user preference, not user data)
      'upsell_open_days',        // useUpsellTriggers.ts — days the app was opened
      'upsell_7day_shown',       // useUpsellTriggers.ts — 7-day milestone modal shown
      'upsell_10session_shown',  // useUpsellTriggers.ts — 10-session banner shown
      'upsell_sessions_count',   // useUpsellTriggers.ts — study session counter
      'upsell_banner_dismissed_at', // useUpsellTriggers.ts — banner dismiss timestamp
    ];
    for (const key of KNOWN_KEYS) {
      try { await SecureStore.deleteItemAsync(key); } catch (err) { if (__DEV__) console.warn('[SecureStorage] clear failed for key:', key, err); }
    }
    // Dynamic-prefix keys — match-best.{subjectId} (matchEngine.ts),
    // ai_insights_local_cache.{userId} (useAIInsights.ts).
    // These cannot be enumerated statically; expo-secure-store has no
    // listKeys API. They are low-risk (small, per-entity caches) and
    // will be orphaned on sign-out but overwritten on next use.
  },
};
