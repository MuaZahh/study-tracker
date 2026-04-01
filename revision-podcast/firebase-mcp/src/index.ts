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
    const revisions = getRevisionsDueOn(userData, today, true);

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
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format").describe("Date in YYYY-MM-DD format"),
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
