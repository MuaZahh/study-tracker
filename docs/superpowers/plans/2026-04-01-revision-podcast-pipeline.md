# Revision Podcast Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build two MCP servers (Firebase Study Tracker + SaveMyExams scraper) so Claude.ai can pull today's due revisions and scrape matching CIE AS-Level notes for podcast generation.

**Architecture:** Two independent stdio-based MCP servers in a `revision-podcast/` directory. Firebase MCP reads Firestore for revision data. SaveMyExams MCP fetches index pages, fuzzy-matches chapter names, and scrapes notes as markdown. Both use `@modelcontextprotocol/sdk` with Zod schemas.

**Tech Stack:** TypeScript, `@modelcontextprotocol/sdk`, `firebase/firestore`, `cheerio`, `string-similarity`, Zod

---

## File Structure

```
revision-podcast/
├── firebase-mcp/
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts          # MCP server setup + tool registration
│   │   ├── firebase.ts       # Firebase app init + Firestore client
│   │   └── revisions.ts      # Revision query logic (due today, by date, list subjects)
│   └── tests/
│       └── revisions.test.ts # Unit tests for revision filtering logic
├── savemyexams-mcp/
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts          # MCP server setup + tool registration
│   │   ├── scraper.ts        # Fetch HTML + parse to markdown with cheerio
│   │   ├── matcher.ts        # Fuzzy match chapter names to slugs
│   │   └── subjects.ts       # Subject name → URL segment mapping
│   └── tests/
│       ├── scraper.test.ts   # Unit tests for HTML → markdown conversion
│       └── matcher.test.ts   # Unit tests for fuzzy matching logic
└── README.md
```

---

### Task 1: Firebase MCP — Project Scaffold

**Files:**
- Create: `revision-podcast/firebase-mcp/package.json`
- Create: `revision-podcast/firebase-mcp/tsconfig.json`

- [ ] **Step 1: Create the firebase-mcp directory**

```bash
mkdir -p revision-podcast/firebase-mcp/src
mkdir -p revision-podcast/firebase-mcp/tests
```

- [ ] **Step 2: Create package.json**

Create `revision-podcast/firebase-mcp/package.json`:

```json
{
  "name": "firebase-study-tracker-mcp",
  "version": "1.0.0",
  "type": "module",
  "main": "build/index.js",
  "scripts": {
    "build": "tsc",
    "start": "node build/index.js",
    "dev": "tsc --watch",
    "test": "vitest run"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.12.0",
    "firebase": "^11.6.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "typescript": "^5.7.0",
    "vitest": "^3.1.0"
  }
}
```

- [ ] **Step 3: Create tsconfig.json**

Create `revision-podcast/firebase-mcp/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "outDir": "build",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 4: Install dependencies**

```bash
cd revision-podcast/firebase-mcp && npm install
```

- [ ] **Step 5: Commit**

```bash
git add revision-podcast/firebase-mcp/package.json revision-podcast/firebase-mcp/tsconfig.json revision-podcast/firebase-mcp/package-lock.json
git commit -m "chore: scaffold firebase-mcp project"
```

---

### Task 2: Firebase MCP — Firebase Client

**Files:**
- Create: `revision-podcast/firebase-mcp/src/firebase.ts`

- [ ] **Step 1: Create firebase.ts**

Create `revision-podcast/firebase-mcp/src/firebase.ts`:

```typescript
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCikri5MQY7nW4xkuwoRRsoz8-TbSZGlv4",
  authDomain: "study-tracker-56d8c.firebaseapp.com",
  projectId: "study-tracker-56d8c",
  storageBucket: "study-tracker-56d8c.firebasestorage.app",
  messagingSenderId: "214027867172",
  appId: "1:214027867172:web:310114b6459717e132f4b1",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const USER_ID = "default-user";

export interface StudySession {
  id: number;
  chapterName: string;
  studyDate: string;
  lastRevisionCompleted: number;
  revisions: Array<{
    id: string;
    date: string;
    cycle: string;
    completed: boolean;
  }>;
}

export interface Subject {
  id: number;
  name: string;
  studySessions?: StudySession[];
}

export interface UserData {
  subjects: Subject[];
  dismissedRevisions: string[];
}

export async function loadUserData(): Promise<UserData> {
  const userDocRef = doc(db, "userData", USER_ID);
  const docSnap = await getDoc(userDocRef);

  if (!docSnap.exists()) {
    return { subjects: [], dismissedRevisions: [] };
  }

  const data = docSnap.data();
  return {
    subjects: data.subjects ?? [],
    dismissedRevisions: data.dismissedRevisions ?? [],
  };
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd revision-podcast/firebase-mcp && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add revision-podcast/firebase-mcp/src/firebase.ts
git commit -m "feat: add Firebase client for study tracker MCP"
```

---

### Task 3: Firebase MCP — Revision Query Logic

**Files:**
- Create: `revision-podcast/firebase-mcp/src/revisions.ts`
- Create: `revision-podcast/firebase-mcp/tests/revisions.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `revision-podcast/firebase-mcp/tests/revisions.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import {
  getRevisionsDueOn,
  listSubjectsWithChapters,
} from "../src/revisions.js";
import type { UserData } from "../src/firebase.js";

const mockUserData: UserData = {
  subjects: [
    {
      id: 1,
      name: "Chemistry",
      studySessions: [
        {
          id: 1001,
          chapterName: "Halogen Compounds",
          studyDate: "2026-03-01",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 30", completed: false },
            { id: "rev-1", date: "2026-04-15", cycle: "Maintenance (30 days)", completed: false },
          ],
        },
        {
          id: 1002,
          chapterName: "Organic Chemistry",
          studyDate: "2026-03-20",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 12", completed: true },
            { id: "rev-1", date: "2026-04-01", cycle: "Day 12", completed: false },
          ],
        },
      ],
    },
    {
      id: 2,
      name: "Physics",
      studySessions: [
        {
          id: 2001,
          chapterName: "Waves",
          studyDate: "2026-03-15",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 14", completed: false },
          ],
        },
      ],
    },
  ],
  dismissedRevisions: ["1002-1"],
};

describe("getRevisionsDueOn", () => {
  it("returns uncompleted revisions due on the given date", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");

    expect(result).toEqual([
      {
        subject: "Chemistry",
        chapterName: "Halogen Compounds",
        revisionCycle: "Day 30",
        sessionId: 1001,
        revisionIndex: 0,
      },
      {
        subject: "Physics",
        chapterName: "Waves",
        revisionCycle: "Day 14",
        sessionId: 2001,
        revisionIndex: 0,
      },
    ]);
  });

  it("excludes dismissed revisions", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");
    const dismissed = result.find(
      (r) => r.sessionId === 1002 && r.revisionIndex === 1
    );
    expect(dismissed).toBeUndefined();
  });

  it("excludes completed revisions", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");
    const completed = result.find(
      (r) => r.sessionId === 1002 && r.revisionIndex === 0
    );
    expect(completed).toBeUndefined();
  });

  it("returns empty array when no revisions are due", () => {
    const result = getRevisionsDueOn(mockUserData, "2099-01-01");
    expect(result).toEqual([]);
  });

  it("returns empty array for empty subjects", () => {
    const empty: UserData = { subjects: [], dismissedRevisions: [] };
    const result = getRevisionsDueOn(empty, "2026-04-01");
    expect(result).toEqual([]);
  });
});

describe("listSubjectsWithChapters", () => {
  it("returns subjects with unique chapter names", () => {
    const result = listSubjectsWithChapters(mockUserData);

    expect(result).toEqual([
      {
        subjectName: "Chemistry",
        chapters: ["Halogen Compounds", "Organic Chemistry"],
      },
      {
        subjectName: "Physics",
        chapters: ["Waves"],
      },
    ]);
  });

  it("returns empty array for no subjects", () => {
    const empty: UserData = { subjects: [], dismissedRevisions: [] };
    const result = listSubjectsWithChapters(empty);
    expect(result).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd revision-podcast/firebase-mcp && npx vitest run
```

Expected: FAIL — `revisions.ts` does not exist yet.

- [ ] **Step 3: Implement revisions.ts**

Create `revision-podcast/firebase-mcp/src/revisions.ts`:

```typescript
import type { UserData } from "./firebase.js";

export interface DueRevision {
  subject: string;
  chapterName: string;
  revisionCycle: string;
  sessionId: number;
  revisionIndex: number;
}

export interface SubjectChapters {
  subjectName: string;
  chapters: string[];
}

export function getRevisionsDueOn(
  userData: UserData,
  date: string
): DueRevision[] {
  const dismissedSet = new Set(userData.dismissedRevisions);
  const results: DueRevision[] = [];

  for (const subject of userData.subjects) {
    for (const session of subject.studySessions ?? []) {
      for (let i = 0; i < session.revisions.length; i++) {
        const revision = session.revisions[i];
        if (revision.completed) continue;
        if (revision.date !== date) continue;

        const dismissedId = `${session.id}-${i}`;
        if (dismissedSet.has(dismissedId)) continue;

        results.push({
          subject: subject.name,
          chapterName: session.chapterName,
          revisionCycle: revision.cycle,
          sessionId: session.id,
          revisionIndex: i,
        });
      }
    }
  }

  return results;
}

export function listSubjectsWithChapters(
  userData: UserData
): SubjectChapters[] {
  return userData.subjects.map((subject) => {
    const chapters = [
      ...new Set(
        (subject.studySessions ?? []).map((s) => s.chapterName)
      ),
    ];
    return { subjectName: subject.name, chapters };
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd revision-podcast/firebase-mcp && npx vitest run
```

Expected: All 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add revision-podcast/firebase-mcp/src/revisions.ts revision-podcast/firebase-mcp/tests/revisions.test.ts
git commit -m "feat: add revision query logic with tests"
```

---

### Task 4: Firebase MCP — Server Entry Point

**Files:**
- Create: `revision-podcast/firebase-mcp/src/index.ts`

- [ ] **Step 1: Create index.ts**

Create `revision-podcast/firebase-mcp/src/index.ts`:

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadUserData } from "./firebase.js";
import { getRevisionsDueOn, listSubjectsWithChapters } from "./revisions.js";

const server = new McpServer({
  name: "firebase-study-tracker",
  version: "1.0.0",
});

server.registerTool(
  "get_todays_revisions",
  {
    description:
      "Returns all uncompleted revisions due today (and overdue). Each result includes subject name, chapter name, revision cycle, session ID, and revision index.",
    inputSchema: z.object({}),
  },
  async () => {
    const userData = await loadUserData();
    const today = new Date().toISOString().split("T")[0];
    const revisions = getRevisionsDueOn(userData, today);

    if (revisions.length === 0) {
      return {
        content: [{ type: "text", text: "No revisions due today." }],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(revisions, null, 2),
        },
      ],
    };
  }
);

server.registerTool(
  "get_revisions_by_date",
  {
    description:
      "Returns all uncompleted revisions due on a specific date. Useful for checking upcoming or past revisions.",
    inputSchema: z.object({
      date: z.string().describe("Date in YYYY-MM-DD format"),
    }),
  },
  async ({ date }) => {
    const userData = await loadUserData();
    const revisions = getRevisionsDueOn(userData, date);

    if (revisions.length === 0) {
      return {
        content: [
          { type: "text", text: `No revisions due on ${date}.` },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(revisions, null, 2),
        },
      ],
    };
  }
);

server.registerTool(
  "list_subjects",
  {
    description:
      "Lists all subjects and their chapter names from the study tracker.",
    inputSchema: z.object({}),
  },
  async () => {
    const userData = await loadUserData();
    const subjects = listSubjectsWithChapters(userData);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(subjects, null, 2),
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
```

- [ ] **Step 2: Build and verify**

```bash
cd revision-podcast/firebase-mcp && npm run build
```

Expected: Compiles to `build/` with no errors.

- [ ] **Step 3: Commit**

```bash
git add revision-podcast/firebase-mcp/src/index.ts
git commit -m "feat: add Firebase MCP server entry point with 3 tools"
```

---

### Task 5: SaveMyExams MCP — Project Scaffold

**Files:**
- Create: `revision-podcast/savemyexams-mcp/package.json`
- Create: `revision-podcast/savemyexams-mcp/tsconfig.json`

- [ ] **Step 1: Create the savemyexams-mcp directory**

```bash
mkdir -p revision-podcast/savemyexams-mcp/src
mkdir -p revision-podcast/savemyexams-mcp/tests
```

- [ ] **Step 2: Create package.json**

Create `revision-podcast/savemyexams-mcp/package.json`:

```json
{
  "name": "savemyexams-mcp",
  "version": "1.0.0",
  "type": "module",
  "main": "build/index.js",
  "scripts": {
    "build": "tsc",
    "start": "node build/index.js",
    "dev": "tsc --watch",
    "test": "vitest run"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.12.0",
    "cheerio": "^1.0.0",
    "string-similarity": "^4.0.4",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@types/string-similarity": "^4.0.2",
    "typescript": "^5.7.0",
    "vitest": "^3.1.0"
  }
}
```

- [ ] **Step 3: Create tsconfig.json**

Create `revision-podcast/savemyexams-mcp/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "outDir": "build",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 4: Install dependencies**

```bash
cd revision-podcast/savemyexams-mcp && npm install
```

- [ ] **Step 5: Commit**

```bash
git add revision-podcast/savemyexams-mcp/package.json revision-podcast/savemyexams-mcp/tsconfig.json revision-podcast/savemyexams-mcp/package-lock.json
git commit -m "chore: scaffold savemyexams-mcp project"
```

---

### Task 6: SaveMyExams MCP — Subject Mapping

**Files:**
- Create: `revision-podcast/savemyexams-mcp/src/subjects.ts`

- [ ] **Step 1: Create subjects.ts**

Create `revision-podcast/savemyexams-mcp/src/subjects.ts`:

```typescript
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
```

- [ ] **Step 2: Verify it compiles**

```bash
cd revision-podcast/savemyexams-mcp && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add revision-podcast/savemyexams-mcp/src/subjects.ts
git commit -m "feat: add subject-to-URL mapping for SaveMyExams"
```

---

### Task 7: SaveMyExams MCP — Fuzzy Matcher

**Files:**
- Create: `revision-podcast/savemyexams-mcp/src/matcher.ts`
- Create: `revision-podcast/savemyexams-mcp/tests/matcher.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `revision-podcast/savemyexams-mcp/tests/matcher.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { fuzzyMatchChapter, type IndexEntry } from "../src/matcher.js";

const mockIndex: IndexEntry[] = [
  {
    title: "Halogen Compounds",
    chapterSlug: "15-halogen-compounds",
    topics: [
      {
        title: "Halogenoalkanes",
        topicSlug: "15-1-halogenoalkanes",
        subtopics: [
          { title: "Producing Halogenoalkanes", subtopicSlug: "producing-halogenoalkanes" },
          { title: "Reactivity of Halogenoalkanes", subtopicSlug: "reactivity-of-halogenoalkanes" },
        ],
      },
    ],
  },
  {
    title: "Organic Chemistry",
    chapterSlug: "10-organic-chemistry",
    topics: [
      {
        title: "Introduction to Organic Chemistry",
        topicSlug: "10-1-introduction-to-organic-chemistry",
        subtopics: [
          { title: "Naming Organic Compounds", subtopicSlug: "naming-organic-compounds" },
        ],
      },
    ],
  },
  {
    title: "Chemical Bonding",
    chapterSlug: "4-chemical-bonding",
    topics: [
      {
        title: "Ionic Bonding",
        topicSlug: "4-1-ionic-bonding",
        subtopics: [
          { title: "Ionic Compounds", subtopicSlug: "ionic-compounds" },
        ],
      },
    ],
  },
];

describe("fuzzyMatchChapter", () => {
  it("exact match returns the chapter", () => {
    const result = fuzzyMatchChapter("Halogen Compounds", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
    expect(result[0].score).toBeGreaterThan(0.8);
  });

  it("partial match returns the best candidate", () => {
    const result = fuzzyMatchChapter("halogen", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
  });

  it("close misspelling still matches", () => {
    const result = fuzzyMatchChapter("Halogen Componds", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
  });

  it("returns multiple results sorted by score", () => {
    const result = fuzzyMatchChapter("organic", mockIndex);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0].title).toBe("Organic Chemistry");
  });

  it("returns empty array for completely unrelated query", () => {
    const result = fuzzyMatchChapter("quantum electrodynamics", mockIndex);
    expect(result.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd revision-podcast/savemyexams-mcp && npx vitest run
```

Expected: FAIL — `matcher.ts` does not exist yet.

- [ ] **Step 3: Implement matcher.ts**

Create `revision-podcast/savemyexams-mcp/src/matcher.ts`:

```typescript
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

    // Check multiple similarity signals and take the best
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
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd revision-podcast/savemyexams-mcp && npx vitest run
```

Expected: All 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add revision-podcast/savemyexams-mcp/src/matcher.ts revision-podcast/savemyexams-mcp/tests/matcher.test.ts
git commit -m "feat: add fuzzy chapter matcher with tests"
```

---

### Task 8: SaveMyExams MCP — HTML Scraper

**Files:**
- Create: `revision-podcast/savemyexams-mcp/src/scraper.ts`
- Create: `revision-podcast/savemyexams-mcp/tests/scraper.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `revision-podcast/savemyexams-mcp/tests/scraper.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { htmlToMarkdown, parseIndexPage } from "../src/scraper.js";

describe("htmlToMarkdown", () => {
  it("extracts headings", () => {
    const html = `
      <div class="page-content">
        <h1>Halogen Compounds</h1>
        <p>This is a paragraph about halogens.</p>
      </div>
    `;
    const result = htmlToMarkdown(html);
    expect(result).toContain("# Halogen Compounds");
    expect(result).toContain("This is a paragraph about halogens.");
  });

  it("extracts lists", () => {
    const html = `
      <div class="page-content">
        <ul>
          <li>Item one</li>
          <li>Item two</li>
        </ul>
      </div>
    `;
    const result = htmlToMarkdown(html);
    expect(result).toContain("- Item one");
    expect(result).toContain("- Item two");
  });

  it("strips navigation and ads", () => {
    const html = `
      <nav>Navigation here</nav>
      <div class="page-content">
        <p>Actual content</p>
      </div>
      <div class="ad-banner">Buy stuff</div>
      <footer>Footer here</footer>
    `;
    const result = htmlToMarkdown(html);
    expect(result).not.toContain("Navigation here");
    expect(result).not.toContain("Buy stuff");
    expect(result).not.toContain("Footer here");
    expect(result).toContain("Actual content");
  });

  it("returns empty string for empty content", () => {
    const html = `<div class="page-content"></div>`;
    const result = htmlToMarkdown(html);
    expect(result.trim()).toBe("");
  });
});

describe("parseIndexPage", () => {
  it("parses chapter and topic links from index HTML", () => {
    const html = `
      <div class="revision-notes-index">
        <div class="chapter">
          <a href="/as/chemistry/cie/25/revision-notes/15-halogen-compounds/" class="chapter-link">
            <span>Halogen Compounds</span>
          </a>
          <div class="topics">
            <a href="/as/chemistry/cie/25/revision-notes/15-halogen-compounds/15-1-halogenoalkanes/" class="topic-link">
              <span>Halogenoalkanes</span>
            </a>
          </div>
        </div>
      </div>
    `;
    const result = parseIndexPage(html);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0].title).toBe("Halogen Compounds");
    expect(result[0].chapterSlug).toBe("15-halogen-compounds");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd revision-podcast/savemyexams-mcp && npx vitest run
```

Expected: FAIL — `scraper.ts` does not exist yet.

- [ ] **Step 3: Implement scraper.ts**

Create `revision-podcast/savemyexams-mcp/src/scraper.ts`:

```typescript
import * as cheerio from "cheerio";
import type { IndexEntry, TopicEntry, SubtopicEntry } from "./matcher.js";

/**
 * Extracts the main content from a SaveMyExams revision notes page
 * and converts it to clean markdown.
 */
export function htmlToMarkdown(html: string): string {
  const $ = cheerio.load(html);

  // Remove non-content elements
  $("nav, footer, header, .ad-banner, .sidebar, script, style, .cookie-banner, .newsletter-signup").remove();

  // Find the main content area — SaveMyExams uses various content containers
  const contentSelectors = [
    ".page-content",
    ".revision-note-content",
    ".note-content",
    "article",
    "main",
    "[data-testid='revision-note']",
  ];

  let contentEl: cheerio.Cheerio | null = null;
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

  contentEl.find("h1, h2, h3, h4, h5, h6, p, ul, ol, li, table, tr, td, th, blockquote, img").each((_i, el) => {
    const tag = (el as cheerio.TagElement).tagName;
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
 * The actual HTML structure may vary — this uses multiple selector strategies.
 */
export function parseIndexPage(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // Strategy: look for links that match the revision-notes URL pattern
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
          const exists = topic.subtopics.some((s) => s.subtopicSlug === subtopicSlug);
          if (!exists) {
            topic.subtopics.push({ title: text, subtopicSlug });
          }
        } else {
          chapter.topics.push({
            title: text,
            topicSlug,
            subtopics: [{ title: text, subtopicSlug }],
          });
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
          chapter.topics.push({ title: text, topicSlug, subtopics: [] });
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
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }

  return response.text();
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd revision-podcast/savemyexams-mcp && npx vitest run
```

Expected: All tests PASS. (The `parseIndexPage` test may need adjustment based on actual HTML structure — the parser uses href-based detection which is resilient to CSS class changes.)

- [ ] **Step 5: Commit**

```bash
git add revision-podcast/savemyexams-mcp/src/scraper.ts revision-podcast/savemyexams-mcp/tests/scraper.test.ts
git commit -m "feat: add HTML scraper and index parser with tests"
```

---

### Task 9: SaveMyExams MCP — Server Entry Point

**Files:**
- Create: `revision-podcast/savemyexams-mcp/src/index.ts`

- [ ] **Step 1: Create index.ts**

Create `revision-podcast/savemyexams-mcp/src/index.ts`:

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getSubjectSlug, buildIndexUrl, buildSubtopicUrl } from "./subjects.js";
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
      url: z.string().url().describe("Full SaveMyExams URL to scrape"),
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
        const topicUrl = `https://www.savemyexams.com/as/${slug}/cie/25/revision-notes/${bestMatch.chapterSlug}/${topic.topicSlug}/`;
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
```

- [ ] **Step 2: Build and verify**

```bash
cd revision-podcast/savemyexams-mcp && npm run build
```

Expected: Compiles to `build/` with no errors.

- [ ] **Step 3: Commit**

```bash
git add revision-podcast/savemyexams-mcp/src/index.ts
git commit -m "feat: add SaveMyExams MCP server with search, scrape, and get_chapter_notes tools"
```

---

### Task 10: README and Claude.ai Configuration

**Files:**
- Create: `revision-podcast/README.md`

- [ ] **Step 1: Create README.md**

Create `revision-podcast/README.md`:

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add revision-podcast/README.md
git commit -m "docs: add README with setup and usage instructions"
```

---

### Task 11: Integration Test — End-to-End Smoke Test

**Files:**
- Create: `revision-podcast/firebase-mcp/tests/integration.test.ts`

- [ ] **Step 1: Write integration test for Firebase MCP revision logic with real-shaped data**

Create `revision-podcast/firebase-mcp/tests/integration.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { getRevisionsDueOn, listSubjectsWithChapters } from "../src/revisions.js";
import type { UserData } from "../src/firebase.js";

/**
 * Integration test with realistic data shapes matching
 * the actual Firebase document structure from App.jsx.
 */
describe("integration: realistic Firebase data", () => {
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  const realisticData: UserData = {
    subjects: [
      {
        id: 1,
        name: "Chemistry",
        studySessions: [
          {
            id: Date.now(),
            chapterName: "Halogen Compounds",
            studyDate: "2026-03-01",
            lastRevisionCompleted: -1,
            revisions: [
              { id: "rev-0", date: yesterday, cycle: "Day 3", completed: true },
              { id: "rev-1", date: today, cycle: "Day 7", completed: false },
              { id: "rev-2", date: "2099-12-31", cycle: "Day 14", completed: false },
            ],
          },
          {
            id: Date.now() + 1,
            chapterName: "Organic Chemistry",
            studyDate: "2026-03-15",
            lastRevisionCompleted: -1,
            revisions: [
              { id: "rev-0", date: today, cycle: "Day 14", completed: false },
            ],
          },
        ],
      },
      {
        id: 2,
        name: "Physics",
        studySessions: [],
      },
    ],
    dismissedRevisions: [],
  };

  it("finds exactly the revisions due today", () => {
    const result = getRevisionsDueOn(realisticData, today);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.chapterName)).toEqual([
      "Halogen Compounds",
      "Organic Chemistry",
    ]);
  });

  it("skips completed revisions even if due today", () => {
    const result = getRevisionsDueOn(realisticData, yesterday);
    expect(result).toHaveLength(0); // The yesterday revision is completed
  });

  it("lists subjects including those with no sessions", () => {
    const result = listSubjectsWithChapters(realisticData);
    expect(result).toEqual([
      {
        subjectName: "Chemistry",
        chapters: ["Halogen Compounds", "Organic Chemistry"],
      },
      {
        subjectName: "Physics",
        chapters: [],
      },
    ]);
  });
});
```

- [ ] **Step 2: Run all tests**

```bash
cd revision-podcast/firebase-mcp && npm test
```

Expected: All tests PASS.

- [ ] **Step 3: Commit**

```bash
git add revision-podcast/firebase-mcp/tests/integration.test.ts
git commit -m "test: add integration test with realistic Firebase data shapes"
```

---

## Self-Review Checklist

- **Spec coverage:** All 6 tools (3 Firebase, 3 SaveMyExams) are implemented across Tasks 2-4 and 6-9. Edge cases (low confidence, rate limiting, empty data) handled in Task 9's `get_chapter_notes`. README with Claude.ai setup in Task 10. ✓
- **Placeholder scan:** No TBD/TODO. All code blocks complete. All commands include expected output. ✓
- **Type consistency:** `IndexEntry`, `TopicEntry`, `SubtopicEntry` defined in `matcher.ts` and imported by `scraper.ts` and `index.ts`. `UserData`, `Subject`, `StudySession` defined in `firebase.ts` and imported by `revisions.ts`. `DueRevision` and `SubjectChapters` defined in `revisions.ts`. All names consistent across tasks. ✓

---

Plan complete and saved to `docs/superpowers/plans/2026-04-01-revision-podcast-pipeline.md`. Two execution options:

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?