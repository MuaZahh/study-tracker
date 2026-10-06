/**
 * Unit tests for src/lib/shuffle.ts
 *
 * fisherYatesShuffle is a pure function — no native dependencies.
 */

import { fisherYatesShuffle } from '../shuffle';

describe('fisherYatesShuffle', () => {
  it('returns an array with the same length', () => {
    const input = [1, 2, 3, 4, 5];
    const result = fisherYatesShuffle(input);
    expect(result).toHaveLength(input.length);
  });

  it('returns an array containing the same elements (multiset equality)', () => {
    const input = [1, 2, 3, 4, 5];
    const result = fisherYatesShuffle(input);
    expect(result.sort()).toEqual(input.sort());
  });

  it('does not mutate the original array', () => {
    const input = [1, 2, 3, 4, 5];
    const original = [...input];
    fisherYatesShuffle(input);
    expect(input).toEqual(original);
  });

  it('returns an empty array for an empty input', () => {
    expect(fisherYatesShuffle([])).toEqual([]);
  });

  it('returns a single-element array unchanged', () => {
    expect(fisherYatesShuffle([42])).toEqual([42]);
  });

  it('handles arrays with mixed types', () => {
    const input = [1, 'hello', true, null, { id: 1 }];
    const result = fisherYatesShuffle(input);
    expect(result).toHaveLength(input.length);
    expect(result).toEqual(expect.arrayContaining(input));
  });

  it('handles very large arrays without throwing', () => {
    const input = Array.from({ length: 10000 }, (_, i) => i);
    expect(() => fisherYatesShuffle(input)).not.toThrow();
    expect(fisherYatesShuffle(input)).toHaveLength(10000);
  });

  it('is deterministic about the input reference (does not share output with input)', () => {
    const input = [1, 2, 3];
    const result = fisherYatesShuffle(input);
    result.push(4);
    expect(input).toHaveLength(3);
  });

  it('does not crash on a readonly array as input', () => {
    const input: readonly number[] = [10, 20, 30];
    const result = fisherYatesShuffle(input);
    expect(result).toHaveLength(3);
  });

  it('is pseudo-random but produces valid results each call', () => {
    // Run multiple shuffles; each should have the same elements
    for (let i = 0; i < 10; i++) {
      const input = ['a', 'b', 'c', 'd', 'e'];
      const result = fisherYatesShuffle(input);
      expect(result.sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    }
  });
});
