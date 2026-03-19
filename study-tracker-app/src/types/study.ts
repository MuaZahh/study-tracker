import type { Flashcard } from './database';

export interface Grade {
  id: string;
  confidence: 0 | 1 | 2;
  times_studied: number;
  correct_count: number;
  wrong_count: number;
  last_studied_at: string;
}

export interface LearnQuestion {
  card: Flashcard;
  prompt: string;
  correctAnswer: string;
  options: string[];
}
