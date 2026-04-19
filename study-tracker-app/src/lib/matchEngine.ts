import { SecureStorage } from './secureStorage';
import { fisherYatesShuffle } from './shuffle';
import { SCREEN_WIDTH } from '@/src/constants/responsive';
import type { Flashcard } from '@/src/types/database';

export interface MatchTile {
  id: string;
  cardId: string;
  text: string;
  type: 'front' | 'back';
}

export function generateGrid(cards: Flashcard[], maxPairs = 6): MatchTile[] {
  const selected = fisherYatesShuffle(cards).slice(0, maxPairs);
  const tiles: MatchTile[] = [];
  for (const card of selected) {
    tiles.push({ id: `${card.id}-front`, cardId: card.id, text: card.front, type: 'front' });
    tiles.push({ id: `${card.id}-back`, cardId: card.id, text: card.back, type: 'back' });
  }
  return fisherYatesShuffle(tiles);
}

export function checkMatch(tile1: MatchTile, tile2: MatchTile): boolean {
  return tile1.cardId === tile2.cardId && tile1.type !== tile2.type;
}

export function getGridLayout(
  pairCount: number,
  screenWidth: number = SCREEN_WIDTH,
): { cols: number; rows: number } {
  if (pairCount <= 3) return { cols: 2, rows: 3 };
  if (pairCount <= 4) return { cols: 2, rows: 4 };
  // 6+ pairs on wider devices (foldables/tablets) → 3 columns
  if (pairCount >= 6 && screenWidth > 600) {
    const rows = Math.ceil((pairCount * 2) / 3);
    return { cols: 3, rows };
  }
  if (pairCount <= 5) return { cols: 2, rows: 5 };
  return { cols: 3, rows: 4 };
}

const BEST_KEY_PREFIX = 'match-best.';

export async function getPersonalBest(subjectId: string): Promise<number | null> {
  const val = await SecureStorage.getItem(`${BEST_KEY_PREFIX}${subjectId}`);
  return val ? parseInt(val, 10) : null;
}

export async function savePersonalBest(subjectId: string, timeMs: number): Promise<void> {
  await SecureStorage.setItem(`${BEST_KEY_PREFIX}${subjectId}`, String(timeMs));
}

export const WRONG_MATCH_PENALTY_MS = 2000;
