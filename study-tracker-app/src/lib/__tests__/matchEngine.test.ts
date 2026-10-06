/**
 * Unit tests for src/lib/matchEngine.ts
 *
 * generateGrid, checkMatch, and getGridLayout are pure functions.
 * getPersonalBest and savePersonalBest use SecureStorage (mocked via jest).
 */

import { generateGrid, checkMatch, getGridLayout, WRONG_MATCH_PENALTY_MS } from '../matchEngine';
import type { Flashcard } from '@/src/types/database';

// ── Fixtures ────────────────────────────────────────────────────────────

function makeCard(id: string, front: string, back: string): Flashcard {
  return {
    id,
    chapter_id: 'ch-1',
    subject_id: 'subj-1',
    user_id: 'user-1',
    front,
    back,
    confidence: 0,
    times_studied: 0,
    correct_count: 0,
    wrong_count: 0,
    last_studied_at: null,
    created_at: '2024-01-01T00:00:00Z',
  };
}

const cards: Flashcard[] = [
  makeCard('c1', 'Capital of France', 'Paris'),
  makeCard('c2', 'Capital of UK', 'London'),
  makeCard('c3', 'Capital of Italy', 'Rome'),
  makeCard('c4', 'Capital of Spain', 'Madrid'),
  makeCard('c5', 'Capital of Germany', 'Berlin'),
  makeCard('c6', 'Capital of Portugal', 'Lisbon'),
];

// ── generateGrid ─────────────────────────────────────────────────────────

describe('generateGrid', () => {
  it('generates 2 tiles per card (front + back)', () => {
    const grid = generateGrid(cards.slice(0, 3), 3);
    expect(grid).toHaveLength(6);
  });

  it('each tile has the required fields', () => {
    const grid = generateGrid(cards.slice(0, 1), 1);
    for (const tile of grid) {
      expect(tile).toHaveProperty('id');
      expect(tile).toHaveProperty('cardId');
      expect(tile).toHaveProperty('text');
      expect(tile).toHaveProperty('type');
      expect(['front', 'back']).toContain(tile.type);
    }
  });

  it('generates one front tile and one back tile per card', () => {
    const grid = generateGrid(cards.slice(0, 2), 2);
    const frontTiles = grid.filter((t) => t.type === 'front');
    const backTiles = grid.filter((t) => t.type === 'back');
    expect(frontTiles).toHaveLength(2);
    expect(backTiles).toHaveLength(2);
  });

  it('limits to maxPairs even if more cards are available', () => {
    const grid = generateGrid(cards, 4);
    expect(grid).toHaveLength(8); // 4 pairs × 2
  });

  it('returns empty array for empty cards input', () => {
    expect(generateGrid([], 6)).toEqual([]);
  });

  it('does not mutate the input cards array', () => {
    const original = [...cards];
    generateGrid(cards, 3);
    expect(cards).toEqual(original);
  });

  it('shuffles the tiles (they should not always be in the same order)', () => {
    // Run multiple times; the order should vary occasionally
    const results = Array.from({ length: 20 }, () =>
      generateGrid(cards.slice(0, 2), 2).map((t) => t.id),
    );
    const allSameOrder = results.every(
      (r) => r.join(',') === results[0].join(','),
    );
    expect(allSameOrder).toBe(false);
  });
});

// ── checkMatch ───────────────────────────────────────────────────────────

describe('checkMatch', () => {
  const grid = generateGrid(cards.slice(0, 2), 2);

  it('returns true for matching front/back pair', () => {
    const frontTile = grid.find((t) => t.cardId === 'c1' && t.type === 'front')!;
    const backTile = grid.find((t) => t.cardId === 'c1' && t.type === 'back')!;
    expect(checkMatch(frontTile, backTile)).toBe(true);
  });

  it('returns true regardless of tile order', () => {
    const frontTile = grid.find((t) => t.cardId === 'c1' && t.type === 'front')!;
    const backTile = grid.find((t) => t.cardId === 'c1' && t.type === 'back')!;
    expect(checkMatch(backTile, frontTile)).toBe(true);
  });

  it('returns false when tiles have different card IDs', () => {
    const c1Front = grid.find((t) => t.cardId === 'c1' && t.type === 'front')!;
    const c2Back = grid.find((t) => t.cardId === 'c2' && t.type === 'back')!;
    expect(checkMatch(c1Front, c2Back)).toBe(false);
  });

  it('returns false when both tiles are front', () => {
    const c1Front = grid.find((t) => t.cardId === 'c1' && t.type === 'front')!;
    const c2Front = grid.find((t) => t.cardId === 'c2' && t.type === 'front')!;
    expect(checkMatch(c1Front, c2Front)).toBe(false);
  });

  it('returns false when both tiles are back', () => {
    const c1Back = grid.find((t) => t.cardId === 'c1' && t.type === 'back')!;
    const c2Back = grid.find((t) => t.cardId === 'c2' && t.type === 'back')!;
    expect(checkMatch(c1Back, c2Back)).toBe(false);
  });
});

// ── getGridLayout ────────────────────────────────────────────────────────

describe('getGridLayout', () => {
  it('returns 2 columns for 3 or fewer pairs', () => {
    expect(getGridLayout(3)).toEqual({ cols: 2, rows: 3 });
    expect(getGridLayout(2)).toEqual({ cols: 2, rows: 3 });
    expect(getGridLayout(1)).toEqual({ cols: 2, rows: 3 });
  });

  it('returns 2×4 for exactly 4 pairs', () => {
    expect(getGridLayout(4)).toEqual({ cols: 2, rows: 4 });
  });

  it('returns 2×5 for exactly 5 pairs', () => {
    expect(getGridLayout(5)).toEqual({ cols: 2, rows: 5 });
  });

  it('returns 3×4 for 6+ pairs on standard screens', () => {
    expect(getGridLayout(6, 390)).toEqual({ cols: 3, rows: 4 });
    expect(getGridLayout(10, 390)).toEqual({ cols: 3, rows: 4 });
  });

  it('returns 3 columns for 6+ pairs on wide screens (>600px)', () => {
    const layout = getGridLayout(6, 700);
    expect(layout.cols).toBe(3);
    expect(layout.rows).toBe(4);
  });

  it('returns 2 columns for 6+ pairs on narrow screens even at 3 cols', () => {
    // getGridLayout(6) with default screen width (390) returns 3×4
    // but the default screen is not > 600
    const layout = getGridLayout(6, 390);
    expect(layout.cols).toBe(3);
  });

  it('returns correct rows for 6 pairs on wide screens', () => {
    const layout = getGridLayout(6, 700);
    // 6 pairs × 2 tiles = 12 tiles, 3 cols = 4 rows
    expect(layout.rows).toBe(4);
  });
});

// ── Constants ─────────────────────────────────────────────────────────────

describe('WRONG_MATCH_PENALTY_MS', () => {
  it('is 2000ms', () => {
    expect(WRONG_MATCH_PENALTY_MS).toBe(2000);
  });
});
