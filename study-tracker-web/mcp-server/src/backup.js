// Server-side mirror of the pure backup-document construction in
// ../src/services/backupService.js (buildBackupDocument). The web module
// imports the browser Firebase client, so the document shape is reimplemented
// here and MUST stay byte-compatible with the web schema:
//   { id: `backup_<ms>`, name, timestamp, backupType, action, target,
//     description, data: { subjects, dismissedRevisions },
//     metadata: { subjectCount, totalChapters, totalStudySessions } }
// The persistence layer adds `createdAt` (server timestamp) when writing.

/** Commands that require an atomic pre-change backup, mapped to backup actions. */
export const BACKUP_ACTIONS_BY_COMMAND = Object.freeze({
  'subject.delete': 'delete-subject',
  'chapter.delete': 'delete-chapter',
  'session.delete': 'delete-study-session',
  'paper.delete': 'delete-paper',
  'revision.completeOverdue': 'complete-overdue-revisions',
  'revision.dismissOverdue': 'dismiss-overdue',
});

/** Mirror of the web `sanitizeForBackupName` (keeps case, spaces -> underscores). */
const sanitizeForBackupName = (str, maxLength = 25) => {
  if (!str) return '';
  return str
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, maxLength);
};

/**
 * Mirror of the web `generateBackupName` for the contexts this server emits
 * (change-type deletion/bulk actions). Unknown change actions fall through to
 * the same generic wording as the web implementation.
 */
const generateBackupName = (context, timestamp) => {
  const dateStr = timestamp.split('T')[0];

  if (context.type === 'change') {
    const target = context.target ? sanitizeForBackupName(context.target, 15) : '';
    const subject = context.subject ? sanitizeForBackupName(context.subject, 12) : '';

    switch (context.action) {
      case 'delete-subject':
        return `Before deleting subject ${target}`;
      case 'delete-chapter':
        return `Before deleting chapter ${target}${subject ? ` from ${subject}` : ''}`;
      case 'delete-study-session': {
        const deleteDate = context.date ? context.date : dateStr;
        return `Before deleting study session ${target} from ${deleteDate}${subject ? ` in ${subject}` : ''}`;
      }
      case 'delete-paper': {
        const paperInfo = context.paperInfo || {};
        const paperStr = `${paperInfo.session || 'XX'} ${paperInfo.year || 'XXXX'} Paper ${paperInfo.paperNumber || 'X'}`;
        return `Before deleting paper ${paperStr}${subject ? ` from ${subject}` : ''}`;
      }
      case 'dismiss-overdue':
        return `Before dismissing overdue revisions${subject ? ` for ${subject}` : ''}`;
      default:
        return `Before ${context.action}${target ? ` ${target}` : ''}${subject ? ` in ${subject}` : ''}`;
    }
  }

  return `Backup ${dateStr}`;
};

/**
 * Pure backup-document construction with the exact web schema.
 *
 * @param {{ subjects: Array, dismissedRevisions: Array|Set }} userData
 * @param {{ type?: string, action?: string, target?: string|null, description?: string,
 *   subject?: string, date?: string, paperInfo?: object }} context
 * @param {{ now?: Date }} [options] Injectable clock for deterministic tests.
 * @returns {{ id: string, document: object }}
 */
export const buildBackupDocument = (userData, context = {}, { now = new Date() } = {}) => {
  const timestamp = now.toISOString();
  const backupId = `backup_${now.getTime()}`;
  const backupName = generateBackupName(context, timestamp);
  const subjects = userData.subjects || [];

  return {
    id: backupId,
    document: {
      id: backupId,
      name: backupName,
      timestamp,
      backupType: context.type || 'manual',
      action: context.action || 'manual-backup',
      target: context.target || null,
      description: context.description || backupName,
      data: {
        subjects,
        dismissedRevisions: Array.from(userData.dismissedRevisions || []),
      },
      metadata: {
        subjectCount: subjects.length,
        totalChapters: subjects.reduce(
          (total, subject) => total + (subject.chapters?.length || 0),
          0
        ),
        totalStudySessions: subjects.reduce(
          (total, subject) => total + (subject.studySessions?.length || 0),
          0
        ),
      },
    },
  };
};

/**
 * Mirror of the web `buildCommandBackupContext`: describes which record a
 * destructive command is about to affect.
 *
 * @param {{ type: string }} command
 * @param {object} result Domain result of applying the command.
 * @param {string|undefined} subjectName Name of the affected subject pre-change.
 */
export const buildCommandBackupContext = (command, result, subjectName) => {
  const action = BACKUP_ACTIONS_BY_COMMAND[command.type];
  const context = { type: 'change', action, subject: subjectName };

  switch (command.type) {
    case 'subject.delete':
      return { ...context, target: result.subjectName };
    case 'chapter.delete':
      return { ...context, target: result.chapterName };
    case 'session.delete':
      return { ...context, target: result.chapterName, date: result.studyDate };
    case 'paper.delete':
      return {
        ...context,
        paperInfo: { session: result.session, year: result.year, paperNumber: result.paperNumber },
      };
    default:
      return context;
  }
};
