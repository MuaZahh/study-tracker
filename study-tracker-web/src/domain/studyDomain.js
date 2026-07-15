// Pure study-tracker domain logic shared by the web app and the MCP server.
// No React, Firebase, or MCP imports are allowed here; every function is
// deterministic given its inputs and never reads the wall clock.

const REVISION_END_DATE = '2028-12-31';
const INITIAL_REVISION_OFFSETS = [3, 7, 14, 30];
const MAINTENANCE_INTERVAL_DAYS = 30;
const MAINTENANCE_CYCLE = 'Maintenance (30 days)';
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class StudyDomainError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'StudyDomainError';
    this.code = code;
    this.details = details;
    if (details.candidates) {
      this.candidates = details.candidates;
    }
  }
}

const invalid = (message, details) => new StudyDomainError('INVALID_ARGUMENT', message, details);

export const normalizeLevel = (level) => (level === 'A2' ? 'A2' : 'A1');

export const assertDateOnly = (value, field = 'date') => {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) {
    throw invalid(`${field} must be a YYYY-MM-DD string, got ${JSON.stringify(value)}`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw invalid(`${field} is not a real calendar date: ${value}`);
  }
  return value;
};

export const getDateInTimeZone = (now = new Date(), timeZone = 'Asia/Colombo') => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const get = (type) => parts.find(part => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};

export const addDaysToDateOnly = (date, days) => {
  assertDateOnly(date);
  if (!Number.isInteger(days)) {
    throw invalid(`days must be an integer, got ${JSON.stringify(days)}`);
  }
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

export const calculateRevisionDates = (studyDate, endDate = REVISION_END_DATE) => {
  assertDateOnly(studyDate, 'studyDate');
  assertDateOnly(endDate, 'endDate');

  const revisions = INITIAL_REVISION_OFFSETS.map((days, index) => ({
    id: `rev-${index}`,
    date: addDaysToDateOnly(studyDate, days),
    cycle: `Day ${days}`,
    completed: false
  }));

  let offset = MAINTENANCE_INTERVAL_DAYS;
  let index = INITIAL_REVISION_OFFSETS.length;
  for (;;) {
    offset += MAINTENANCE_INTERVAL_DAYS;
    const date = addDaysToDateOnly(studyDate, offset);
    if (date > endDate) break;
    revisions.push({ id: `rev-${index}`, date, cycle: MAINTENANCE_CYCLE, completed: false });
    index += 1;
  }

  return revisions;
};

const normalizeRevision = (revision) => ({ ...revision, completed: Boolean(revision.completed) });

const normalizeSession = (session) => ({
  ...session,
  revisions: (session.revisions ?? []).map(normalizeRevision),
  lastRevisionCompleted: session.lastRevisionCompleted ?? -1
});

const normalizeSubject = (subject) => ({
  ...subject,
  level: normalizeLevel(subject.level),
  chapters: (subject.chapters ?? []).map(chapter => ({
    ...chapter,
    topicalsCompleted: Boolean(chapter.topicalsCompleted)
  })),
  // Past papers are preserved verbatim: hardChapters may be a legacy free-form
  // string or a structured array whose chapterId types must never be coerced.
  pastPapers: (subject.pastPapers ?? []).map(paper => ({ ...paper })),
  studySessions: (subject.studySessions ?? []).map(normalizeSession)
});

export const normalizeStudyState = (raw) => ({
  subjects: (raw?.subjects ?? []).map(normalizeSubject),
  dismissedRevisions: [...(raw?.dismissedRevisions ?? [])],
  schemaVersion: raw?.schemaVersion ?? 1,
  dataVersion: raw?.dataVersion ?? 0,
  lastUpdatedBy: raw?.lastUpdatedBy ?? 'unknown'
});

const sameId = (a, b) => a === b || String(a) === String(b);

const normalizeName = (value) => String(value).trim().toLowerCase();

const resolveRecord = (records, idOrName, kind) => {
  if (idOrName === undefined || idOrName === null || String(idOrName).trim() === '') {
    throw invalid(`A ${kind} ID or exact name is required`);
  }

  const byId = records.find(record => sameId(record.id, idOrName));
  if (byId) return byId;

  const wanted = normalizeName(idOrName);
  const byName = records.filter(record => normalizeName(record.name) === wanted);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) {
    throw new StudyDomainError('AMBIGUOUS_MATCH', `More than one ${kind} is named "${String(idOrName).trim()}"`, {
      candidates: byName.map(record => ({ id: record.id, name: record.name }))
    });
  }

  throw new StudyDomainError('NOT_FOUND', `No ${kind} matches "${String(idOrName).trim()}"`, {
    candidates: records.map(record => ({ id: record.id, name: record.name }))
  });
};

export const resolveSubject = (state, idOrName) => resolveRecord(state.subjects, idOrName, 'subject');

export const resolveChapter = (subject, idOrName) => resolveRecord(subject.chapters, idOrName, 'chapter');

const resolveSession = (subject, sessionId) => {
  const session = (subject.studySessions ?? []).find(candidate => sameId(candidate.id, sessionId));
  if (!session) {
    throw new StudyDomainError('NOT_FOUND', `No study session with ID "${sessionId}" in ${subject.name}`, {
      candidates: (subject.studySessions ?? []).map(candidate => ({
        id: candidate.id,
        chapterName: candidate.chapterName,
        studyDate: candidate.studyDate
      }))
    });
  }
  return session;
};

const resolveRevisionIndex = (session, revisionId) => {
  const index = session.revisions.findIndex(revision => sameId(revision.id, revisionId));
  if (index === -1) {
    throw new StudyDomainError('NOT_FOUND', `No revision with ID "${revisionId}" in session ${session.id}`, {
      candidates: session.revisions.map(revision => ({ id: revision.id, date: revision.date, cycle: revision.cycle }))
    });
  }
  return index;
};

const dismissalMarker = (sessionId, revisionIndex) => `${sessionId}-${revisionIndex}`;

const markersForSession = (session) => session.revisions.map((revision, index) => dismissalMarker(session.id, index));

const withoutMarkers = (dismissedRevisions, markers) => {
  const doomed = new Set(markers);
  return dismissedRevisions.filter(marker => !doomed.has(marker));
};

export const getDueRevisions = (state, { today, subject } = {}) => {
  assertDateOnly(today, 'today');
  const subjects = subject === undefined ? state.subjects : [resolveSubject(state, subject)];
  const dismissed = new Set(state.dismissedRevisions);
  const due = [];

  subjects.forEach(candidate => {
    (candidate.studySessions ?? []).forEach(session => {
      session.revisions.forEach((revision, revisionIndex) => {
        if (!revision.completed && revision.date <= today) {
          due.push({
            subjectId: candidate.id,
            subjectName: candidate.name,
            sessionId: session.id,
            chapterName: session.chapterName,
            studyDate: session.studyDate,
            revisionId: revision.id,
            revisionIndex,
            cycle: revision.cycle,
            dueDate: revision.date,
            isOverdue: revision.date < today,
            dismissed: dismissed.has(dismissalMarker(session.id, revisionIndex))
          });
        }
      });
    });
  });

  return due.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
};

export const getTodaySummary = (state, { today, subject } = {}) => {
  const due = getDueRevisions(state, { today, subject });
  const subjects = subject === undefined ? state.subjects : [resolveSubject(state, subject)];

  const sessionsToday = subjects.flatMap(candidate =>
    (candidate.studySessions ?? [])
      .filter(session => session.studyDate === today)
      .map(session => ({
        subjectId: candidate.id,
        subjectName: candidate.name,
        sessionId: session.id,
        chapterName: session.chapterName,
        studyDate: session.studyDate
      }))
  );

  return {
    date: today,
    overdue: due.filter(revision => revision.isOverdue),
    dueToday: due.filter(revision => revision.dueDate === today),
    sessionsToday
  };
};

export const getCalendarEvents = (state, { startDate, endDate, subject } = {}) => {
  assertDateOnly(startDate, 'startDate');
  assertDateOnly(endDate, 'endDate');
  if (startDate > endDate) {
    throw invalid(`startDate ${startDate} must not be after endDate ${endDate}`);
  }

  const subjects = subject === undefined ? state.subjects : [resolveSubject(state, subject)];
  const events = [];

  subjects.forEach(candidate => {
    (candidate.studySessions ?? []).forEach(session => {
      if (session.studyDate >= startDate && session.studyDate <= endDate) {
        events.push({
          type: 'study',
          date: session.studyDate,
          subjectId: candidate.id,
          subjectName: candidate.name,
          sessionId: session.id,
          chapterName: session.chapterName
        });
      }
      session.revisions.forEach((revision, revisionIndex) => {
        if (revision.date >= startDate && revision.date <= endDate) {
          events.push({
            type: 'revision',
            date: revision.date,
            subjectId: candidate.id,
            subjectName: candidate.name,
            sessionId: session.id,
            chapterName: session.chapterName,
            revisionId: revision.id,
            revisionIndex,
            cycle: revision.cycle,
            completed: revision.completed
          });
        }
      });
    });
  });

  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? 0 : a.type === 'study' ? -1 : 1));
};

export const getSubjectProgress = (subject) => {
  if (subject.chapters.length === 0) return 0;
  const completed = subject.chapters.filter(chapter => chapter.topicalsCompleted).length;
  return Math.round((completed / subject.chapters.length) * 100);
};

export const getAverageScore = (subject) => {
  if (subject.pastPapers.length === 0) return 0;
  const total = subject.pastPapers.reduce((sum, paper) => sum + parseFloat(paper.score), 0);
  return Math.round(total / subject.pastPapers.length);
};

const replaceSubject = (state, subjectId, replacer) => ({
  ...state,
  subjects: state.subjects.map(subject => (sameId(subject.id, subjectId) ? replacer(subject) : subject))
});

const requireRecordId = (command) => {
  if (command.id === undefined || command.id === null || String(command.id).trim() === '') {
    throw invalid(`Command ${command.type} requires a caller-generated "id"`);
  }
  return command.id;
};

const requireBoolean = (value, field) => {
  if (typeof value !== 'boolean') {
    throw invalid(`${field} must be an explicit boolean, got ${JSON.stringify(value)}`);
  }
  return value;
};

const assertUniqueName = (records, name, kind) => {
  const wanted = normalizeName(name);
  const clash = records.find(record => normalizeName(record.name) === wanted);
  if (clash) {
    throw new StudyDomainError('ALREADY_EXISTS', `A ${kind} named "${String(name).trim()}" already exists`, {
      candidates: [{ id: clash.id, name: clash.name }]
    });
  }
};

const assertUniqueId = (records, id, kind) => {
  if (records.some(record => sameId(record.id, id))) {
    throw new StudyDomainError('ALREADY_EXISTS', `A ${kind} with ID "${id}" already exists`);
  }
};

const requireName = (value, field) => {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) {
    throw invalid(`${field} must be a non-empty string`);
  }
  return name;
};

const commandHandlers = {
  'subject.add': (state, command) => {
    const id = requireRecordId(command);
    const name = requireName(command.name, 'name');
    assertUniqueName(state.subjects, name, 'subject');
    assertUniqueId(state.subjects, id, 'subject');
    const subject = {
      id,
      name,
      level: normalizeLevel(command.level),
      chapters: [],
      pastPapers: [],
      studySessions: []
    };
    return {
      state: { ...state, subjects: [...state.subjects, subject] },
      result: { changed: true, subjectId: id, subjectName: name, level: subject.level }
    };
  },

  'subject.delete': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const markers = (subject.studySessions ?? []).flatMap(markersForSession);
    return {
      state: {
        ...state,
        subjects: state.subjects.filter(candidate => !sameId(candidate.id, subject.id)),
        dismissedRevisions: withoutMarkers(state.dismissedRevisions, markers)
      },
      result: { changed: true, subjectId: subject.id, subjectName: subject.name }
    };
  },

  'subject.setLevel': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    if (command.level !== 'A1' && command.level !== 'A2') {
      throw invalid(`level must be "A1" or "A2", got ${JSON.stringify(command.level)}`);
    }
    if (subject.level === command.level) {
      return { state, result: { changed: false, subjectId: subject.id, level: subject.level } };
    }
    return {
      state: replaceSubject(state, subject.id, current => ({ ...current, level: command.level })),
      result: { changed: true, subjectId: subject.id, subjectName: subject.name, level: command.level }
    };
  },

  'chapter.add': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const id = requireRecordId(command);
    const name = requireName(command.name, 'name');
    assertUniqueName(subject.chapters, name, 'chapter');
    assertUniqueId(subject.chapters, id, 'chapter');
    const chapter = { id, name, topicalsCompleted: false };
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        chapters: [...current.chapters, chapter]
      })),
      result: { changed: true, subjectId: subject.id, chapterId: id, chapterName: name }
    };
  },

  'chapter.delete': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const chapter = resolveChapter(subject, command.chapter);
    const relatedSessions = (subject.studySessions ?? []).filter(
      session => normalizeName(session.chapterName) === normalizeName(chapter.name)
    );

    if (relatedSessions.length > 0 && command.deleteRelatedSessions !== true) {
      throw new StudyDomainError(
        'CONFLICT',
        `Chapter "${chapter.name}" is referenced by ${relatedSessions.length} study session(s); pass deleteRelatedSessions=true to delete them too`,
        { relatedSessionIds: relatedSessions.map(session => session.id) }
      );
    }

    const doomedIds = new Set(relatedSessions.map(session => String(session.id)));
    const markers = relatedSessions.flatMap(markersForSession);
    return {
      state: {
        ...replaceSubject(state, subject.id, current => ({
          ...current,
          chapters: current.chapters.filter(candidate => !sameId(candidate.id, chapter.id)),
          studySessions: (current.studySessions ?? []).filter(session => !doomedIds.has(String(session.id)))
        })),
        dismissedRevisions: withoutMarkers(state.dismissedRevisions, markers)
      },
      result: {
        changed: true,
        subjectId: subject.id,
        chapterId: chapter.id,
        chapterName: chapter.name,
        deletedSessionIds: relatedSessions.map(session => session.id)
      }
    };
  },

  'chapter.setCompleted': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const chapter = resolveChapter(subject, command.chapter);
    const completed = requireBoolean(command.completed, 'completed');
    if (chapter.topicalsCompleted === completed) {
      return { state, result: { changed: false, subjectId: subject.id, chapterId: chapter.id, completed } };
    }
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        chapters: current.chapters.map(candidate =>
          sameId(candidate.id, chapter.id) ? { ...candidate, topicalsCompleted: completed } : candidate
        )
      })),
      result: { changed: true, subjectId: subject.id, chapterId: chapter.id, chapterName: chapter.name, completed }
    };
  },

  'chapter.reorder': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const requested = command.chapterIds;
    if (!Array.isArray(requested)) {
      throw invalid('chapterIds must be an array containing every current chapter ID exactly once');
    }
    const currentIds = subject.chapters.map(chapter => String(chapter.id));
    const requestedIds = requested.map(String);
    const sortedCurrent = [...currentIds].sort();
    const sortedRequested = [...requestedIds].sort();
    if (
      currentIds.length !== requestedIds.length ||
      sortedCurrent.some((value, index) => value !== sortedRequested[index])
    ) {
      throw invalid('chapterIds must contain every current chapter ID exactly once');
    }
    if (currentIds.every((value, index) => value === requestedIds[index])) {
      return { state, result: { changed: false, subjectId: subject.id } };
    }
    const byId = new Map(subject.chapters.map(chapter => [String(chapter.id), chapter]));
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        chapters: requestedIds.map(id => byId.get(id))
      })),
      result: { changed: true, subjectId: subject.id, chapterIds: requested }
    };
  },

  'session.add': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const chapter = resolveChapter(subject, command.chapter);
    const id = requireRecordId(command);
    assertUniqueId(subject.studySessions ?? [], id, 'study session');
    const studyDate = assertDateOnly(command.studyDate, 'studyDate');
    const session = {
      id,
      chapterName: chapter.name,
      studyDate,
      revisions: calculateRevisionDates(studyDate),
      lastRevisionCompleted: -1
    };
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        studySessions: [...(current.studySessions ?? []), session]
      })),
      result: {
        changed: true,
        subjectId: subject.id,
        sessionId: id,
        chapterName: chapter.name,
        studyDate,
        revisions: session.revisions.map(revision => ({ id: revision.id, date: revision.date, cycle: revision.cycle }))
      }
    };
  },

  'session.delete': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const session = resolveSession(subject, command.sessionId);
    return {
      state: {
        ...replaceSubject(state, subject.id, current => ({
          ...current,
          studySessions: (current.studySessions ?? []).filter(candidate => !sameId(candidate.id, session.id))
        })),
        dismissedRevisions: withoutMarkers(state.dismissedRevisions, markersForSession(session))
      },
      result: {
        changed: true,
        subjectId: subject.id,
        sessionId: session.id,
        chapterName: session.chapterName,
        studyDate: session.studyDate
      }
    };
  },

  'revision.setCompleted': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const session = resolveSession(subject, command.sessionId);
    const revisionIndex = resolveRevisionIndex(session, command.revisionId);
    const completed = requireBoolean(command.completed, 'completed');
    const revision = session.revisions[revisionIndex];

    if (revision.completed === completed) {
      return {
        state,
        result: { changed: false, subjectId: subject.id, sessionId: session.id, revisionId: revision.id, completed }
      };
    }

    const marker = dismissalMarker(session.id, revisionIndex);
    return {
      state: {
        ...replaceSubject(state, subject.id, current => ({
          ...current,
          studySessions: (current.studySessions ?? []).map(candidate =>
            sameId(candidate.id, session.id)
              ? {
                  ...candidate,
                  revisions: candidate.revisions.map((rev, index) =>
                    index === revisionIndex ? { ...rev, completed } : rev
                  ),
                  lastRevisionCompleted: revisionIndex
                }
              : candidate
          )
        })),
        dismissedRevisions: completed
          ? withoutMarkers(state.dismissedRevisions, [marker])
          : state.dismissedRevisions
      },
      result: {
        changed: true,
        subjectId: subject.id,
        sessionId: session.id,
        revisionId: revision.id,
        cycle: revision.cycle,
        dueDate: revision.date,
        completed
      }
    };
  },

  'revision.completeOverdue': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const today = assertDateOnly(command.today, 'today');
    const completedMarkers = [];
    let completedCount = 0;

    const nextSubject = {
      ...subject,
      studySessions: (subject.studySessions ?? []).map(session => ({
        ...session,
        revisions: session.revisions.map((revision, index) => {
          if (revision.date < today && !revision.completed) {
            completedCount += 1;
            completedMarkers.push(dismissalMarker(session.id, index));
            return { ...revision, completed: true };
          }
          return revision;
        })
      }))
    };

    if (completedCount === 0) {
      return { state, result: { changed: false, subjectId: subject.id, completedCount: 0 } };
    }

    return {
      state: {
        ...replaceSubject(state, subject.id, () => nextSubject),
        dismissedRevisions: withoutMarkers(state.dismissedRevisions, completedMarkers)
      },
      result: { changed: true, subjectId: subject.id, subjectName: subject.name, completedCount }
    };
  },

  'revision.dismissOverdue': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const today = assertDateOnly(command.today, 'today');
    const existing = new Set(state.dismissedRevisions);
    const added = [];

    (subject.studySessions ?? []).forEach(session => {
      session.revisions.forEach((revision, index) => {
        if (revision.date < today && !revision.completed) {
          const marker = dismissalMarker(session.id, index);
          if (!existing.has(marker)) {
            added.push(marker);
          }
        }
      });
    });

    if (added.length === 0) {
      return { state, result: { changed: false, subjectId: subject.id, dismissedCount: 0 } };
    }

    return {
      state: { ...state, dismissedRevisions: [...state.dismissedRevisions, ...added] },
      result: { changed: true, subjectId: subject.id, subjectName: subject.name, dismissedCount: added.length }
    };
  },

  'paper.add': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const id = requireRecordId(command);
    assertUniqueId(subject.pastPapers, id, 'past paper');
    const session = requireName(command.session, 'session');
    const year = command.year;
    if (!Number.isInteger(year)) {
      throw invalid(`year must be an integer, got ${JSON.stringify(year)}`);
    }
    if (command.paperNumber === undefined || command.paperNumber === null || String(command.paperNumber).trim() === '') {
      throw invalid('paperNumber is required');
    }
    const score = Number.parseFloat(command.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw invalid(`score must be a number between 0 and 100, got ${JSON.stringify(command.score)}`);
    }
    const hardChapters = (command.hardChapters ?? []).map(entry => ({
      // chapterId keeps its original string/number type; UUIDs must never be coerced.
      ...(entry.chapterId !== undefined ? { chapterId: entry.chapterId } : {}),
      chapterName: requireName(entry.chapterName, 'hardChapters[].chapterName'),
      questionNumbers: [...(entry.questionNumbers ?? [])]
    }));
    const paper = {
      id,
      session,
      year,
      paperNumber: command.paperNumber,
      score: command.score,
      hardChapters
    };
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        pastPapers: [...current.pastPapers, paper]
      })),
      result: { changed: true, subjectId: subject.id, paperId: id, session, year, paperNumber: command.paperNumber }
    };
  },

  'paper.delete': (state, command) => {
    const subject = resolveSubject(state, command.subject);
    const paper = (subject.pastPapers ?? []).find(candidate => sameId(candidate.id, command.paperId));
    if (!paper) {
      throw new StudyDomainError('NOT_FOUND', `No past paper with ID "${command.paperId}" in ${subject.name}`, {
        candidates: subject.pastPapers.map(candidate => ({
          id: candidate.id,
          session: candidate.session,
          year: candidate.year,
          paperNumber: candidate.paperNumber
        }))
      });
    }
    return {
      state: replaceSubject(state, subject.id, current => ({
        ...current,
        pastPapers: current.pastPapers.filter(candidate => !sameId(candidate.id, paper.id))
      })),
      result: {
        changed: true,
        subjectId: subject.id,
        paperId: paper.id,
        session: paper.session,
        year: paper.year,
        paperNumber: paper.paperNumber
      }
    };
  }
};

export const STUDY_COMMAND_TYPES = Object.freeze(Object.keys(commandHandlers));

export const applyStudyCommand = (state, command) => {
  if (!command || typeof command.type !== 'string') {
    throw invalid('A command with a string "type" is required');
  }
  const handler = commandHandlers[command.type];
  if (!handler) {
    throw invalid(`Unknown command type "${command.type}"`);
  }
  return handler(normalizeStudyState(state), command);
};
