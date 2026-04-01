import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getSubjectSlug, buildIndexUrl, buildTopicUrl, buildSubtopicUrl } from "./subjects.js";
import { fetchPage, parseIndexPage, htmlToMarkdown } from "./scraper.js";
import { fuzzyMatchChapter, type IndexEntry } from "./matcher.js";

const server = new McpServer({
  name: "savemyexams",
  version: "1.0.0",
});

// In-memory cache of subject index pages (persists for the MCP session)
const indexCache = new Map<string, IndexEntry[]>();

async function getIndex(subjectSlug: string): Promise<IndexEntry[]> {
  const cached = indexCache.get(subjectSlug);
  if (cached) return cached;

  const url = buildIndexUrl(subjectSlug);
  const html = await fetchPage(url);
  const index = parseIndexPage(html);
  indexCache.set(subjectSlug, index);
  return index;
}

server.registerTool(
  "search_notes",
  {
    description:
      "Fuzzy-match a chapter/topic name to SaveMyExams CIE AS-Level content. Returns matching chapters with their topic structure and confidence scores.",
    inputSchema: z.object({
      subject: z.string().describe("Subject name, e.g. 'Chemistry', 'Physics'"),
      chapter: z.string().describe("Chapter or topic name to search for, e.g. 'Halogen Compounds'"),
    }),
  },
  async ({ subject, chapter }) => {
    const slug = getSubjectSlug(subject);
    if (!slug) {
      return {
        content: [
          {
            type: "text",
            text: `Unknown subject "${subject}". Supported: Chemistry, Physics, Biology, Mathematics.`,
          },
        ],
      };
    }

    const index = await getIndex(slug);
    const matches = fuzzyMatchChapter(chapter, index);

    if (matches.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: `No matches found for "${chapter}" in ${subject}. Available chapters:\n${index.map((e) => `- ${e.title}`).join("\n")}`,
          },
        ],
      };
    }

    const results = matches.map((m) => ({
      title: m.title,
      chapterSlug: m.chapterSlug,
      score: Math.round(m.score * 100) / 100,
      topics: m.topics.map((t) => ({
        title: t.title,
        topicSlug: t.topicSlug,
        subtopics: t.subtopics.map((s) => s.title),
      })),
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
  }
);

server.registerTool(
  "scrape_notes",
  {
    description:
      "Scrape a specific SaveMyExams page URL and return its content as clean markdown.",
    inputSchema: z.object({
      url: z.string().url().refine((u) => u.startsWith("https://www.savemyexams.com/"), "URL must be a SaveMyExams page").describe("Full SaveMyExams URL to scrape"),
    }),
  },
  async ({ url }) => {
    const html = await fetchPage(url);
    const markdown = htmlToMarkdown(html);

    if (!markdown) {
      return {
        content: [
          { type: "text", text: `Could not extract content from ${url}. The page structure may have changed.` },
        ],
      };
    }

    return {
      content: [{ type: "text", text: markdown }],
    };
  }
);

server.registerTool(
  "get_chapter_notes",
  {
    description:
      "Combined tool: fuzzy-matches a chapter name, then scrapes ALL subtopic pages for that chapter. Returns the full chapter notes as a single markdown document. Use this for the revision podcast pipeline.",
    inputSchema: z.object({
      subject: z.string().describe("Subject name, e.g. 'Chemistry'"),
      chapter: z.string().describe("Chapter name to find and scrape, e.g. 'Halogen Compounds'"),
    }),
  },
  async ({ subject, chapter }) => {
    const slug = getSubjectSlug(subject);
    if (!slug) {
      return {
        content: [
          {
            type: "text",
            text: `Unknown subject "${subject}". Supported: Chemistry, Physics, Biology, Mathematics.`,
          },
        ],
      };
    }

    const index = await getIndex(slug);
    const matches = fuzzyMatchChapter(chapter, index);

    if (matches.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: `No matches found for "${chapter}" in ${subject}. Available chapters:\n${index.map((e) => `- ${e.title}`).join("\n")}`,
          },
        ],
      };
    }

    const bestMatch = matches[0];

    if (bestMatch.score < 0.4) {
      const candidates = matches.slice(0, 3).map((m) => `- ${m.title} (${Math.round(m.score * 100)}%)`);
      return {
        content: [
          {
            type: "text",
            text: `Low confidence match for "${chapter}". Did you mean one of these?\n${candidates.join("\n")}`,
          },
        ],
      };
    }

    // Scrape all subtopic pages for the best match
    const allNotes: string[] = [`# ${bestMatch.title}\n`];

    for (const topic of bestMatch.topics) {
      if (topic.subtopics.length > 0) {
        for (const subtopic of topic.subtopics) {
          const url = buildSubtopicUrl(slug, bestMatch.chapterSlug, topic.topicSlug, subtopic.subtopicSlug);
          try {
            const html = await fetchPage(url);
            const markdown = htmlToMarkdown(html);
            if (markdown) {
              allNotes.push(`\n## ${subtopic.title}\n\n${markdown}`);
            }
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            allNotes.push(`\n## ${subtopic.title}\n\n*Failed to load: ${message}*`);
          }
        }
      } else {
        // No subtopics known — try scraping the topic page directly
        const topicUrl = buildTopicUrl(slug, bestMatch.chapterSlug, topic.topicSlug);
        try {
          const html = await fetchPage(topicUrl);
          const markdown = htmlToMarkdown(html);
          if (markdown) {
            allNotes.push(`\n## ${topic.title}\n\n${markdown}`);
          }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          allNotes.push(`\n## ${topic.title}\n\n*Failed to load: ${message}*`);
        }
      }
    }

    const combined = allNotes.join("\n");

    return {
      content: [
        {
          type: "text",
          text: `**Matched:** ${bestMatch.title} (${Math.round(bestMatch.score * 100)}% confidence)\n\n${combined}`,
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
