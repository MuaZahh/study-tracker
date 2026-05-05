export function transcriptToWords(text, { startMs = 0, durationMs }) {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw new TypeError("durationMs must be a finite non-negative number");
  }
  if (!Number.isFinite(startMs)) {
    throw new TypeError("startMs must be a finite number");
  }

  const parts = String(text).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return [];
  }
  const step = Math.floor(durationMs / parts.length);
  return parts.map((word, index) => ({
    word,
    startMs: startMs + index * step,
    endMs:
      index === parts.length - 1
        ? startMs + durationMs
        : startMs + (index + 1) * step,
  }));
}

export function groupWordsIntoCaptions(words, { maxWords = 6 } = {}) {
  if (!Number.isInteger(maxWords) || maxWords <= 0) {
    throw new TypeError("maxWords must be a positive integer");
  }

  const groups = [];
  for (let index = 0; index < words.length; index += maxWords) {
    const chunk = words.slice(index, index + maxWords);
    groups.push({
      text: chunk.map((word) => word.word).join(" "),
      startMs: chunk[0].startMs,
      endMs: chunk[chunk.length - 1].endMs,
      words: chunk,
    });
  }
  return groups;
}
