// MCP learning-log mutation tools (design spec 7.3). The repository owns
// validation (note 1-5000 chars, source <=500), subject/chapter resolution,
// idempotency, and audit records (delete keeps the prior value in the audit).

import { z } from 'zod';
import { runToolHandler } from './toolSupport.js';

const idSchema = z.union([z.string(), z.number()]);

const idempotencyKeyInput = z
  .string()
  .min(8)
  .describe(
    'Opaque key for exactly one user intent. Generate a fresh random value per new request; ' +
      'reuse the SAME value only when retrying that request after a timeout or lost response.'
  );

const learningLogShape = z.object({
  id: z.string(),
  subjectId: idSchema,
  subjectName: z.string(),
  chapterId: idSchema.nullable(),
  chapterName: z.string().nullable(),
  note: z.string(),
  source: z.string().nullable(),
  learnedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  createdBy: z.string(),
});

/**
 * Register the 3 learning-log mutation tools.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {object} repository
 * @param {{ logger?: object, requestContext?: object }} [options]
 */
export function registerLearningTools(server, repository, { logger, requestContext = {} } = {}) {
  const context = (tool, args) => ({
    idempotencyKey: args.idempotencyKey,
    tool,
    ...requestContext,
  });

  server.registerTool(
    'log_learning',
    {
      title: 'Log something the user learned',
      description:
        'Saves a short note about something the user just learned, filed under an existing ' +
        'subject (by ID or exact name) and optionally one of its chapters. Ask for the subject ' +
        'only if it cannot be inferred; never invent subjects or chapters.',
      inputSchema: {
        subject: idSchema.describe('Subject ID (preferred) or exact subject name'),
        chapter: idSchema
          .optional()
          .describe('Optional chapter ID or exact name within that subject'),
        note: z.string().min(1).max(5000).describe('What the user learned (1-5000 characters)'),
        source: z
          .string()
          .max(500)
          .optional()
          .describe('Optional source, e.g. a textbook chapter or video'),
        learnedAt: z
          .string()
          .optional()
          .describe('Optional YYYY-MM-DD or ISO datetime; defaults to now'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: z.boolean(),
        log: learningLogShape,
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'log_learning', logger },
        () =>
          repository.createLearningLog(
            {
              subject: args.subject,
              ...(args.chapter !== undefined ? { chapter: args.chapter } : {}),
              note: args.note,
              ...(args.source !== undefined ? { source: args.source } : {}),
              ...(args.learnedAt !== undefined ? { learnedAt: args.learnedAt } : {}),
            },
            context('log_learning', args)
          ),
        {
          summarize: (payload) =>
            `Logged under ${payload.log.subjectName}` +
            (payload.log.chapterName ? ` / ${payload.log.chapterName}` : '') +
            ` (log ID ${payload.log.id}).`,
        }
      )
  );

  server.registerTool(
    'update_learning_log',
    {
      title: 'Update a learning log entry',
      description:
        'Updates an existing learning note by its logId (from search_learning_logs). Only ' +
        'note, source, chapter, and learnedAt can change; creator metadata never changes. ' +
        'Pass chapter=null semantics by omitting fields you do not want to change.',
      inputSchema: {
        logId: z.string().describe('Learning log ID from search_learning_logs'),
        note: z.string().min(1).max(5000).optional(),
        source: z.string().max(500).optional(),
        chapter: idSchema
          .nullable()
          .optional()
          .describe('New chapter (ID or exact name), or null to detach the chapter'),
        learnedAt: z.string().optional().describe('YYYY-MM-DD or ISO datetime'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: z
          .boolean()
          .describe('False when the entry already matched the requested values'),
        log: learningLogShape,
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'update_learning_log', logger },
        () => {
          const patch = {};
          if (args.note !== undefined) patch.note = args.note;
          if (args.source !== undefined) patch.source = args.source;
          if (args.chapter !== undefined) patch.chapter = args.chapter;
          if (args.learnedAt !== undefined) patch.learnedAt = args.learnedAt;
          return repository.updateLearningLog(args.logId, patch, context('update_learning_log', args));
        },
        {
          summarize: (payload) =>
            payload.changed
              ? `Updated learning log ${payload.log.id}.`
              : 'Learning log already matched the requested values; nothing changed.',
        }
      )
  );

  server.registerTool(
    'delete_learning_log',
    {
      title: 'Delete a learning log entry (destructive)',
      description:
        'PERMANENTLY deletes one learning note by its logId. Call only on an explicit user ' +
        'request. The prior value is preserved in the audit record.',
      inputSchema: {
        logId: z.string().describe('Learning log ID from search_learning_logs'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: z.boolean(),
        deleted: z.boolean(),
        log: learningLogShape.describe('The deleted entry (prior value)'),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'delete_learning_log', logger },
        () => repository.deleteLearningLog(args.logId, context('delete_learning_log', args)),
        { summarize: (payload) => `Deleted learning log ${payload.log.id}.` }
      )
  );
}

export const LEARNING_TOOL_NAMES = Object.freeze([
  'log_learning',
  'update_learning_log',
  'delete_learning_log',
]);
