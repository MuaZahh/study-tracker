export function transcriptToWords(text, { startMs = 0, durationMs }) {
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
