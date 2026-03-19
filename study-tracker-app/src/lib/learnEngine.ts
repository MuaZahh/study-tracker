// src/lib/learnEngine.ts
import { fisherYatesShuffle } from './shuffle';
import type { Flashcard } from '@/src/types/database';
import type { LearnQuestion } from '@/src/types/study';

/**
 * Filter flashcards that are eligible for Learn Mode.
 * Only AI-generated cards with stored distractors qualify.
 */
export function getLearnEligibleCards(cards: Flashcard[]): Flashcard[] {
  return cards.filter(
    (c) => c.source === 'ai' && Array.isArray(c.distractors) && c.distractors.length === 3
  );
}

/**
 * Generate multiple-choice questions from AI-generated flashcards.
 * Uses stored distractors (not random cards from deck).
 * Returns empty array if fewer than 1 eligible card.
 */
export function generateQuestions(cards: Flashcard[]): LearnQuestion[] {
  const eligible = getLearnEligibleCards(cards);
  if (eligible.length === 0) return [];

  const shuffled = fisherYatesShuffle(eligible);
  return shuffled.map((card) => {
    // Use stored distractors — guaranteed to be 3 plausible wrong answers
    const distractors = card.distractors!;
    const options = fisherYatesShuffle([card.back, ...distractors]);
    return {
      card,
      prompt: card.front,          // show the question
      correctAnswer: card.back,     // correct answer is the back
      options,                      // 4 shuffled options (1 correct + 3 distractors)
    };
  });
}

/**
 * Build re-queue questions for cards that were answered wrong.
 * Re-shuffles options but uses the same stored distractors.
 */
export function buildRequeue(wrongCards: Flashcard[]): LearnQuestion[] {
  return fisherYatesShuffle(wrongCards).map((card) => {
    const distractors = card.distractors!;
    const options = fisherYatesShuffle([card.back, ...distractors]);
    return {
      card,
      prompt: card.front,
      correctAnswer: card.back,
      options,
    };
  });
}

/** Max times a card can be re-queued before giving up */
export const MAX_ATTEMPTS = 3;

/** Delay before auto-advancing on correct answer (ms) */
export const CORRECT_DELAY_MS = 1500;
