import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerReadTools } from './tools/readTools.js';
import { registerWriteTools } from './tools/writeTools.js';
import { registerLearningTools } from './tools/learningTools.js';

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

export const SERVER_NAME = 'study-tracker';
export const SERVER_VERSION = packageJson.version;

/**
 * Build a fresh McpServer instance. The stateless HTTP app calls this once
 * per POST request; instances must never be reused across transports.
 *
 * @param {object} repository Study repository (contract in
 *   repositories/studyRepository.js).
 * @param {{ timeZone?: string, logger?: object, requestContext?: object, now?: () => Date }} [options]
 *   requestContext carries per-request identity (requestId, pokeUserId) into
 *   mutation audit records.
 * @returns {McpServer}
 */
export function createServer(repository, options = {}) {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerReadTools(server, repository, options);
  registerWriteTools(server, repository, options);
  registerLearningTools(server, repository, options);

  return server;
}
