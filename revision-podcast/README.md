# Revision Podcast Pipeline

Two MCP servers for generating daily revision podcasts via Claude.ai.

## Setup

### 1. Build both servers

```bash
cd firebase-mcp && npm install && npm run build
cd ../savemyexams-mcp && npm install && npm run build
```

### 2. Configure in Claude.ai

Go to Claude.ai Settings → MCP Servers → Add the following:

**Firebase Study Tracker:**
- Name: `firebase-study-tracker`
- Command: `node`
- Args: `/absolute/path/to/revision-podcast/firebase-mcp/build/index.js`

**SaveMyExams:**
- Name: `savemyexams`
- Command: `node`
- Args: `/absolute/path/to/revision-podcast/savemyexams-mcp/build/index.js`

**NotebookLM** (separate — activate your existing MCP)

### 3. Usage

Open Claude.ai and say:

> "Generate my revision podcasts for today"

Claude will:
1. Call `get_todays_revisions` to find what's due
2. Call `get_chapter_notes` for each revision to scrape SaveMyExams
3. Call NotebookLM MCP to generate podcasts

## Available Tools

### Firebase MCP
- `get_todays_revisions` — uncompleted revisions due today
- `get_revisions_by_date` — revisions for a specific date
- `list_subjects` — all subjects and chapters

### SaveMyExams MCP
- `search_notes` — fuzzy-match a chapter to SaveMyExams content
- `scrape_notes` — scrape a specific URL as markdown
- `get_chapter_notes` — combined search + scrape for a full chapter

## Running Tests

```bash
cd firebase-mcp && npm test
cd ../savemyexams-mcp && npm test
```
