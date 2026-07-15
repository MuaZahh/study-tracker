// MCP study-data mutation tools (design spec 7.2). Every tool:
// - requires an opaque idempotencyKey representing ONE user intent;
// - resolves records by ID or exact case-insensitive name (never fuzzy);
// - uses explicit target states (never toggles), so retries are safe;
// - goes through the repository, which applies the shared domain command in
//   one Firestore transaction with backups, audit, and idempotency records.

import { z } from 'zod';
import {
  getDateInTimeZone,
  resolveSubject,
  resolveChapter,
} from '../../../src/domain/studyDomain.js';
import { deterministicRecordId, runToolHandler, toolError } from './toolSupport.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const idSchema = z.union([z.string(), z.number()]);
const dateInput = z.string().regex(DATE_ONLY, 'must be a YYYY-MM-DD date string');

const idempotencyKeyInput = z
  .string()
  .min(8)
  .describe(
    'Opaque key for exactly one user intent. Generate a fresh random value per new request; ' +
      'reuse the SAME value only when retrying that request after a timeout or lost response.'
  );

const subjectInput = idSchema.describe(
  'Subject ID (preferred, from a read tool) or exact subject name'
);

const changedField = z
  .boolean()
  .describe('False when the data was already in the requested state (nothing was written)');

/**
 * Register the 14 study-data mutation tools.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {object} repository
 * @param {{ timeZone?: string, logger?: object, requestContext?: object, now?: () => Date }} [options]
 */
export function registerWriteTools(
  server,
  repository,
  { timeZone = 'Asia/Colombo', logger, requestContext = {}, now = () => new Date() } = {}
) {
  const todayInZone = () => getDateInTimeZone(now(), timeZone);

  const execute = (tool, args, command) =>
    repository.executeCommand(command, {
      idempotencyKey: args.idempotencyKey,
      tool,
      ...requestContext,
    });

  /**
   * Resolve for confirmation checks only. Returns null when resolution fails
   * so the transactional command (or an idempotent replay of an already
   * applied delete) still runs and reports the authoritative outcome.
   */
  const tryResolveSubject = async (subjectRef) => {
    try {
      const { state } = await repository.getState();
      return { state, subject: resolveSubject(state, subjectRef) };
    } catch {
      return null;
    }
  };

  const confirmationMismatch = (field, expected, provided) =>
    toolError('INVALID_ARGUMENT', {
      message:
        `${field} ${JSON.stringify(provided ?? null)} does not exactly match ` +
        `"${expected}"; nothing was changed. Confirm the destructive request with the user first.`,
    });

  server.registerTool(
    'add_subject',
    {
      title: 'Add a subject',
      description:
        'Creates a new subject with empty chapters/papers/sessions. Call only when the user ' +
        'explicitly asks to add a subject. Duplicate names are rejected.',
      inputSchema: {
        name: z.string().min(1).describe('New subject name'),
        level: z.enum(['A1', 'A2']).describe('Qualification level'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        subjectName: z.string(),
        level: z.string(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'add_subject', logger },
        () =>
          execute('add_subject', args, {
            type: 'subject.add',
            id: deterministicRecordId(args.idempotencyKey, 'subject'),
            name: args.name,
            level: args.level,
          }),
        { summarize: (payload) => `Added subject "${payload.subjectName}" (${payload.level}).` }
      )
  );

  server.registerTool(
    'delete_subject',
    {
      title: 'Delete a subject (destructive)',
      description:
        'PERMANENTLY deletes a subject with all its chapters, sessions, revisions, and papers. ' +
        'Call only on an explicit, unambiguous user request. confirmName must exactly equal ' +
        'the subject name. A pre-change backup is stored atomically.',
      inputSchema: {
        subject: subjectInput,
        confirmName: z.string().describe('The exact subject name, repeated as confirmation'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        subjectName: z.string(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'delete_subject', logger },
        async () => {
          const resolved = await tryResolveSubject(args.subject);
          if (resolved && args.confirmName.trim() !== resolved.subject.name) {
            return confirmationMismatch('confirmName', resolved.subject.name, args.confirmName);
          }
          return execute('delete_subject', args, {
            type: 'subject.delete',
            subject: args.subject,
          });
        },
        { summarize: (payload) => `Deleted subject "${payload.subjectName}".` }
      )
  );

  server.registerTool(
    'set_subject_level',
    {
      title: 'Set subject level',
      description:
        'Sets a subject to A1 or A2 explicitly. Repeating the same level is a safe no-op ' +
        '(changed=false).',
      inputSchema: {
        subject: subjectInput,
        level: z.enum(['A1', 'A2']),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        subjectName: z.string().optional(),
        level: z.string(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'set_subject_level', logger },
        () =>
          execute('set_subject_level', args, {
            type: 'subject.setLevel',
            subject: args.subject,
            level: args.level,
          }),
        {
          summarize: (payload) =>
            payload.changed
              ? `Set subject level to ${payload.level}.`
              : `Subject was already at level ${payload.level}; nothing changed.`,
        }
      )
  );

  server.registerTool(
    'add_chapter',
    {
      title: 'Add a chapter',
      description:
        'Adds a uniquely named chapter to a subject. Call only when the user explicitly asks ' +
        'to add a chapter; never invent chapters to satisfy another command.',
      inputSchema: {
        subject: subjectInput,
        name: z.string().min(1).describe('New chapter name'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        chapterId: idSchema,
        chapterName: z.string(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'add_chapter', logger },
        () =>
          execute('add_chapter', args, {
            type: 'chapter.add',
            subject: args.subject,
            id: deterministicRecordId(args.idempotencyKey, 'chapter'),
            name: args.name,
          }),
        { summarize: (payload) => `Added chapter "${payload.chapterName}".` }
      )
  );

  server.registerTool(
    'delete_chapter',
    {
      title: 'Delete a chapter (destructive)',
      description:
        'PERMANENTLY deletes a chapter. Call only on an explicit user request. confirmName ' +
        'must exactly equal the chapter name. If study sessions reference the chapter the call ' +
        'fails with CONFLICT unless deleteRelatedSessions=true, which also deletes those ' +
        'sessions and their revisions (ask the user before setting it). A pre-change backup is ' +
        'stored atomically.',
      inputSchema: {
        subject: subjectInput,
        chapter: idSchema.describe('Chapter ID (preferred) or exact chapter name'),
        confirmName: z.string().describe('The exact chapter name, repeated as confirmation'),
        deleteRelatedSessions: z
          .boolean()
          .optional()
          .describe('Set true ONLY after the user agreed to delete related study sessions too'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        chapterId: idSchema,
        chapterName: z.string(),
        deletedSessionIds: z.array(idSchema),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'delete_chapter', logger },
        async () => {
          const resolved = await tryResolveSubject(args.subject);
          if (resolved) {
            try {
              const chapter = resolveChapter(resolved.subject, args.chapter);
              if (args.confirmName.trim() !== chapter.name) {
                return confirmationMismatch('confirmName', chapter.name, args.confirmName);
              }
            } catch {
              // Chapter resolution failures fall through to the transactional
              // command, which reports NOT_FOUND/AMBIGUOUS_MATCH (or replays).
            }
          }
          return execute('delete_chapter', args, {
            type: 'chapter.delete',
            subject: args.subject,
            chapter: args.chapter,
            ...(args.deleteRelatedSessions === true ? { deleteRelatedSessions: true } : {}),
          });
        },
        {
          summarize: (payload) =>
            `Deleted chapter "${payload.chapterName}"` +
            (payload.deletedSessionIds?.length
              ? ` and ${payload.deletedSessionIds.length} related study session(s).`
              : '.'),
        }
      )
  );

  server.registerTool(
    'set_chapter_completed',
    {
      title: 'Set chapter completion',
      description:
        'Explicitly marks a chapter\'s topicals as completed (true) or not completed (false). ' +
        'Never a toggle: repeating the same state is a safe no-op (changed=false).',
      inputSchema: {
        subject: subjectInput,
        chapter: idSchema.describe('Chapter ID (preferred) or exact chapter name'),
        completed: z.boolean().describe('The explicit target state'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        chapterId: idSchema,
        chapterName: z.string().optional(),
        completed: z.boolean(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'set_chapter_completed', logger },
        () =>
          execute('set_chapter_completed', args, {
            type: 'chapter.setCompleted',
            subject: args.subject,
            chapter: args.chapter,
            completed: args.completed,
          }),
        {
          summarize: (payload) =>
            payload.changed
              ? `Marked chapter ${payload.completed ? 'completed' : 'not completed'}.`
              : 'Chapter was already in that state; nothing changed.',
        }
      )
  );

  server.registerTool(
    'reorder_chapters',
    {
      title: 'Reorder chapters',
      description:
        'Reorders a subject\'s chapters. chapterIds must contain every current chapter ID ' +
        'exactly once, in the desired order (fetch them with get_subject first).',
      inputSchema: {
        subject: subjectInput,
        chapterIds: z.array(idSchema).min(1).describe('Every current chapter ID, in new order'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        chapterIds: z.array(idSchema).optional(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'reorder_chapters', logger },
        () =>
          execute('reorder_chapters', args, {
            type: 'chapter.reorder',
            subject: args.subject,
            chapterIds: args.chapterIds,
          }),
        {
          summarize: (payload) =>
            payload.changed ? 'Reordered chapters.' : 'Chapters were already in that order.',
        }
      )
  );

  server.registerTool(
    'add_study_session',
    {
      title: 'Log a study session',
      description:
        'Records that the user studied a chapter on a date (defaults to today in ' +
        `${timeZone}) and generates the canonical spaced-revision schedule ` +
        '(days 3/7/14/30, then 30-day maintenance until 2028-12-31). Returns the generated ' +
        'revision IDs and dates.',
      inputSchema: {
        subject: subjectInput,
        chapter: idSchema.describe('Chapter ID (preferred) or exact chapter name'),
        studyDate: dateInput
          .optional()
          .describe(`Study date (YYYY-MM-DD). Defaults to today in ${timeZone}.`),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        sessionId: idSchema,
        chapterName: z.string(),
        studyDate: z.string(),
        revisions: z.array(
          z.object({ id: z.string(), date: z.string(), cycle: z.string() })
        ),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'add_study_session', logger },
        () =>
          execute('add_study_session', args, {
            type: 'session.add',
            subject: args.subject,
            chapter: args.chapter,
            id: deterministicRecordId(args.idempotencyKey, 'session'),
            studyDate: args.studyDate ?? todayInZone(),
          }),
        {
          summarize: (payload) =>
            `Logged a study session for "${payload.chapterName}" on ${payload.studyDate}; ` +
            `${payload.revisions.length} revisions scheduled (first on ${payload.revisions[0]?.date}).`,
        }
      )
  );

  server.registerTool(
    'delete_study_session',
    {
      title: 'Delete a study session (destructive)',
      description:
        'PERMANENTLY deletes one study session and its entire revision schedule and dismissal ' +
        'markers. Call only on an explicit user request, with the sessionId from a read tool. ' +
        'A pre-change backup is stored atomically.',
      inputSchema: {
        subject: subjectInput,
        sessionId: idSchema.describe('Study session ID from get_subject/get_today'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        sessionId: idSchema,
        chapterName: z.string(),
        studyDate: z.string(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'delete_study_session', logger },
        () =>
          execute('delete_study_session', args, {
            type: 'session.delete',
            subject: args.subject,
            sessionId: args.sessionId,
          }),
        {
          summarize: (payload) =>
            `Deleted the ${payload.studyDate} study session for "${payload.chapterName}".`,
        }
      )
  );

  server.registerTool(
    'set_revision_completed',
    {
      title: 'Set revision completion',
      description:
        'Explicitly marks one revision as completed (true) or not completed (false) using the ' +
        'subject/sessionId/revisionId from get_today or get_subject. Completing a revision also ' +
        'clears its overdue-dismissal marker. Never a toggle: repeats are safe no-ops.',
      inputSchema: {
        subject: subjectInput,
        sessionId: idSchema,
        revisionId: z.string().describe('Revision ID within the session (e.g. "rev-2")'),
        completed: z.boolean().describe('The explicit target state'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        sessionId: idSchema,
        revisionId: z.string(),
        cycle: z.string().optional(),
        dueDate: z.string().optional(),
        completed: z.boolean(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'set_revision_completed', logger },
        () =>
          execute('set_revision_completed', args, {
            type: 'revision.setCompleted',
            subject: args.subject,
            sessionId: args.sessionId,
            revisionId: args.revisionId,
            completed: args.completed,
          }),
        {
          summarize: (payload) =>
            payload.changed
              ? `Marked the ${payload.cycle ?? payload.revisionId} revision as ` +
                `${payload.completed ? 'completed' : 'not completed'}.`
              : 'Revision was already in that state; nothing changed.',
        }
      )
  );

  server.registerTool(
    'complete_overdue_revisions',
    {
      title: 'Complete ALL overdue revisions (bulk, destructive)',
      description:
        'Marks EVERY revision dated before today as completed for one subject. Call only on an ' +
        'explicit user request to complete all overdue work. confirmSubject must exactly equal ' +
        'the subject name. A pre-change backup is stored atomically.',
      inputSchema: {
        subject: subjectInput,
        confirmSubject: z.string().describe('The exact subject name, repeated as confirmation'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        subjectName: z.string().optional(),
        completedCount: z.number().int(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'complete_overdue_revisions', logger },
        async () => {
          const resolved = await tryResolveSubject(args.subject);
          if (resolved && args.confirmSubject.trim() !== resolved.subject.name) {
            return confirmationMismatch('confirmSubject', resolved.subject.name, args.confirmSubject);
          }
          return execute('complete_overdue_revisions', args, {
            type: 'revision.completeOverdue',
            subject: args.subject,
            today: todayInZone(),
          });
        },
        {
          summarize: (payload) =>
            payload.changed
              ? `Completed ${payload.completedCount} overdue revision(s).`
              : 'No overdue revisions existed; nothing changed.',
        }
      )
  );

  server.registerTool(
    'dismiss_overdue_revisions',
    {
      title: 'Dismiss overdue-revision warnings',
      description:
        'Dismisses the overdue warning for a subject\'s currently overdue revisions. The ' +
        'revisions stay due and visible in get_today (dismissed=true); only the warning ' +
        'presentation changes. Call only on an explicit user request.',
      inputSchema: {
        subject: subjectInput,
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        subjectName: z.string().optional(),
        dismissedCount: z.number().int(),
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'dismiss_overdue_revisions', logger },
        () =>
          execute('dismiss_overdue_revisions', args, {
            type: 'revision.dismissOverdue',
            subject: args.subject,
            today: todayInZone(),
          }),
        {
          summarize: (payload) =>
            payload.changed
              ? `Dismissed warnings for ${payload.dismissedCount} overdue revision(s); they remain due.`
              : 'All current overdue revisions were already dismissed.',
        }
      )
  );

  server.registerTool(
    'record_past_paper',
    {
      title: 'Record a past paper result',
      description:
        'Records a completed past paper with its score (0-100) and optionally which chapters ' +
        'were difficult (each with question numbers). Chapters are resolved by ID or exact name.',
      inputSchema: {
        subject: subjectInput,
        session: z.string().min(1).describe('Exam session, e.g. "MJ", "ON", "JN"'),
        year: z.number().int().min(2000).max(2035),
        paperNumber: idSchema.describe('Paper number, e.g. "2" or "42"'),
        score: z.number().min(0).max(100).describe('Score percentage'),
        hardChapters: z
          .array(
            z.object({
              chapter: idSchema.describe('Chapter ID (preferred) or exact chapter name'),
              questionNumbers: z.array(z.string()).optional(),
            })
          )
          .optional()
          .describe('Chapters the user found difficult in this paper'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        paperId: idSchema,
        session: z.string(),
        year: z.number(),
        paperNumber: idSchema,
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'record_past_paper', logger },
        async () => {
          let hardChapters = [];
          if (args.hardChapters?.length) {
            const resolved = await tryResolveSubject(args.subject);
            if (!resolved) {
              // Let the transactional command surface the authoritative
              // subject-resolution error (or replay).
              hardChapters = [];
            } else {
              hardChapters = args.hardChapters.map((entry) => {
                const chapter = resolveChapter(resolved.subject, entry.chapter);
                return {
                  chapterId: chapter.id,
                  chapterName: chapter.name,
                  questionNumbers: entry.questionNumbers ?? [],
                };
              });
            }
          }
          return execute('record_past_paper', args, {
            type: 'paper.add',
            subject: args.subject,
            id: deterministicRecordId(args.idempotencyKey, 'paper'),
            session: args.session,
            year: args.year,
            paperNumber: args.paperNumber,
            score: args.score,
            hardChapters,
          });
        },
        {
          summarize: (payload) =>
            `Recorded ${payload.session} ${payload.year} Paper ${payload.paperNumber}.`,
        }
      )
  );

  server.registerTool(
    'delete_past_paper',
    {
      title: 'Delete a past paper (destructive)',
      description:
        'PERMANENTLY deletes one recorded past paper by its paperId (from get_subject). Call ' +
        'only on an explicit user request. A pre-change backup is stored atomically.',
      inputSchema: {
        subject: subjectInput,
        paperId: idSchema.describe('Past paper ID from get_subject'),
        idempotencyKey: idempotencyKeyInput,
      },
      outputSchema: {
        changed: changedField,
        subjectId: idSchema,
        paperId: idSchema,
        session: z.string(),
        year: z.number(),
        paperNumber: idSchema,
        dataVersion: z.number(),
      },
    },
    (args) =>
      runToolHandler(
        { tool: 'delete_past_paper', logger },
        () =>
          execute('delete_past_paper', args, {
            type: 'paper.delete',
            subject: args.subject,
            paperId: args.paperId,
          }),
        {
          summarize: (payload) =>
            `Deleted ${payload.session} ${payload.year} Paper ${payload.paperNumber}.`,
        }
      )
  );
}

export const WRITE_TOOL_NAMES = Object.freeze([
  'add_subject',
  'delete_subject',
  'set_subject_level',
  'add_chapter',
  'delete_chapter',
  'set_chapter_completed',
  'reorder_chapters',
  'add_study_session',
  'delete_study_session',
  'set_revision_completed',
  'complete_overdue_revisions',
  'dismiss_overdue_revisions',
  'record_past_paper',
  'delete_past_paper',
]);
