// Lightweight in-memory stale-while-revalidate cache with event system.
// Keys: "chapters:<id>", "sessions:<id>", "pastPapers:<id>", "homeData"

// Data is only invalidated explicitly after mutations — no automatic expiry.
// cacheGet returns isStale: false always; callers that need a forced refresh
// should call cacheInvalidate() first.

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

export function cacheGet<T>(key: string): { data: T; isStale: boolean } | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  return {
    data: entry.data,
    isStale: false,
  };
}

export function cacheSet<T>(key: string, data: T): void {
  store.set(key, { data, fetchedAt: Date.now() });
}

export function cacheInvalidate(...keys: string[]): void {
  for (const key of keys) store.delete(key);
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
  if (!entry) return;
  entry.data = updater(entry.data);
  // Keep the original fetchedAt — the data is still "fresh" since we know the update
  notify(key);
}
