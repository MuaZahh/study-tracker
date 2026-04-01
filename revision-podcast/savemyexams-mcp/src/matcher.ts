import { compareTwoStrings } from "string-similarity";

export interface SubtopicEntry {
  title: string;
  subtopicSlug: string;
}

export interface TopicEntry {
  title: string;
  topicSlug: string;
  subtopics: SubtopicEntry[];
}

export interface IndexEntry {
  title: string;
  chapterSlug: string;
  topics: TopicEntry[];
}

export interface MatchResult {
  title: string;
  chapterSlug: string;
  topics: TopicEntry[];
  score: number;
}

const MINIMUM_SCORE = 0.3;

export function fuzzyMatchChapter(
  query: string,
  index: IndexEntry[]
): MatchResult[] {
  const normalizedQuery = query.toLowerCase().trim();

  const scored = index.map((entry) => {
    const normalizedTitle = entry.title.toLowerCase();

    const fullScore = compareTwoStrings(normalizedQuery, normalizedTitle);
    const containsBonus = normalizedTitle.includes(normalizedQuery) ? 0.7 : 0;
    const queryContainsBonus = normalizedQuery.includes(normalizedTitle) ? 0.6 : 0;

    const score = Math.max(fullScore, containsBonus, queryContainsBonus);

    return {
      title: entry.title,
      chapterSlug: entry.chapterSlug,
      topics: entry.topics,
      score,
    };
  });

  return scored
    .filter((entry) => entry.score >= MINIMUM_SCORE)
    .sort((a, b) => b.score - a.score);
}
