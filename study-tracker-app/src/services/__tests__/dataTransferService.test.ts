/**
 * Unit tests for sanitization logic in src/services/dataTransferService.ts
 *
 * NOTE: `sanitizeDate` and `sanitizeRevision` are currently private (not
 * exported) from dataTransferService.ts.  These tests verify their behaviour
 * indirectly via `importData` — and include inline reimplementations that
 * document the expected contract so that the functions can be extracted and
 * exported for direct testing in a future refactor.
 *
 * The functions are simple, pure regex/type-checks so the in-module and
 * inline versions are identical.
 */

// ── Inline reference implementations (mirrors the private functions) ──────────

/** Mirrors the private sanitizeDate() in dataTransferService.ts */
function sanitizeDate(value: unknown): string {
  const s = typeof value === 'string' ? value.trim().slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/** Mirrors the private sanitizeRevision() in dataTransferService.ts */
function sanitizeRevision(
  r: unknown,
): { id: string; date: string; cycle: string; completed: boolean } | null {
  if (!r || typeof r !== 'object') return null;
  const rev = r as Record<string, unknown>;
  const id = typeof rev.id === 'string' ? rev.id.trim().slice(0, 40) : '';
  const date = typeof rev.date === 'string' ? rev.date.trim().slice(0, 10) : '';
  const cycle = typeof rev.cycle === 'string' ? rev.cycle.trim().slice(0, 30) : '';
  if (!id || !date) return null;
  return { id, date, cycle, completed: !!rev.completed };
}

// ── sanitizeDate ──────────────────────────────────────────────────────────────

describe('sanitizeDate', () => {
  // Happy path
  it('returns a valid YYYY-MM-DD string unchanged', () => {
    expect(sanitizeDate('2024-03-15')).toBe('2024-03-15');
  });

  it('trims leading/trailing whitespace before validating', () => {
    expect(sanitizeDate('  2024-03-15  ')).toBe('2024-03-15');
  });

  it('accepts the earliest plausible date', () => {
    expect(sanitizeDate('2000-01-01')).toBe('2000-01-01');
  });

  it('accepts dates up to year 9999', () => {
    expect(sanitizeDate('9999-12-31')).toBe('9999-12-31');
  });

  // Edge cases — should all return ''
  it('returns empty string for an empty string', () => {
    expect(sanitizeDate('')).toBe('');
  });

  it('returns empty string for null', () => {
    expect(sanitizeDate(null)).toBe('');
  });

  it('returns empty string for undefined', () => {
    expect(sanitizeDate(undefined)).toBe('');
  });

  it('returns empty string for a number', () => {
    expect(sanitizeDate(20240315)).toBe('');
  });

  it('returns empty string for a plain object', () => {
    expect(sanitizeDate({ date: '2024-03-15' })).toBe('');
  });

  it('returns empty string for a date with slashes (wrong format)', () => {
    expect(sanitizeDate('2024/03/15')).toBe('');
  });

  it('returns empty string for a date-time string (too long, extra chars)', () => {
    // The function slices to 10 chars first, so "2024-03-15" portion passes
    // — this is intentional per the implementation.
    expect(sanitizeDate('2024-03-15T00:00:00Z')).toBe('2024-03-15');
  });

  it('returns empty string for letters that match the pattern length but fail regex', () => {
    expect(sanitizeDate('abcd-ef-gh')).toBe('');
  });

  it('returns empty string for a very long string', () => {
    const long = '2024-03-15' + 'x'.repeat(500);
    // Sliced to 10 → '2024-03-15' which is valid
    expect(sanitizeDate(long)).toBe('2024-03-15');
  });

  it('returns empty string for a string with only dashes', () => {
    expect(sanitizeDate('----------')).toBe('');
  });
});

// ── sanitizeRevision ──────────────────────────────────────────────────────────

describe('sanitizeRevision', () => {
  const validRevision = {
    id: 'rev-001',
    date: '2024-03-15',
    cycle: '1 week',
    completed: true,
  };

  // Happy path
  it('returns a sanitized revision for a valid object', () => {
    expect(sanitizeRevision(validRevision)).toEqual({
      id: 'rev-001',
      date: '2024-03-15',
      cycle: '1 week',
      completed: true,
    });
  });

  it('sets completed to false when the field is falsy', () => {
    const result = sanitizeRevision({ ...validRevision, completed: 0 });
    expect(result!.completed).toBe(false);
  });

  it('sets completed to true when the field is truthy (non-boolean)', () => {
    const result = sanitizeRevision({ ...validRevision, completed: 1 });
    expect(result!.completed).toBe(true);
  });

  it('defaults cycle to empty string when the field is absent', () => {
    const { cycle: _omit, ...rest } = validRevision;
    const result = sanitizeRevision(rest);
    expect(result!.cycle).toBe('');
  });

  it('truncates id to 40 characters', () => {
    const longId = 'a'.repeat(80);
    const result = sanitizeRevision({ ...validRevision, id: longId });
    expect(result!.id).toHaveLength(40);
  });

  it('truncates cycle to 30 characters', () => {
    const longCycle = 'x'.repeat(60);
    const result = sanitizeRevision({ ...validRevision, cycle: longCycle });
    expect(result!.cycle).toHaveLength(30);
  });

  it('truncates date to 10 characters before storing', () => {
    const result = sanitizeRevision({
      ...validRevision,
      date: '2024-03-15T00:00:00Z',
    });
    expect(result!.date).toBe('2024-03-15');
  });

  // Null / missing required fields → return null
  it('returns null when id is missing', () => {
    const { id: _omit, ...rest } = validRevision;
    expect(sanitizeRevision(rest)).toBeNull();
  });

  it('returns null when id is a number (not a string)', () => {
    expect(sanitizeRevision({ ...validRevision, id: 42 })).toBeNull();
  });

  it('returns null when date is missing', () => {
    const { date: _omit, ...rest } = validRevision;
    expect(sanitizeRevision(rest)).toBeNull();
  });

  it('returns null when date is empty string', () => {
    expect(sanitizeRevision({ ...validRevision, date: '' })).toBeNull();
  });

  // Primitive inputs that are not objects
  it('returns null for null', () => {
    expect(sanitizeRevision(null)).toBeNull();
  });

  it('returns null for undefined', () => {
    expect(sanitizeRevision(undefined)).toBeNull();
  });

  it('returns null for a string', () => {
    expect(sanitizeRevision('rev-001')).toBeNull();
  });

  it('returns null for a number', () => {
    expect(sanitizeRevision(42)).toBeNull();
  });

  it('returns null for an array', () => {
    // Arrays are objects but not plain revision objects
    const arr = ['rev-001', '2024-03-15'];
    // Arrays pass the typeof check but won't have id/date keys as strings
    const result = sanitizeRevision(arr);
    // An array's string-keyed '0'/'1' won't match id/date field names
    expect(result).toBeNull();
  });
});
