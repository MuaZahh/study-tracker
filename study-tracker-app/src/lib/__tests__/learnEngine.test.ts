/**
 * Unit tests for src/lib/learnEngine.ts
 *
 * All exports are pure functions — no native dependencies.
 */

import {
  getLearnEligibleCards,
  generateQuestions,
  buildRequeue,
  MAX_ATTEMPTS,
  CORRECT_DELAY_MS,
} from '../learnEngine';
import type { Flashcard } from '@/src/types/database';

// ── Fixtures ────────────────────────────────────────────────────────────

function makeCard(overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id: 'card-1',
    chapter_id: 'ch-1',
    subject_id: 'subj-1',
    user_id: 'user-1',
    front: 'What is water?',
    back: 'H2O',
    confidence: 0,
    times_studied: 0,
    correct_count: 0,
    wrong_count: 0,
    last_studied_at: null,
    source: 'manual',
    distractors: null,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

const aiCardWithDistractors: Flashcard = makeCard({
  id: 'ai-1',
  source: 'ai',
  distractors: ['CO2', 'NaCl', 'O2'],
  front: 'What is the chemical formula for water?',
  back: 'H2O',
});

const aiCardNoDistractors: Flashcard = makeCard({
  id: 'ai-2',
  source: 'ai',
  distractors: [],
});

const aiCardPartialDistractors: Flashcard = makeCard({
  id: 'ai-3',
  source: 'ai',
  distractors: ['CO2', 'NaCl'],
});

const manualCard: Flashcard = makeCard({
  id: 'manual-1',
  source: 'manual',
});

// ── getLearnEligibleCards ─────────────────────────────────────────────────

describe('getLearnEligibleCards', () => {
  it('returns only AI cards with exactly 3 distractors', () => {
    const eligible = getLearnEligibleCards([
      aiCardWithDistractors,
      aiCardNoDistractors,
      aiCardPartialDistractors,
      manualCard,
    ]);
    expect(eligible).toHaveLength(1);
    expect(eligible[0].id).toBe('ai-1');
  });

  it('returns empty array when no cards are AI with 3 distractors', () => {
    expect(getLearnEligibleCards([manualCard, aiCardNoDistractors])).toHaveLength(0);
  });

  it('returns empty array for empty input', () => {
    expect(getLearnEligibleCards([])).toHaveLength(0);
  });

  it('handles cards with null distractors', () => {
    expect(getLearnEligibleCards([makeCard({ source: 'ai', distractors: null })])).toHaveLength(0);
  });

  it('handles cards with undefined distractors', () => {
    const card = makeCard({ source: 'ai' });
    delete (card as any).distractors;
    expect(getLearnEligibleCards([card])).toHaveLength(0);
  });
});

// ── generateQuestions ─────────────────────────────────────────────────────

describe('generateQuestions', () => {
  it('generates a LearnQuestion for each eligible card', () => {
    const questions = generateQuestions([aiCardWithDistractors, aiCardNoDistractors, manualCard]);
    expect(questions).toHaveLength(1);
  });

  it('sets prompt to the card front', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.prompt).toBe('What is the chemical formula for water?');
  });

  it('sets correctAnswer to the card back', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.correctAnswer).toBe('H2O');
  });

  it('includes exactly 4 options (1 correct + 3 distractors)', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.options).toHaveLength(4);
  });

  it('includes the correct answer in the options', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.options).toContain('H2O');
  });

  it('includes all distractors in the options', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.options).toContain('CO2');
    expect(q.options).toContain('NaCl');
    expect(q.options).toContain('O2');
  });

  it('shuffles the options (not deterministic)', () => {
    // Run multiple times; the order should vary occasionally
    const results = Array.from({ length: 20 }, () =>
      generateQuestions([aiCardWithDistractors])[0].options,
    );
    const allSameOrder = results.every(
      (r) => r.join(',') === results[0].join(','),
    );
    // It's theoretically possible but astronomically unlikely all 20 runs
    // produce the same order (1/(4!)^20 ~ 0)
    expect(allSameOrder).toBe(false);
  });

  it('preserves the original card reference in the question', () => {
    const [q] = generateQuestions([aiCardWithDistractors]);
    expect(q.card).toEqual(aiCardWithDistractors);
  });

  it('returns empty array for no eligible cards', () => {
    expect(generateQuestions([])).toEqual([]);
    expect(generateQuestions([manualCard])).toEqual([]);
  });
});

// ── buildRequeue ─────────────────────────────────────────────────────────

describe('buildRequeue', () => {
  it('generates questions for wrong cards', () => {
    const requeue = buildRequeue([aiCardWithDistractors]);
    expect(requeue).toHaveLength(1);
  });

  it('shuffles the wrong cards order', () => {
    const cards = [
      aiCardWithDistractors,
      makeCard({ id: 'ai-2', source: 'ai', distractors: ['A', 'B', 'C'], front: 'Q2', back: 'A2' }),
      makeCard({ id: 'ai-3', source: 'ai', distractors: ['D', 'E', 'F'], front: 'Q3', back: 'A3' }),
    ];
    const results = Array.from({ length: 20 }, () =>
      buildRequeue(cards).map((q) => q.card.id),
    );
    const allSameOrder = results.every(
      (r) => r.join(',') === results[0].join(','),
    );
    expect(allSameOrder).toBe(false);
  });

  it('returns empty array for empty input', () => {
    expect(buildRequeue([])).toEqual([]);
  });
});

// ── Constants ─────────────────────────────────────────────────────────────

describe('constants', () => {
  it('MAX_ATTEMPTS is 3', () => {
    expect(MAX_ATTEMPTS).toBe(3);
  });

  it('CORRECT_DELAY_MS is 1500', () => {
    expect(CORRECT_DELAY_MS).toBe(1500);
  });
});
