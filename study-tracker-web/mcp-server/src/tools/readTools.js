// MCP read tools (design spec 7.1). Handlers use the repository interface and
// the shared pure domain only — never Firestore directly. Every study read
// includes dataVersion + asOf so follow-up writes can reference fresh IDs.

import { z } from 'zod';
import {
  getCalendarEvents,
  getDateInTimeZone,
  getDueRevisions,
  getTodaySummary,
  getSubjectProgress,
  getAverageScore,
  resolveSubject,
} from '../../../src/domain/studyDomain.js';
import { toolError, runToolHandler } from './toolSupport.js';

const MAX_CALENDAR_RANGE_DAYS = 93;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const idSchema = z.union([z.string(), z.number()]);

const dateInput = z
  .string()
  .regex(DATE_ONLY, 'must be a YYYY-MM-DD date string');

const dueItemShape = z.object({
  subjectId: idSchema,
  subjectName: z.string(),
  sessionId: idSchema,
  chapterName: z.string(),
  studyDate: z.string(),
  revisionId: z.string(),
  revisionIndex: z.number().int(),
  cycle: z.string(),
  dueDate: z.string(),
  isOverdue: z.boolean(),
  dismissed: z
    .boolean()
    .describe('True when the user dismissed the overdue warning; the item is still due'),
});

const sessionItemShape = z.object({
  subjectId: idSchema,
  subjectName: z.string(),
  sessionId: idSchema,
  chapterName: z.string(),
  studyDate: z.string(),
});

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

const inclusiveRangeDays = (startDate, endDate) => {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  return (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000 + 1;
};

/**
 * Register the five read tools on a fresh McpServer.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {object} repository Study repository (contract in repositories/studyRepository.js)
 * @param {{ timeZone?: string, logger?: object, now?: () => Date }} [options]
 */
export function registerReadTools(
  server,
  repository,
  { timeZone = 'Asia/Colombo', logger, now = () => new Date() } = {}
) {
  const todayInZone = () => getDateInTimeZone(now(), timeZone);

  server.registerTool(
    'get_today',
    {
      title: "Today's study work",
      description:
        'Call this to answer "what do I need to study today?". Returns every incomplete ' +
        'overdue revision (oldest first, each annotated with dismissed true/false — dismissed ' +
        'work is still shown and still due), revisions due today, and study sessions dated ' +
        `today (${timeZone}). Reuse the returned subjectId/sessionId/revisionId in follow-up ` +
        'write calls instead of guessing.',
      inputSchema: {
        date: dateInput
          .optional()
          .describe(`Override the reference date (YYYY-MM-DD). Defaults to today in ${timeZone}.`),
      },
      outputSchema: {
        date: z.string(),
        overdue: z.array(dueItemShape).describe('Oldest first; never hides dismissed items'),
        dueToday: z.array(dueItemShape),
        sessionsToday: z.array(sessionItemShape),
        dataVersion: z.number(),
        asOf: z.string(),
      },
    },
    (args) =>
      runToolHandler({ tool: 'get_today', logger }, async () => {
        const { state, dataVersion, asOf } = await repository.getState();
        const today = args?.date ?? todayInZone();
        const summary = getTodaySummary(state, { today });
        return {
          date: summary.date,
          overdue: summary.overdue,
          dueToday: summary.dueToday,
          sessionsToday: summary.sessionsToday,
          dataVersion,
          asOf,
        };
      })
  );

  server.registerTool(
    'list_subjects',
    {
      title: 'List subjects',
      description:
        'Lists every subject with its ID, level, chapter progress, average past-paper score, ' +
        'and count of currently due revisions. Call this first when the user names a subject, ' +
        'then reuse the exact returned id for follow-up calls.',
      inputSchema: {
        level: z.enum(['A1', 'A2']).optional().describe('Optional qualification-level filter'),
      },
      outputSchema: {
        subjects: z.array(
          z.object({
            id: idSchema,
            name: z.string(),
            level: z.string(),
            chapterCount: z.number().int(),
            chaptersCompleted: z.number().int(),
            progressPercent: z.number(),
            averageScore: z.number(),
            pastPaperCount: z.number().int(),
            dueCount: z
              .number()
              .int()
              .describe('Incomplete revisions due on or before today'),
          })
        ),
        dataVersion: z.number(),
        asOf: z.string(),
      },
    },
    (args) =>
      runToolHandler({ tool: 'list_subjects', logger }, async () => {
        const { state, dataVersion, asOf } = await repository.getState();
        const today = todayInZone();
        const subjects = state.subjects
          .filter((subject) => (args?.level ? subject.level === args.level : true))
          .map((subject) => ({
            id: subject.id,
            name: subject.name,
            level: subject.level,
            chapterCount: subject.chapters.length,
            chaptersCompleted: subject.chapters.filter((chapter) => chapter.topicalsCompleted)
              .length,
            progressPercent: getSubjectProgress(subject),
            averageScore: getAverageScore(subject),
            pastPaperCount: subject.pastPapers.length,
            dueCount: getDueRevisions(state, { today, subject: subject.id }).length,
          }));
        return { subjects, dataVersion, asOf };
      })
  );

  server.registerTool(
    'get_subject',
    {
      title: 'Get one subject in full',
      description:
        'Returns one subject with all chapters, study sessions (including every revision with ' +
        'its ID, date, cycle, and completion state), and past papers. Accepts the subject ID ' +
        '(preferred) or its exact name (trimmed, case-insensitive — never a partial match). ' +
        'On NOT_FOUND or AMBIGUOUS_MATCH the error lists candidates to ask the user about.',
      inputSchema: {
        subject: idSchema.describe('Subject ID (preferred) or exact subject name'),
      },
      outputSchema: {
        subject: z.object({
          id: idSchema,
          name: z.string(),
          level: z.string(),
          progressPercent: z.number(),
          averageScore: z.number(),
          chapters: z.array(
            z.object({
              id: idSchema,
              name: z.string(),
              topicalsCompleted: z.boolean(),
            })
          ),
          studySessions: z.array(
            z.object({
              id: idSchema,
              chapterName: z.string(),
              studyDate: z.string(),
              revisions: z.array(
                z.object({
                  id: z.string(),
                  date: z.string(),
                  cycle: z.string(),
                  completed: z.boolean(),
                })
              ),
            })
          ),
          pastPapers: z.array(
            z.object({
              id: idSchema,
              session: z.string(),
              year: z.number(),
              paperNumber: idSchema,
              score: idSchema,
              hardChapters: z
                .unknown()
                .optional()
                .describe(
                  'Either a legacy free-form string or an array of ' +
                    '{ chapterId?, chapterName, questionNumbers[] } (passed through verbatim)'
                ),
            })
          ),
        }),
        dataVersion: z.number(),
        asOf: z.string(),
      },
    },
    (args) =>
      runToolHandler({ tool: 'get_subject', logger }, async () => {
        const { state, dataVersion, asOf } = await repository.getState();
        const subject = resolveSubject(state, args.subject);
        return {
          subject: {
            id: subject.id,
            name: subject.name,
            level: subject.level,
            progressPercent: getSubjectProgress(subject),
            averageScore: getAverageScore(subject),
            chapters: subject.chapters.map(({ id, name, topicalsCompleted }) => ({
              id,
              name,
              topicalsCompleted,
            })),
            studySessions: subject.studySessions.map((session) => ({
              id: session.id,
              chapterName: session.chapterName,
              studyDate: session.studyDate,
              revisions: session.revisions.map(({ id, date, cycle, completed }) => ({
                id,
                date,
                cycle,
                completed,
              })),
            })),
            pastPapers: subject.pastPapers.map((paper) => ({
              id: paper.id,
              session: paper.session,
              year: paper.year,
              paperNumber: paper.paperNumber,
              score: paper.score,
              ...(paper.hardChapters !== undefined ? { hardChapters: paper.hardChapters } : {}),
            })),
          },
          dataVersion,
          asOf,
        };
      })
  );

  server.registerTool(
    'get_calendar',
    {
      title: 'Study and revision calendar',
      description:
        'Returns study sessions and revisions inside an inclusive date range (maximum ' +
        `${MAX_CALENDAR_RANGE_DAYS} days), optionally filtered to one subject by ID or exact ` +
        'name. Use for questions like "what is planned this week/month?".',
      inputSchema: {
        startDate: dateInput.describe('Inclusive range start (YYYY-MM-DD)'),
        endDate: dateInput.describe('Inclusive range end (YYYY-MM-DD)'),
        subject: idSchema
          .optional()
          .describe('Optional subject ID (preferred) or exact subject name'),
      },
      outputSchema: {
        startDate: z.string(),
        endDate: z.string(),
        events: z.array(
          z.object({
            type: z.enum(['study', 'revision']),
            date: z.string(),
            subjectId: idSchema,
            subjectName: z.string(),
            sessionId: idSchema,
            chapterName: z.string(),
            revisionId: z.string().optional(),
            revisionIndex: z.number().int().optional(),
            cycle: z.string().optional(),
            completed: z.boolean().optional(),
          })
        ),
        dataVersion: z.number(),
        asOf: z.string(),
      },
    },
    (args) =>
      runToolHandler({ tool: 'get_calendar', logger }, async () => {
        const days = inclusiveRangeDays(args.startDate, args.endDate);
        if (days > MAX_CALENDAR_RANGE_DAYS) {
          return toolError('INVALID_ARGUMENT', {
            message: `Calendar range is limited to ${MAX_CALENDAR_RANGE_DAYS} days inclusive; got ${days}`,
          });
        }
        const { state, dataVersion, asOf } = await repository.getState();
        const events = getCalendarEvents(state, {
          startDate: args.startDate,
          endDate: args.endDate,
          ...(args.subject !== undefined ? { subject: args.subject } : {}),
        });
        return { startDate: args.startDate, endDate: args.endDate, events, dataVersion, asOf };
      })
  );

  server.registerTool(
    'search_learning_logs',
    {
      title: 'Search learning logs',
      description:
        'Searches saved "what I learned" notes, newest first. Free-text `query` is a ' +
        'case-insensitive substring match over note and source across at most 500 candidate ' +
        'records per call; when scanTruncated is true pass nextCursor to keep searching older ' +
        'notes. Use subject/chapter/date filters when the user gives them.',
      inputSchema: {
        query: z.string().optional().describe('Case-insensitive substring of note or source'),
        subject: idSchema.optional().describe('Subject ID (preferred) or exact name'),
        chapter: idSchema
          .optional()
          .describe('Chapter ID or exact name (requires subject)'),
        learnedAfter: z
          .string()
          .optional()
          .describe('Inclusive lower bound: YYYY-MM-DD or ISO datetime'),
        learnedBefore: z
          .string()
          .optional()
          .describe('Inclusive upper bound: YYYY-MM-DD (whole day) or ISO datetime'),
        limit: z.number().int().min(1).max(100).optional().describe('Results per call, default 20'),
        cursor: z
          .string()
          .optional()
          .describe('Opaque cursor from a previous call to continue scanning older notes'),
      },
      outputSchema: {
        logs: z.array(learningLogShape),
        scanTruncated: z
          .boolean()
          .describe('True when older unscanned notes remain; continue with nextCursor'),
        nextCursor: z.string().nullable(),
      },
    },
    (args) =>
      runToolHandler({ tool: 'search_learning_logs', logger }, async () => {
        const { logs, scanTruncated, nextCursor } = await repository.searchLearningLogs(
          args ?? {}
        );
        return { logs, scanTruncated, nextCursor };
      })
  );
}

export const READ_TOOL_NAMES = Object.freeze([
  'get_today',
  'list_subjects',
  'get_subject',
  'get_calendar',
  'search_learning_logs',
]);
