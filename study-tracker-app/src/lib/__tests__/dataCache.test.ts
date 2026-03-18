/**
 * Unit tests for src/lib/dataCache.ts
 *
 * The cache module is a plain in-memory store with no native dependencies, so
 * it can be exercised directly without any RN mocking.
 */

import {
  cacheGet,
  cacheSet,
  cacheInvalidate,
  cacheHas,
  cacheClearAll,
  cacheUpdate,
  onCacheUpdate,
} from '../dataCache';

// ── helpers ──────────────────────────────────────────────────────────────────

/** Wipe all state before every test so tests are fully isolated. */
beforeEach(() => {
  cacheClearAll();
});

// ── cacheSet / cacheGet ───────────────────────────────────────────────────────

describe('cacheSet / cacheGet', () => {
  it('returns null for a key that has never been set', () => {
    expect(cacheGet('missing')).toBeNull();
  });

  it('returns the stored value immediately after cacheSet', () => {
    cacheSet('test:1', { hello: 'world' });
    const result = cacheGet<{ hello: string }>('test:1');
    expect(result).not.toBeNull();
    expect(result!.data).toEqual({ hello: 'world' });
  });

  it('reports isStale: false for a fresh entry when maxAge is generous', () => {
    cacheSet('test:2', 42);
    const result = cacheGet<number>('test:2', 60_000); // 1 minute
    expect(result!.isStale).toBe(false);
  });

  it('reports isStale: true when maxAge has elapsed', () => {
    // Seed with an artificially old fetchedAt by using fake timers.
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-01T00:00:00Z'));
    cacheSet('test:stale', 'value');

    // Advance time by 2 minutes.
    jest.advanceTimersByTime(2 * 60 * 1000);

    const result = cacheGet<string>('test:stale', 60_000); // maxAge = 1 min
    expect(result!.isStale).toBe(true);
    jest.useRealTimers();
  });

  it('returns the stale data even when the entry is stale', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-01T00:00:00Z'));
    cacheSet('test:stale-data', 'still here');
    jest.advanceTimersByTime(120_000);

    const result = cacheGet<string>('test:stale-data', 60_000);
    expect(result!.data).toBe('still here');
    jest.useRealTimers();
  });

  it('reports isStale: false when maxAge is omitted', () => {
    cacheSet('test:no-maxage', [1, 2, 3]);
    const result = cacheGet<number[]>('test:no-maxage');
    expect(result!.isStale).toBe(false);
  });

  it('overwrites an existing entry with the same key', () => {
    cacheSet('test:overwrite', 'first');
    cacheSet('test:overwrite', 'second');
    expect(cacheGet<string>('test:overwrite')!.data).toBe('second');
  });

  it('stores complex nested objects without mutation', () => {
    const original = { chapters: [{ id: '1', name: 'Intro' }] };
    cacheSet('test:complex', original);
    const retrieved = cacheGet<typeof original>('test:complex')!.data;
    expect(retrieved).toEqual(original);
    // Should be the same reference (not deep-cloned by the cache itself).
    expect(retrieved).toBe(original);
  });
});

// ── cacheHas ─────────────────────────────────────────────────────────────────

describe('cacheHas', () => {
  it('returns false before anything is set', () => {
    expect(cacheHas('ghost')).toBe(false);
  });

  it('returns true after cacheSet', () => {
    cacheSet('present', 1);
    expect(cacheHas('present')).toBe(true);
  });

  it('returns false after the key is invalidated', () => {
    cacheSet('temp', 'x');
    cacheInvalidate('temp');
    expect(cacheHas('temp')).toBe(false);
  });
});

// ── cacheInvalidate ───────────────────────────────────────────────────────────

describe('cacheInvalidate', () => {
  it('removes a single key', () => {
    cacheSet('chapters:abc', []);
    cacheInvalidate('chapters:abc');
    expect(cacheGet('chapters:abc')).toBeNull();
  });

  it('removes multiple keys in one call', () => {
    cacheSet('chapters:1', []);
    cacheSet('sessions:1', []);
    cacheSet('homeData', {});
    cacheInvalidate('chapters:1', 'sessions:1', 'homeData');
    expect(cacheGet('chapters:1')).toBeNull();
    expect(cacheGet('sessions:1')).toBeNull();
    expect(cacheGet('homeData')).toBeNull();
  });

  it('is a no-op for a key that does not exist', () => {
    // Should not throw.
    expect(() => cacheInvalidate('nonexistent')).not.toThrow();
  });

  it('leaves other keys untouched', () => {
    cacheSet('keep', 'safe');
    cacheSet('remove', 'gone');
    cacheInvalidate('remove');
    expect(cacheGet<string>('keep')!.data).toBe('safe');
  });
});

// ── cacheClearAll ─────────────────────────────────────────────────────────────

describe('cacheClearAll', () => {
  it('removes every key from the store', () => {
    cacheSet('a', 1);
    cacheSet('b', 2);
    cacheSet('c', 3);
    cacheClearAll();
    expect(cacheGet('a')).toBeNull();
    expect(cacheGet('b')).toBeNull();
    expect(cacheGet('c')).toBeNull();
  });
});

// ── cacheUpdate ───────────────────────────────────────────────────────────────

describe('cacheUpdate', () => {
  it('applies the updater function to the stored value', () => {
    cacheSet('counter', 10);
    cacheUpdate<number>('counter', (prev) => prev + 5);
    expect(cacheGet<number>('counter')!.data).toBe(15);
  });

  it('works with array values (appending an item)', () => {
    cacheSet('list', ['a', 'b']);
    cacheUpdate<string[]>('list', (prev) => [...prev, 'c']);
    expect(cacheGet<string[]>('list')!.data).toEqual(['a', 'b', 'c']);
  });

  it('works with object values (patching a field)', () => {
    cacheSet('obj', { name: 'Alice', age: 30 });
    cacheUpdate<{ name: string; age: number }>('obj', (prev) => ({
      ...prev,
      age: prev.age + 1,
    }));
    expect(cacheGet<{ name: string; age: number }>('obj')!.data).toEqual({
      name: 'Alice',
      age: 31,
    });
  });

  it('is a no-op (does not throw) when the key does not exist', () => {
    expect(() => {
      cacheUpdate<number>('missing-key', (prev) => prev + 1);
    }).not.toThrow();
    expect(cacheGet('missing-key')).toBeNull();
  });

  it('notifies listeners after updating', () => {
    cacheSet('notify:target', 0);
    const spy = jest.fn();
    const unsubscribe = onCacheUpdate(spy);

    cacheUpdate<number>('notify:target', (v) => v + 1);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('notify:target');
    unsubscribe();
  });
});

// ── onCacheUpdate ─────────────────────────────────────────────────────────────

describe('onCacheUpdate', () => {
  it('fires the listener when cacheSet is called with notify: true', () => {
    const spy = jest.fn();
    const unsubscribe = onCacheUpdate(spy);

    cacheSet('watched', 'hello', { notify: true });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('watched');
    unsubscribe();
  });

  it('does NOT fire when cacheSet is called without notify', () => {
    const spy = jest.fn();
    const unsubscribe = onCacheUpdate(spy);

    cacheSet('silent', 'hello');

    expect(spy).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('fires for multiple independent listeners', () => {
    const spy1 = jest.fn();
    const spy2 = jest.fn();
    const unsub1 = onCacheUpdate(spy1);
    const unsub2 = onCacheUpdate(spy2);

    cacheSet('multi', 1, { notify: true });

    expect(spy1).toHaveBeenCalledTimes(1);
    expect(spy2).toHaveBeenCalledTimes(1);
    unsub1();
    unsub2();
  });

  it('stops receiving events after the returned unsubscribe is called', () => {
    const spy = jest.fn();
    const unsubscribe = onCacheUpdate(spy);

    cacheSet('before', 1, { notify: true });
    unsubscribe();
    cacheSet('after', 2, { notify: true });

    expect(spy).toHaveBeenCalledTimes(1); // only the first set
  });

  it('passes the correct key to the listener on cacheUpdate', () => {
    cacheSet('chapters:xyz', []);
    const spy = jest.fn();
    const unsubscribe = onCacheUpdate(spy);

    cacheUpdate<unknown[]>('chapters:xyz', () => [{ id: '1' }]);

    expect(spy).toHaveBeenCalledWith('chapters:xyz');
    unsubscribe();
  });
});
