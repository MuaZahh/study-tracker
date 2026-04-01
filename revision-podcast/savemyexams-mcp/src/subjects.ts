const SUBJECT_MAP: Record<string, string> = {
  chemistry: "chemistry",
  physics: "physics",
  biology: "biology",
  mathematics: "maths",
  maths: "maths",
  math: "maths",
};

const BASE_URL = "https://www.savemyexams.com";
const LEVEL = "as";
const BOARD = "cie";
const SYLLABUS_YEAR = "25";

export function getSubjectSlug(subjectName: string): string | null {
  const normalized = subjectName.toLowerCase().trim();
  return SUBJECT_MAP[normalized] ?? null;
}

export function buildIndexUrl(subjectSlug: string): string {
  return `${BASE_URL}/${LEVEL}/${subjectSlug}/${BOARD}/${SYLLABUS_YEAR}/revision-notes/`;
}

export function buildTopicUrl(
  subjectSlug: string,
  chapterSlug: string,
  topicSlug: string
): string {
  return `${BASE_URL}/${LEVEL}/${subjectSlug}/${BOARD}/${SYLLABUS_YEAR}/revision-notes/${chapterSlug}/${topicSlug}/`;
}

export function buildSubtopicUrl(
  subjectSlug: string,
  chapterSlug: string,
  topicSlug: string,
  subtopicSlug: string
): string {
  return `${BASE_URL}/${LEVEL}/${subjectSlug}/${BOARD}/${SYLLABUS_YEAR}/revision-notes/${chapterSlug}/${topicSlug}/${subtopicSlug}/`;
}
