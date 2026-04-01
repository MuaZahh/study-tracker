# Revision Podcast Pipeline — Design Spec

**Date:** 2026-04-01
**Status:** Draft

## Purpose

Automate the daily revision workflow: pull today's due revisions from the study tracker, scrape the matching notes from SaveMyExams, and feed them into NotebookLM to generate audio podcasts. Triggered manually in Claude.ai via a single prompt.

## User Flow

1. Open Claude.ai (with all three MCPs connected)
2. Say: "Generate my revision podcasts for today"
3. Claude calls Firebase MCP → gets today's due revisions (e.g., Chemistry - Halogen Compounds, Physics - Waves)
4. For each revision, Claude calls SaveMyExams MCP → gets the chapter notes as markdown
5. Claude calls NotebookLM MCP → uploads the notes and generates a podcast
6. Claude reports back with links/status for each podcast

## System Components

### 1. Firebase Study Tracker MCP Server

**Purpose:** Expose the study tracker's Firebase data to Claude.ai.

**Tools:**

| Tool | Description | Parameters | Returns |
|------|-------------|------------|---------|
| `get_todays_revisions` | Returns all uncompleted revisions due today | None (uses system date) | Array of `{ subject, chapterName, revisionCycle, sessionId, revisionIndex }` |
| `get_revisions_by_date` | Returns uncompleted revisions for a specific date | `date: string` (YYYY-MM-DD) | Same as above |
| `list_subjects` | Lists all subjects with their chapter names | None | Array of `{ subjectName, chapters: string[] }` |

**Data source:** Firebase Firestore, project `study-tracker-56d8c`, collection `userData`, document `default-user`.

**Revision logic (mirrors App.jsx):**
- Each study session has a `revisions` array with objects: `{ id, date, cycle, completed }`
- A revision is "due today" if `revision.date === today && !revision.completed`
- Also include overdue revisions: `revision.date < today && !revision.completed` (unless in `dismissedRevisions`)

**Tech:** Node.js MCP server using `@modelcontextprotocol/sdk`, `firebase/firestore` for data access.

### 2. SaveMyExams MCP Server

**Purpose:** Search and scrape CIE AS-Level revision notes from SaveMyExams.

**Tools:**

| Tool | Description | Parameters | Returns |
|------|-------------|------------|---------|
| `search_notes` | Fuzzy-match a chapter/topic to SaveMyExams content | `subject: string`, `chapter: string` | Array of `{ title, url, slug }` matching topics |
| `scrape_notes` | Scrape a specific SaveMyExams page as markdown | `url: string` | `{ title, content: string (markdown), url }` |
| `get_chapter_notes` | Combined: search + scrape all matching topics for a chapter | `subject: string`, `chapter: string` | `{ subject, chapter, notes: string (combined markdown) }` |

**URL structure:**
```
https://www.savemyexams.com/as/{subject}/cie/25/revision-notes/{chapter-slug}/{topic-slug}/{subtopic-slug}/
```

**Fuzzy matching strategy:**
1. On first call per subject, fetch the revision notes index page (e.g., `/as/chemistry/cie/25/revision-notes/`)
2. Parse all chapter/topic slugs from the index
3. Cache the index in memory for the session
4. Fuzzy-match the user's chapter name against the cached slugs using string similarity (Levenshtein or similar)
5. Return the best matches above a confidence threshold

**Subject mapping:**
| Firebase subject name | SaveMyExams URL segment |
|----------------------|------------------------|
| Chemistry | `chemistry` |
| Physics | `physics` |
| Biology | `biology` |
| Mathematics | `maths` |

This mapping is hardcoded for CIE AS-Level. Additional subjects can be added to the map as needed.

**Scraping approach:**
- Use `fetch` + HTML parsing (cheerio) to extract the main content area
- Convert to clean markdown (strip navigation, ads, sidebars)
- Concatenate multiple subtopic pages into a single chapter document

**Tech:** Node.js MCP server using `@modelcontextprotocol/sdk`, `cheerio` for HTML parsing, `string-similarity` for fuzzy matching.

### 3. NotebookLM MCP (Pre-existing)

**Assumed interface:** Accepts markdown/text content and generates an audio podcast. The exact tool names depend on the MCP implementation — Claude will adapt at runtime. This MCP is not built as part of this project.

## Architecture

```
Claude.ai
  ├── Firebase MCP ──→ Firestore (study-tracker-56d8c)
  ├── SaveMyExams MCP ──→ savemyexams.com (scraping)
  └── NotebookLM MCP ──→ NotebookLM (podcast generation)
```

All three MCP servers run locally on the user's machine as stdio-based MCP servers, configured in Claude.ai's MCP settings.

## Project Structure

```
revision-podcast/
├── firebase-mcp/
│   ├── package.json
│   ├── src/
│   │   ├── index.ts          # MCP server entry point
│   │   ├── firebase.ts       # Firebase client init
│   │   └── revisions.ts      # Revision query logic
│   └── tsconfig.json
├── savemyexams-mcp/
│   ├── package.json
│   ├── src/
│   │   ├── index.ts          # MCP server entry point
│   │   ├── scraper.ts        # HTML fetch + parse
│   │   ├── matcher.ts        # Fuzzy matching logic
│   │   └── subjects.ts       # Subject/URL mapping
│   └── tsconfig.json
└── README.md
```

Two separate MCP server packages in a single `revision-podcast/` directory, sibling to the existing study tracker code.

## Edge Cases

- **Chapter name mismatch:** If fuzzy match confidence is below threshold (< 0.4), return the top 3 candidates and let Claude ask the user to pick.
- **SaveMyExams rate limiting:** Add 1-second delay between page scrapes. If blocked, report the error and continue with remaining revisions.
- **No revisions due today:** Return a clear "nothing due today" message.
- **Firebase auth:** Uses the existing public Firebase config (no auth required for this single-user setup).
- **Multiple subtopics per chapter:** Concatenate all subtopic notes into one markdown document per chapter, separated by headings.

## Out of Scope

- NotebookLM MCP setup (user will activate separately)
- Scheduling/automation (user triggers manually in Claude.ai)
- Multi-board support (CIE AS-Level only)
- Authentication for SaveMyExams (public pages only)
- Caching scraped content across sessions
