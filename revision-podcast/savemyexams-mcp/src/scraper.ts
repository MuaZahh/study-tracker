import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import type { IndexEntry, TopicEntry, SubtopicEntry } from "./matcher.js";

/**
 * Extracts the main content from a SaveMyExams revision notes page
 * and converts it to clean markdown.
 */
export function htmlToMarkdown(html: string): string {
  const $ = cheerio.load(html);

  // Remove non-content elements
  $(
    "nav, footer, header, .ad-banner, .sidebar, script, style, .cookie-banner, .newsletter-signup"
  ).remove();

  // Find the main content area
  const contentSelectors = [
    ".page-content",
    ".revision-note-content",
    ".note-content",
    "article",
    "main",
    "[data-testid='revision-note']",
  ];

  let contentEl: ReturnType<typeof $> | null = null;
  for (const selector of contentSelectors) {
    const el = $(selector);
    if (el.length > 0) {
      contentEl = el;
      break;
    }
  }

  if (!contentEl) {
    return "";
  }

  const lines: string[] = [];

  contentEl
    .find("h1, h2, h3, h4, h5, h6, p, ul, ol, li, blockquote, img")
    .each((_i, el) => {
      const tag = (el as Element).tagName;
      const text = $(el).text().trim();
      if (!text && tag !== "img") return;

      switch (tag) {
        case "h1":
          lines.push(`\n# ${text}\n`);
          break;
        case "h2":
          lines.push(`\n## ${text}\n`);
          break;
        case "h3":
          lines.push(`\n### ${text}\n`);
          break;
        case "h4":
          lines.push(`\n#### ${text}\n`);
          break;
        case "h5":
        case "h6":
          lines.push(`\n##### ${text}\n`);
          break;
        case "p":
          lines.push(`${text}\n`);
          break;
        case "li": {
          const parent = $(el).parent();
          const prefix = parent.is("ol") ? "1." : "-";
          lines.push(`${prefix} ${text}`);
          break;
        }
        case "blockquote":
          lines.push(`> ${text}\n`);
          break;
        default:
          break;
      }
    });

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Parses the revision notes index page to extract chapter/topic structure.
 */
export function parseIndexPage(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  const chapterPattern = /\/revision-notes\/([\w-]+)\/$/;
  const topicPattern = /\/revision-notes\/([\w-]+)\/([\w-]+)\/$/;
  const subtopicPattern = /\/revision-notes\/([\w-]+)\/([\w-]+)\/([\w-]+)\/$/;

  const chapterMap = new Map<string, IndexEntry>();

  $("a[href]").each((_i, el) => {
    const href = $(el).attr("href") ?? "";
    const text = $(el).text().trim();
    if (!text) return;

    const subtopicMatch = href.match(subtopicPattern);
    if (subtopicMatch) {
      const [, chapterSlug, topicSlug, subtopicSlug] = subtopicMatch;
      const chapter = chapterMap.get(chapterSlug);
      if (chapter) {
        const topic = chapter.topics.find((t) => t.topicSlug === topicSlug);
        if (topic) {
          const exists = topic.subtopics.some(
            (s) => s.subtopicSlug === subtopicSlug
          );
          if (!exists) {
            const subtopicEntry: SubtopicEntry = { title: text, subtopicSlug };
            topic.subtopics = [...topic.subtopics, subtopicEntry];
          }
        } else {
          const subtopicEntry: SubtopicEntry = { title: text, subtopicSlug };
          const topicEntry: TopicEntry = {
            title: text,
            topicSlug,
            subtopics: [subtopicEntry],
          };
          chapter.topics = [...chapter.topics, topicEntry];
        }
      }
      return;
    }

    const topicMatch = href.match(topicPattern);
    if (topicMatch) {
      const [, chapterSlug, topicSlug] = topicMatch;
      const chapter = chapterMap.get(chapterSlug);
      if (chapter) {
        const exists = chapter.topics.some((t) => t.topicSlug === topicSlug);
        if (!exists) {
          const topicEntry: TopicEntry = {
            title: text,
            topicSlug,
            subtopics: [],
          };
          chapter.topics = [...chapter.topics, topicEntry];
        }
      }
      return;
    }

    const chapterMatch = href.match(chapterPattern);
    if (chapterMatch) {
      const [, chapterSlug] = chapterMatch;
      if (!chapterMap.has(chapterSlug)) {
        const entry: IndexEntry = { title: text, chapterSlug, topics: [] };
        chapterMap.set(chapterSlug, entry);
        entries.push(entry);
      }
    }
  });

  return entries;
}

const DELAY_MS = 1000;

/**
 * Fetches a URL with a polite delay to avoid rate limiting.
 */
export async function fetchPage(url: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: ${response.status} ${response.statusText}`
    );
  }

  return response.text();
}
