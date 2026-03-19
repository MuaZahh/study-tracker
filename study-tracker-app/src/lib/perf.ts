/**
 * Performance & event logger.
 * Keeps an in-memory ring buffer of entries that the Performance
 * screen in Settings can display and copy.
 */

export interface PerfEntry {
  id: number;
  timestamp: number;        // Date.now()
  category: string;         // e.g. 'nav', 'data', 'auth', 'render', 'cache', 'network'
  label: string;            // e.g. 'home→subject'
  durationMs?: number;      // filled when a timer completes
  detail?: string;          // optional extra info
}

type Listener = () => void;

const MAX_ENTRIES = 500;
let _nextId = 1;
let _entries: PerfEntry[] = [];
const _timers = new Map<string, number>();
const _listeners = new Set<Listener>();
const _appStartTime = Date.now();

function _notify() {
  _listeners.forEach((fn) => fn());
}

function _categorise(label: string): string {
  if (label.startsWith('nav:')) return 'nav';
  if (label.includes('asyncStorage') || label.includes('cache')) return 'cache';
  if (label.includes('network') || label.includes('supabase') || label.includes('fetch')) return 'network';
  if (label.includes('auth') || label.includes('sign') || label.includes('session')) return 'auth';
  if (label.includes('render') || label.includes('mount') || label.includes('ready')) return 'render';
  if (label.includes('load:')) return 'data';
  return 'misc';
}

export const perf = {
  /** Start a named timer. */
  start(label: string) {
    _timers.set(label, Date.now());
  },

  /** End a named timer and log the duration. */
  end(label: string) {
    const start = _timers.get(label);
    if (start == null) return;
    _timers.delete(label);
    const durationMs = Date.now() - start;
    const entry: PerfEntry = {
      id: _nextId++,
      timestamp: Date.now(),
      category: _categorise(label),
      label,
      durationMs,
    };
    _entries.push(entry);
    if (_entries.length > MAX_ENTRIES) _entries = _entries.slice(-MAX_ENTRIES);
    if (__DEV__) console.log(`[perf] ${label}: ${durationMs}ms`);
    _notify();
  },

  /** Log an instant event (no duration). */
  log(label: string, detail?: string) {
    const entry: PerfEntry = {
      id: _nextId++,
      timestamp: Date.now(),
      category: _categorise(label),
      label,
      detail,
    };
    _entries.push(entry);
    if (_entries.length > MAX_ENTRIES) _entries = _entries.slice(-MAX_ENTRIES);
    if (__DEV__) console.log(`[perf] ${label}${detail ? ': ' + detail : ''}`);
    _notify();
  },

  /** Return all stored entries (newest first). */
  getEntries(): PerfEntry[] {
    return [..._entries].reverse();
  },

  /** Clear all entries. */
  clear() {
    _entries = [];
    _timers.clear();
    _notify();
  },

  /** Get app uptime in seconds. */
  uptime(): number {
    return Math.round((Date.now() - _appStartTime) / 1000);
  },

  /** Subscribe to changes. Returns an unsubscribe function. */
  subscribe(fn: Listener): () => void {
    _listeners.add(fn);
    return () => _listeners.delete(fn);
  },

  /** Export all entries as a copyable string. */
  toText(): string {
    const lines = [
      `=== Recall Performance Log ===`,
      `Exported: ${new Date().toISOString()}`,
      `Uptime: ${perf.uptime()}s`,
      `Entries: ${_entries.length}`,
      ``,
    ];
    for (const e of _entries) {
      const ts = new Date(e.timestamp).toISOString().slice(11, 23); // HH:mm:ss.SSS
      const dur = e.durationMs != null ? ` (${e.durationMs}ms)` : '';
      const det = e.detail ? ` — ${e.detail}` : '';
      lines.push(`[${ts}] [${e.category}] ${e.label}${dur}${det}`);
    }
    return lines.join('\n');
  },
};
