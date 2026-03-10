// Lightweight in-memory stale-while-revalidate cache with event system.
// Keys: "chapters:<id>", "sessions:<id>", "pastPapers:<id>", "homeData"

// Data is invalidated explicitly after mutations. cacheGet accepts an optional
// maxAge (ms) — entries older than maxAge are treated as stale.

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

// ── Simple event system for cross-screen cache sync ──────────────────────
type Listener = (key: string) => void;
const listeners = new Set<Listener>();

export function onCacheUpdate(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(key: string) {
  for (const fn of listeners) fn(key);
}

// ── Core cache operations ────────────────────────────────────────────────

/**
 * Read from cache. Pass maxAge (ms) to mark entries older than that as stale.
 * Stale entries still return data (stale-while-revalidate pattern).
 */
export function cacheGet<T>(key: string, maxAge?: number): { data: T; isStale: boolean } | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  const isStale = maxAge != null && (Date.now() - entry.fetchedAt) > maxAge;
  return {
    data: entry.data,
    isStale,
  };
}

export function cacheSet<T>(key: string, data: T, options?: { notify?: boolean }): void {
  store.set(key, { data, fetchedAt: Date.now() });
  if (options?.notify) notify(key);
}

export function cacheInvalidate(...keys: string[]): void {
  for (const key of keys) store.delete(key);
}

export function cacheHas(key: string): boolean {
  return store.has(key);
}

/** Returns the age of a cache entry in ms, or Infinity if not cached. */
export function cacheAge(key: string): number {
  const entry = store.get(key);
  if (!entry) return Infinity;
  return Date.now() - entry.fetchedAt;
}

export function cacheClearAll(): void {
  store.clear();
}

export function cacheInvalidatePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

// ── Optimistic cache updater (mutate in-place + notify listeners) ────────

export function cacheUpdate<T>(key: string, updater: (prev: T) => T): void {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) {
    console.log(`[CACHE] cacheUpdate("${key}"): NO ENTRY FOUND, skipping update!`);
    return;
  }
  entry.data = updater(entry.data);
  console.log(`[CACHE] cacheUpdate("${key}"): updated, notifying ${listeners.size} listeners`);
  // Keep the original fetchedAt — the data is still "fresh" since we know the update
  notify(key);
}
