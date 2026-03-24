import * as SecureStore from 'expo-secure-store';

// Timeout wrapper — prevents app from hanging if SecureStore blocks
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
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
    } catch {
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
    } catch {
      // Silent fail — non-critical cache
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
    } catch {
      // Silent fail
    }
  },
  clear: async (): Promise<void> => {
    const KNOWN_KEYS = ['auth:onboarded', 'insight_rotation_state', 'revision_purge_week', 'ai_insights_local_cache'];
    for (const key of KNOWN_KEYS) {
      try { await SecureStore.deleteItemAsync(key); } catch { /* silent */ }
    }
  },
};
