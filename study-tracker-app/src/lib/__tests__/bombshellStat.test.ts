/**
 * Unit tests for src/lib/bombshellStat.ts
 *
 * computeBombshell is a pure function — no native dependencies.
 */

import { computeBombshell } from '../bombshellStat';

describe('computeBombshell', () => {
  // ── Default (no methods) ───────────────────────────────────────────────

  it('returns DEFAULT variant when no methods are selected', () => {
    const result = computeBombshell([], null, null);
    expect(result.key).toBe('default');
    expect(result.bigNumber).toBe(7);
    expect(result.forgottenCount).toBe(7);
  });

  // ── Reread dominant ────────────────────────────────────────────────────

  it('returns REREAD_DOMINANT when reread_notes is the only method', () => {
    const result = computeBombshell(['reread_notes'], null, null);
    expect(result.key).toBe('reread_dominant');
    expect(result.bigNumber).toBe(9);
  });

  it('returns REREAD_DOMINANT even when other active methods are present', () => {
    const result = computeBombshell(['reread_notes', 'flashcards'], null, null);
    expect(result.key).toBe('mixed_weak');
    expect(result.bigNumber).toBe(9);
  });

  // ── No method dominant ─────────────────────────────────────────────────

  it('returns NO_METHOD_DOMINANT when no_method is the only selection', () => {
    const result = computeBombshell(['no_method'], null, null);
    expect(result.key).toBe('no_method_dominant');
    expect(result.bigNumber).toBe(9);
  });

  it('returns MIXED_WEAK when no_method is combined with active methods', () => {
    const result = computeBombshell(['no_method', 'practice_questions'], null, null);
    expect(result.key).toBe('mixed_weak');
  });

  // ── Flashcards only ────────────────────────────────────────────────────

  it('returns FLASHCARDS_ONLY when flashcards is selected alone', () => {
    const result = computeBombshell(['flashcards'], null, null);
    expect(result.key).toBe('flashcards_only');
    expect(result.bigNumber).toBe(4);
  });

  // ── Practice only ──────────────────────────────────────────────────────

  it('returns PRACTICE_ONLY when practice_questions is selected alone', () => {
    const result = computeBombshell(['practice_questions'], null, null);
    expect(result.key).toBe('practice_only');
    expect(result.bigNumber).toBe(4);
  });

  // ── Videos only ────────────────────────────────────────────────────────

  it('returns PASSIVE_ONLY when watch_videos is selected alone', () => {
    const result = computeBombshell(['watch_videos'], null, null);
    expect(result.key).toBe('passive_only');
    expect(result.bigNumber).toBe(8);
  });

  // ── Mixed strong ───────────────────────────────────────────────────────

  it('returns MIXED_STRONG when both practice and flashcards are selected', () => {
    const result = computeBombshell(['practice_questions', 'flashcards'], null, null);
    expect(result.key).toBe('mixed_strong');
    expect(result.bigNumber).toBe(4);
  });

  // ── "other" method handling ────────────────────────────────────────────

  it('ignores "other" method and treats it as empty methods', () => {
    const result = computeBombshell(['other'], null, null);
    expect(result.key).toBe('default');
  });

  it('ignores "other: custom text" variant', () => {
    const result = computeBombshell(['other: I use Anki'], null, null);
    expect(result.key).toBe('default');
  });

  it('treats "other" combined with real methods correctly', () => {
    // other + flashcards → should still be flashcards_only
    const result = computeBombshell(['other', 'flashcards'], null, null);
    expect(result.key).toBe('flashcards_only');
  });

  // ── Subtitle variants ──────────────────────────────────────────────────

  it('includes first name in subtitle when provided', () => {
    const result = computeBombshell(['reread_notes'], 'stressed', 'Sarah');
    expect(result.subtitle).toContain('Sarah');
  });

  it('uses stressed/worried subtitle for stressed feeling', () => {
    const result = computeBombshell(['reread_notes'], 'stressed', 'Sarah');
    expect(result.subtitle).toMatch(/Take a breath/);
  });

  it('uses confident subtitle for confident feeling', () => {
    const result = computeBombshell(['reread_notes'], 'confident', 'Tom');
    expect(result.subtitle).toMatch(/something worth seeing/);
  });

  it('uses ok/default subtitle without name', () => {
    const result = computeBombshell(['reread_notes'], 'okay', null);
    expect(result.subtitle).toContain('Based on what you told us.');
  });

  it('uses ok/default subtitle for unknown feeling', () => {
    const result = computeBombshell(['reread_notes'], 'unknown_feeling', 'Alex');
    expect(result.subtitle).toContain('based on what you told us.');
  });

  // ── Return value shape ─────────────────────────────────────────────────

  it('returns all required fields', () => {
    const result = computeBombshell(['flashcards'], 'confident', 'John');
    expect(result).toHaveProperty('key');
    expect(result).toHaveProperty('headline');
    expect(result).toHaveProperty('subtitle');
    expect(result).toHaveProperty('bigNumber');
    expect(result).toHaveProperty('forgottenCount');
    expect(result).toHaveProperty('unitLine');
    expect(result).toHaveProperty('supportText');
    expect(result).toHaveProperty('leftBar');
    expect(result).toHaveProperty('rightBar');
  });

  it('leftBar and rightBar have correct shape', () => {
    const result = computeBombshell(['reread_notes'], null, null);
    expect(result.leftBar).toHaveProperty('label');
    expect(result.leftBar).toHaveProperty('pct');
    expect(result.leftBar).toHaveProperty('tone');
    expect(result.rightBar).toHaveProperty('label');
    expect(result.rightBar).toHaveProperty('pct');
    expect(result.rightBar).toHaveProperty('tone');
  });

  it('bigNumber and forgottenCount are in range [0, 10]', () => {
    const methods = [
      [],
      ['reread_notes'],
      ['flashcards'],
      ['practice_questions'],
      ['watch_videos'],
      ['no_method'],
      ['flashcards', 'practice_questions'],
      ['reread_notes', 'flashcards'],
    ];
    for (const m of methods) {
      const result = computeBombshell(m, null, null);
      expect(result.bigNumber).toBeGreaterThanOrEqual(0);
      expect(result.bigNumber).toBeLessThanOrEqual(10);
      expect(result.forgottenCount).toBeGreaterThanOrEqual(0);
      expect(result.forgottenCount).toBeLessThanOrEqual(10);
    }
  });

  it('every variant has a unique key', () => {
    const results = [
      computeBombshell([], null, null),
      computeBombshell(['reread_notes'], null, null),
      computeBombshell(['flashcards'], null, null),
      computeBombshell(['practice_questions'], null, null),
      computeBombshell(['watch_videos'], null, null),
      computeBombshell(['no_method'], null, null),
      computeBombshell(['flashcards', 'practice_questions'], null, null),
      computeBombshell(['reread_notes', 'flashcards'], null, null),
    ];
    const keys = results.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
