/**
 * Unit tests for src/constants/subjectColors.ts
 *
 * All exports are pure data/functions — no native dependencies.
 */

import {
  getSubjectColorIndex,
  getSubjectColor,
  resolveSubjectAccent,
  DEFAULT_COLOR_INDEX,
  PICKER_COLORS,
  SUBJECT_COLORS,
  FROSTED_GLASS,
} from '../subjectColors';

// ── Constants ─────────────────────────────────────────────────────────────────

describe('SUBJECT_COLORS / FROSTED_GLASS', () => {
  it('exports exactly 7 preset colors', () => {
    expect(SUBJECT_COLORS).toHaveLength(7);
  });

  it('every preset color has a non-empty accent hex string', () => {
    for (const c of SUBJECT_COLORS) {
      expect(typeof c.accent).toBe('string');
      expect(c.accent.startsWith('#')).toBe(true);
    }
  });

  it('every preset color bg is FROSTED_GLASS', () => {
    for (const c of SUBJECT_COLORS) {
      expect(c.bg).toBe(FROSTED_GLASS);
    }
  });

  it('FROSTED_GLASS is a semi-transparent rgba string', () => {
    expect(FROSTED_GLASS).toMatch(/^rgba\(/);
  });
});

describe('DEFAULT_COLOR_INDEX', () => {
  it('is 0', () => {
    expect(DEFAULT_COLOR_INDEX).toBe(0);
  });
});

describe('PICKER_COLORS', () => {
  it('contains one fewer color than SUBJECT_COLORS', () => {
    expect(PICKER_COLORS).toHaveLength(SUBJECT_COLORS.length - 1);
  });

  it('does not include the default color (index 0)', () => {
    expect(PICKER_COLORS).not.toContain(SUBJECT_COLORS[DEFAULT_COLOR_INDEX]);
  });
});

// ── getSubjectColorIndex ──────────────────────────────────────────────────────

describe('getSubjectColorIndex', () => {
  it('returns a number in [0, SUBJECT_COLORS.length)', () => {
    const names = ['Chemistry', 'Physics', 'Maths', 'Biology', 'History', 'English', 'Art'];
    for (const name of names) {
      const idx = getSubjectColorIndex(name);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(SUBJECT_COLORS.length);
    }
  });

  it('is deterministic — same name always returns same index', () => {
    expect(getSubjectColorIndex('Chemistry')).toBe(getSubjectColorIndex('Chemistry'));
    expect(getSubjectColorIndex('Physics')).toBe(getSubjectColorIndex('Physics'));
  });

  it('is case-insensitive (lowercased before hashing)', () => {
    expect(getSubjectColorIndex('chemistry')).toBe(getSubjectColorIndex('Chemistry'));
    expect(getSubjectColorIndex('CHEMISTRY')).toBe(getSubjectColorIndex('chemistry'));
  });

  it('returns different indices for clearly distinct names (usually)', () => {
    // Hash collisions are possible but extremely unlikely for very different names.
    const idxChem = getSubjectColorIndex('Chemistry');
    const idxMath = getSubjectColorIndex('Mathematics');
    const idxHist = getSubjectColorIndex('Ancient History of the Roman Empire');
    // At least one pair should differ (if all three were identical it would be a
    // highly improbable collision — in practice this never happens for these names).
    const allSame = idxChem === idxMath && idxMath === idxHist;
    expect(allSame).toBe(false);
  });

  it('handles an empty string without throwing', () => {
    expect(() => getSubjectColorIndex('')).not.toThrow();
    const idx = getSubjectColorIndex('');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(SUBJECT_COLORS.length);
  });
});

// ── getSubjectColor ───────────────────────────────────────────────────────────

describe('getSubjectColor', () => {
  it('returns a color with an accent and bg property', () => {
    const color = getSubjectColor('Physics');
    expect(color).toHaveProperty('accent');
    expect(color).toHaveProperty('bg');
  });

  it('returns a color from SUBJECT_COLORS', () => {
    const color = getSubjectColor('Physics');
    expect(SUBJECT_COLORS).toContain(color);
  });

  it('is deterministic', () => {
    expect(getSubjectColor('Biology')).toBe(getSubjectColor('Biology'));
  });
});

// ── resolveSubjectAccent ──────────────────────────────────────────────────────

describe('resolveSubjectAccent', () => {
  it('uses custom_color when provided', () => {
    const result = resolveSubjectAccent({
      name: 'Chemistry',
      custom_color: '#FF00FF',
    });
    expect(result.accent).toBe('#FF00FF');
    expect(result.bg).toBe(FROSTED_GLASS);
  });

  it('ignores color_index when custom_color is set', () => {
    const result = resolveSubjectAccent({
      name: 'Chemistry',
      color_index: 3,
      custom_color: '#ABCDEF',
    });
    expect(result.accent).toBe('#ABCDEF');
  });

  it('uses color_index when custom_color is absent', () => {
    const result = resolveSubjectAccent({
      name: 'Chemistry',
      color_index: 2,
    });
    expect(result).toEqual(SUBJECT_COLORS[2]);
  });

  it('uses color_index 0 (default) correctly', () => {
    const result = resolveSubjectAccent({
      name: 'Chemistry',
      color_index: 0,
    });
    expect(result).toEqual(SUBJECT_COLORS[0]);
  });

  it('falls back to name-hash when both custom_color and color_index are absent', () => {
    const result = resolveSubjectAccent({ name: 'Physics' });
    expect(result).toEqual(getSubjectColor('Physics'));
  });

  it('falls back to name-hash when color_index is null', () => {
    const result = resolveSubjectAccent({ name: 'Physics', color_index: null });
    expect(result).toEqual(getSubjectColor('Physics'));
  });

  it('falls back to name-hash when custom_color is null', () => {
    const result = resolveSubjectAccent({ name: 'Physics', custom_color: null });
    expect(result).toEqual(getSubjectColor('Physics'));
  });

  it('falls back to name-hash when color_index is out of range', () => {
    // An out-of-range index means SUBJECT_COLORS[99] is undefined, so falls through.
    const result = resolveSubjectAccent({ name: 'Physics', color_index: 99 });
    expect(result).toEqual(getSubjectColor('Physics'));
  });

  it('returns an accent string (hex or rgba)', () => {
    const result = resolveSubjectAccent({ name: 'Chemistry' });
    expect(typeof result.accent).toBe('string');
    expect(result.accent.length).toBeGreaterThan(0);
  });

  it('always returns a bg equal to FROSTED_GLASS for preset/name-hash colors', () => {
    const result = resolveSubjectAccent({ name: 'Mathematics' });
    expect(result.bg).toBe(FROSTED_GLASS);
  });
});
