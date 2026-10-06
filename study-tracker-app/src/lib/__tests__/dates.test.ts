/**
 * Unit tests for src/lib/dates.ts
 *
 * formatLocalDate and todayLocal are pure functions — no native dependencies.
 */

import { formatLocalDate, todayLocal } from '../dates';

describe('formatLocalDate', () => {
  it('formats a known date as YYYY-MM-DD', () => {
    const d = new Date(2024, 0, 15); // Jan 15, 2024
    expect(formatLocalDate(d)).toBe('2024-01-15');
  });

  it('pads single-digit month and day with zeros', () => {
    const d = new Date(2024, 2, 5); // Mar 5, 2024
    expect(formatLocalDate(d)).toBe('2024-03-05');
  });

  it('handles last day of year', () => {
    const d = new Date(2024, 11, 31); // Dec 31, 2024
    expect(formatLocalDate(d)).toBe('2024-12-31');
  });

  it('handles first day of year', () => {
    const d = new Date(2025, 0, 1); // Jan 1, 2025
    expect(formatLocalDate(d)).toBe('2025-01-01');
  });

  it('handles leap day', () => {
    const d = new Date(2024, 1, 29); // Feb 29, 2024
    expect(formatLocalDate(d)).toBe('2024-02-29');
  });

  it('handles dates across year boundaries', () => {
    const d = new Date(2023, 11, 31); // Dec 31, 2023
    expect(formatLocalDate(d)).toBe('2023-12-31');
  });
});

describe('todayLocal', () => {
  it('returns a string in YYYY-MM-DD format', () => {
    const today = todayLocal();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('matches formatLocalDate(new Date())', () => {
    const today = todayLocal();
    const expected = formatLocalDate(new Date());
    expect(today).toBe(expected);
  });
});
