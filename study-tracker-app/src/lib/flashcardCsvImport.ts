export interface ParseResult {
  cards: { front: string; back: string }[];
  skipped: number;
  errors: string[];
}

const MAX_FRONT_LENGTH = 500;
const MAX_BACK_LENGTH = 1000;
const DELIMITERS = ['\t', ',', ';'] as const;
const HEADER_KEYWORDS = ['front', 'question', 'term'];

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5);
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));

  for (const line of sample) {
    for (const delim of DELIMITERS) {
      const occurrences = countUnquotedDelimiter(line, delim);
      counts.set(delim, (counts.get(delim) ?? 0) + occurrences);
    }
  }

  let best = ',';
  let bestCount = 0;
  for (const [delim, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function countUnquotedDelimiter(line: string, delim: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delim && !inQuotes) {
      count++;
    }
  }
  return count;
}

function parseRow(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        current += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === delimiter) {
        fields.push(current);
        current = '';
        i++;
      } else {
        current += ch;
        i++;
      }
    }
  }

  fields.push(current);
  return fields.map((f) => f.trim());
}

function isHeaderRow(fields: string[]): boolean {
  return fields.some((f) =>
    HEADER_KEYWORDS.includes(f.toLowerCase()),
  );
}

export function parseFlashcardCsv(content: string): ParseResult {
  const cards: { front: string; back: string }[] = [];
  const errors: string[] = [];
  let skipped = 0;

  // Strip UTF-8 BOM that Excel and other tools may prepend
  const cleaned = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const rawLines = cleaned.split(/\r?\n/);
  const nonEmptyLines = rawLines.filter((l) => l.trim().length > 0);

  if (nonEmptyLines.length === 0) {
    return { cards: [], skipped: 0, errors: ['No valid flashcards found in file'] };
  }

  const delimiter = detectDelimiter(nonEmptyLines);

  let startIndex = 0;
  const firstRowFields = parseRow(nonEmptyLines[0], delimiter);
  if (isHeaderRow(firstRowFields)) {
    startIndex = 1;
  }

  // We need to map back to original row numbers for error reporting
  let nonEmptyIdx = 0;
  for (let rawIdx = 0; rawIdx < rawLines.length; rawIdx++) {
    if (rawLines[rawIdx].trim().length === 0) continue;

    if (nonEmptyIdx < startIndex) {
      nonEmptyIdx++;
      continue;
    }

    const rowNumber = rawIdx + 1;
    const fields = parseRow(rawLines[rawIdx], delimiter);

    if (fields.length < 2) {
      errors.push(`Row ${rowNumber}: expected at least 2 columns`);
      nonEmptyIdx++;
      continue;
    }

    let front = fields[0];
    let back = fields[1];

    if (front.length > MAX_FRONT_LENGTH) {
      front = front.slice(0, MAX_FRONT_LENGTH);
      errors.push(`Row ${rowNumber}: front text truncated to ${MAX_FRONT_LENGTH} characters`);
    }
    if (back.length > MAX_BACK_LENGTH) {
      back = back.slice(0, MAX_BACK_LENGTH);
      errors.push(`Row ${rowNumber}: back text truncated to ${MAX_BACK_LENGTH} characters`);
    }

    if (!front || !back) {
      skipped++;
      nonEmptyIdx++;
      continue;
    }

    cards.push({ front, back });
    nonEmptyIdx++;
  }

  if (cards.length === 0) {
    errors.push('No valid flashcards found in file');
  }

  return { cards, skipped, errors };
}
