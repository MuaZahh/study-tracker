/**
 * Unit tests for src/lib/flashcardCsvImport.ts
 *
 * parseFlashcardCsv is a pure function — no native dependencies needed.
 */

import { parseFlashcardCsv, type ParseResult } from '../flashcardCsvImport';

// ── helpers ───────────────────────────────────────────────────────────────────

function csv(...rows: string[]): string {
  return rows.join('\n');
}

// ── Empty / blank input ───────────────────────────────────────────────────────

describe('empty / blank input', () => {
  it('returns an error for a completely empty string', () => {
    const result = parseFlashcardCsv('');
    expect(result.cards).toHaveLength(0);
    expect(result.errors).toContain('No valid flashcards found in file');
  });

  it('returns an error for a string that is only whitespace/newlines', () => {
    const result = parseFlashcardCsv('   \n\n   \n');
    expect(result.cards).toHaveLength(0);
    expect(result.errors).toContain('No valid flashcards found in file');
  });
});

// ── Basic CSV parsing ─────────────────────────────────────────────────────────

describe('basic comma-delimited CSV', () => {
  it('parses a single data row', () => {
    const result = parseFlashcardCsv('What is H2O?,Water');
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toEqual({ front: 'What is H2O?', back: 'Water' });
    expect(result.skipped).toBe(0);
    expect(result.errors).toHaveLength(0);
  });

  it('parses multiple data rows', () => {
    const content = csv('Q1,A1', 'Q2,A2', 'Q3,A3');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(3);
    expect(result.cards[1]).toEqual({ front: 'Q2', back: 'A2' });
  });

  it('strips leading/trailing whitespace from fields', () => {
    const result = parseFlashcardCsv('  Capital of France  ,  Paris  ');
    expect(result.cards[0]).toEqual({ front: 'Capital of France', back: 'Paris' });
  });
});

// ── Header row detection ──────────────────────────────────────────────────────

describe('header row detection', () => {
  it('skips a header row containing "front"', () => {
    const content = csv('front,back', 'Q1,A1');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toEqual({ front: 'Q1', back: 'A1' });
  });

  it('skips a header row containing "question"', () => {
    const content = csv('question,answer', 'What is 2+2?,4');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
  });

  it('skips a header row containing "term"', () => {
    const content = csv('Term,Definition', 'Mitosis,Cell division');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0].front).toBe('Mitosis');
  });

  it('does NOT skip a non-header first row', () => {
    const content = csv('London,Capital of UK', 'Paris,Capital of France');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(2);
  });
});

// ── Tab-delimited input ───────────────────────────────────────────────────────

describe('tab-delimited input', () => {
  it('auto-detects tab as delimiter', () => {
    const content = 'Question\tAnswer\nWhat is NaCl?\tSalt';
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toEqual({ front: 'What is NaCl?', back: 'Salt' });
  });
});

// ── Semicolon-delimited input ─────────────────────────────────────────────────

describe('semicolon-delimited input', () => {
  it('auto-detects semicolons as delimiter', () => {
    const content = 'front;back\nQ1;A1\nQ2;A2';
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(2);
  });
});

// ── Quoted fields ─────────────────────────────────────────────────────────────

describe('quoted fields', () => {
  it('handles a front field containing a comma inside quotes', () => {
    const content = '"Hello, World",A greeting';
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].front).toBe('Hello, World');
  });

  it('handles doubled-quote escaping inside quoted fields', () => {
    const content = '"He said ""hello""",Greeting';
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].front).toBe('He said "hello"');
  });

  it('handles a back field that is quoted', () => {
    // NOTE: 'question' matches the header-keyword list so we use a neutral front.
    const content = 'Capital of France,"Paris, France"';
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].back).toBe('Paris, France');
  });

  it('parses both fields quoted', () => {
    const content = '"Q1","A1"';
    const result = parseFlashcardCsv(content);
    expect(result.cards[0]).toEqual({ front: 'Q1', back: 'A1' });
  });
});

// ── Skipped rows ──────────────────────────────────────────────────────────────

describe('skipped rows (blank fields)', () => {
  it('skips rows with an empty front field', () => {
    const content = csv(',A1', 'Q2,A2');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.skipped).toBe(1);
  });

  it('skips rows with an empty back field', () => {
    const content = csv('Q1,', 'Q2,A2');
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.skipped).toBe(1);
  });

  it('increments skipped count for each blank-field row', () => {
    const content = csv(',', 'Q,', ',A', 'Q,A');
    const result = parseFlashcardCsv(content);
    expect(result.skipped).toBe(3);
    expect(result.cards).toHaveLength(1);
  });
});

// ── Error rows (too few columns) ──────────────────────────────────────────────

describe('rows with fewer than 2 columns', () => {
  it('reports an error for a row with only one column', () => {
    const content = csv('Q1,A1', 'JustOneColumn');
    const result = parseFlashcardCsv(content);
    expect(result.errors.some((e) => e.includes('Row'))).toBe(true);
    expect(result.errors.some((e) => e.includes('expected at least 2 columns'))).toBe(true);
    expect(result.cards).toHaveLength(1);
  });
});

// ── Field truncation ──────────────────────────────────────────────────────────

describe('field truncation (front=500, back=1000)', () => {
  it('truncates a front field that exceeds 500 characters', () => {
    const longFront = 'Q'.repeat(600);
    const content = `${longFront},Answer`;
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].front).toHaveLength(500);
    expect(result.errors.some((e) => e.includes('front text truncated'))).toBe(true);
  });

  it('truncates a back field that exceeds 1000 characters', () => {
    const longBack = 'A'.repeat(1500);
    const content = `Capital of France,${longBack}`;
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].back).toHaveLength(1000);
    expect(result.errors.some((e) => e.includes('back text truncated'))).toBe(true);
  });

  it('does not truncate fields at exactly the limit', () => {
    const front = 'Q'.repeat(500);
    const back = 'A'.repeat(1000);
    const content = `${front},${back}`;
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].front).toHaveLength(500);
    expect(result.cards[0].back).toHaveLength(1000);
    expect(result.errors.filter((e) => e.includes('truncated'))).toHaveLength(0);
  });
});

// ── Windows line endings (CRLF) ───────────────────────────────────────────────

describe('CRLF line endings', () => {
  it('handles \\r\\n line endings', () => {
    const content = 'front,back\r\nQ1,A1\r\nQ2,A2';
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(2);
  });
});

// ── UTF-8 BOM handling ───────────────────────────────────────────────────────

describe('UTF-8 BOM handling', () => {
  it('strips BOM and parses correctly', () => {
    const content = '\uFEFFfront,back\nQ1,A1';
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toEqual({ front: 'Q1', back: 'A1' });
  });

  it('strips BOM and detects header row', () => {
    const content = '\uFEFFfront,back\nQ1,A1\nQ2,A2';
    const result = parseFlashcardCsv(content);
    expect(result.cards).toHaveLength(2);
  });

  it('strips BOM from non-header first row', () => {
    const content = '\uFEFFCapital of France,Paris';
    const result = parseFlashcardCsv(content);
    expect(result.cards[0].front).toBe('Capital of France');
  });
});

// ── Return value shape ────────────────────────────────────────────────────────

describe('ParseResult shape', () => {
  it('always returns cards, skipped, and errors arrays', () => {
    const result: ParseResult = parseFlashcardCsv('Q,A');
    expect(Array.isArray(result.cards)).toBe(true);
    expect(typeof result.skipped).toBe('number');
    expect(Array.isArray(result.errors)).toBe(true);
  });

  it('errors array is empty for a clean file with no problems', () => {
    const result = parseFlashcardCsv(csv('front,back', 'Q1,A1', 'Q2,A2'));
    expect(result.errors).toHaveLength(0);
  });
});
