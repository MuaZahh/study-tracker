import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

export const SERVER_NAME = 'study-tracker';
export const SERVER_VERSION = packageJson.version;

/**
 * Build a fresh McpServer instance. The stateless HTTP app calls this once
 * per POST request; instances must never be reused across transports.
 *
 * @param {object} repository Study repository (unused until Tasks 8-9 register
 *   the real read/write tools; accepted now so the app wiring is final).
 * @returns {McpServer}
 */
export function createServer(repository) {
  // Parameter intentionally accepted and unused until real tools land.
  void repository;

  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  // TEMPORARY tool: exists only so Task 6 can verify initialize/tools/list/
  // tools/call end to end. It MUST be removed when the real read tools land
  // in Task 8 (see plan: "Remove the temporary server_info tool").
  server.registerTool(
    'server_info',
    {
      title: 'Server info',
      description:
        'Temporary diagnostic tool. Returns the MCP server name, version, and current time.',
      inputSchema: {},
      outputSchema: {
        name: z.string(),
        version: z.string(),
        time: z.string(),
      },
    },
    async () => {
      const structuredContent = {
        name: SERVER_NAME,
        version: SERVER_VERSION,
        time: new Date().toISOString(),
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
        structuredContent,
      };
    }
  );

  return server;
}
