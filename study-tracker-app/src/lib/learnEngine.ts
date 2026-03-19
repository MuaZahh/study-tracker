// src/lib/learnEngine.ts
import { fisherYatesShuffle } from './shuffle';
import type { Flashcard } from '@/src/types/database';
import type { LearnQuestion } from '@/src/types/study';

/**
 * Generate multiple-choice questions from a deck of flashcards.
 * Each question shows card.back as prompt, card.front as correct answer,
 * and 3 random other card.front values as distractors.
 * Returns empty array if deck has fewer than 4 cards.
 */
export function generateQuestions(cards: Flashcard[]): LearnQuestion[] {
  if (cards.length < 4) return [];
  const shuffled = fisherYatesShuffle(cards);
  return shuffled.map((card) => {
    const others = cards.filter((c) => c.id !== card.id);
    const distractors = fisherYatesShuffle(others).slice(0, 3).map((c) => c.front);
    const options = fisherYatesShuffle([card.front, ...distractors]);
    return {
      card,
      prompt: card.back,
      correctAnswer: card.front,
      options,
    };
  });
}

/**
 * Build re-queue questions for cards that were answered wrong.
 * Re-randomizes distractors and shuffles options.
 */
export function buildRequeue(
  wrongCards: Flashcard[],
  allCards: Flashcard[],
): LearnQuestion[] {
  return fisherYatesShuffle(wrongCards).map((card) => {
    const others = allCards.filter((c) => c.id !== card.id);
    const distractors = fisherYatesShuffle(others).slice(0, 3).map((c) => c.front);
    const options = fisherYatesShuffle([card.front, ...distractors]);
    return {
      card,
      prompt: card.back,
      correctAnswer: card.front,
      options,
    };
  });
}

/** Max times a card can be re-queued before giving up */
export const MAX_ATTEMPTS = 3;

/** Delay before auto-advancing on correct answer (ms) */
export const CORRECT_DELAY_MS = 1500;
