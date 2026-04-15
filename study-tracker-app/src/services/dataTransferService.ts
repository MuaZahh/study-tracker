import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '@/src/lib/supabase';
import { Subject, Chapter, Flashcard, PastPaper, PastPaperNote, StudySession, TimerSession, Revision } from '@/src/types/database';
import { todayLocal } from '@/src/lib/dates';
import * as db from './supabaseService';

// ── Types ────────────────────────────────────────────────────────────────────

interface ExportFlashcard {
  front: string;
  back: string;
  confidence: Flashcard['confidence'];
  times_studied: number;
  correct_count: number;
  wrong_count: number;
  last_studied_at: string | null;
  source?: 'manual' | 'ai' | 'import';
  distractors?: string[] | null;
  front_image_url?: string | null;
  back_image_url?: string | null;
  /** Index into the parent subject's chapters array — links to the owning chapter */
  chapterIndex: number;
}

interface ExportPastPaperNote {
  title: string;
  body: string;
}

interface ExportPastPaper {
  session: string;
  year: number;
  paperNumber: string;
  score: number;
  chapterIndices: number[]; // indices into the chapters array
  notes: ExportPastPaperNote[];
}

interface ExportTimerSession {
  subjectName: string; // resolved on import via subject name -> new id map
  name: string;
  duration_seconds: number;
  mode: TimerSession['mode'];
  started_at: string;
}

interface ExportChapter extends Omit<Chapter, 'id' | 'subject_id'> {
  confidence?: number; // 1-5 rating, if set
}

interface ExportSubject {
  name: string;
  icon_name: string;
  color_index?: number | null;
  custom_color?: string | null;
  sort_order: number;
  board_id?: string | null;
  tier_id?: string | null;
  curriculum_subject_id?: string | null;
  exam_date: string | null;
  chapters: ExportChapter[];
  pastPapers: ExportPastPaper[];
  studySessions: StudySession[];
  flashcards: ExportFlashcard[];
}

interface ExportData {
  version: number;
  exportedAt: string;
  subjects: ExportSubject[];
  timerSessions: ExportTimerSession[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function retryInsert<T>(
  fn: () => PromiseLike<T> | Promise<T>,
  retries = 3,
  delayMs = 500,
): Promise<T> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const isNetworkError =
        err instanceof Error && err.message.includes('Network request failed');
      if (!isNetworkError || attempt === retries - 1) throw err;
      await delay(delayMs * (attempt + 1));
    }
  }
  throw new Error('Retry failed');
}

// ── Export ────────────────────────────────────────────────────────────────────

export async function exportAllData(): Promise<{ success: boolean; error?: string }> {
  try {
  // Bulk calls instead of N per-subject calls
  const [subjects, allChapters, allSessions, allTimerSessions, allFlashcards, allConfidence] = await Promise.all([
    db.fetchSubjects(),
    db.fetchAllChapters(),
    db.fetchAllStudySessions(),
    db.fetchAllTimerSessions(),
    db.fetchAllFlashcards(),
    db.fetchAllChapterConfidence(),
  ]);

  // Group by subject
  const chaptersBySubject = new Map<string, Chapter[]>();
  const sessionsBySubject = new Map<string, StudySession[]>();
  const flashcardsBySubject = new Map<string, Flashcard[]>();
  for (const c of allChapters) {
    const list = chaptersBySubject.get(c.subject_id) ?? [];
    chaptersBySubject.set(c.subject_id, [...list, c]);
  }
  for (const s of allSessions) {
    const list = sessionsBySubject.get(s.subject_id) ?? [];
    sessionsBySubject.set(s.subject_id, [...list, s]);
  }
  for (const f of allFlashcards) {
    const list = flashcardsBySubject.get(f.subject_id) ?? [];
    flashcardsBySubject.set(f.subject_id, [...list, f]);
  }

  const exportSubjects: ExportSubject[] = [];

  for (const subject of subjects) {
    const chapters = chaptersBySubject.get(subject.id) ?? [];
    // Past papers need junctions+notes — still per-subject but only 3 calls each
    const pastPapers = await db.fetchPastPapers(subject.id);
    const studySessions = sessionsBySubject.get(subject.id) ?? [];
    const flashcards = flashcardsBySubject.get(subject.id) ?? [];

    // Convert past papers: store chapter references as indices + notes
    const exportPapers: ExportPastPaper[] = pastPapers.map((paper) => ({
      session: paper.session,
      year: paper.year,
      paperNumber: paper.paperNumber,
      score: paper.score,
      chapterIndices: paper.difficultChapters
        .map((dc) => chapters.findIndex((ch) => ch.id === dc.id))
        .filter((i) => i !== -1),
      notes: paper.notes.map((n) => ({ title: n.title, body: n.body })),
    }));

    // Convert chapters: strip id/subject_id, attach confidence
    const exportChapters: ExportChapter[] = chapters.map((ch) => {
      const conf = allConfidence.get(ch.id);
      return {
        name: ch.name,
        topicals_completed: ch.topicals_completed,
        sort_order: ch.sort_order,
        created_at: ch.created_at,
        updated_at: ch.updated_at,
        ...(conf !== undefined ? { confidence: conf } : {}),
      };
    });

    // Convert flashcards: store chapter reference as index
    const exportFlashcards: ExportFlashcard[] = flashcards.map((fc) => ({
      front: fc.front,
      back: fc.back,
      confidence: fc.confidence,
      times_studied: fc.times_studied,
      correct_count: fc.correct_count,
      wrong_count: fc.wrong_count,
      last_studied_at: fc.last_studied_at,
      source: fc.source,
      distractors: fc.distractors,
      front_image_url: fc.front_image_url ?? null,
      back_image_url: fc.back_image_url ?? null,
      chapterIndex: chapters.findIndex((ch) => ch.id === fc.chapter_id),
    }));

    exportSubjects.push({
      name: subject.name,
      icon_name: subject.icon_name,
      color_index: subject.color_index,
      custom_color: subject.custom_color,
      sort_order: subject.sort_order,
      board_id: subject.board_id,
      tier_id: subject.tier_id,
      curriculum_subject_id: subject.curriculum_subject_id,
      exam_date: subject.exam_date,
      chapters: exportChapters,
      pastPapers: exportPapers,
      studySessions,
      flashcards: exportFlashcards,
    });
  }

  // Timer sessions — store subject name for mapping on import
  const subjectNameById = new Map<string, string>();
  for (const s of subjects) subjectNameById.set(s.id, s.name);

  const exportTimerSessions: ExportTimerSession[] = allTimerSessions
    .filter((ts) => subjectNameById.has(ts.subject_id))
    .map((ts) => ({
      subjectName: subjectNameById.get(ts.subject_id)!,
      name: ts.name,
      duration_seconds: ts.duration_seconds,
      mode: ts.mode,
      started_at: ts.started_at,
    }));

  const exportData: ExportData = {
    version: 2,
    exportedAt: new Date().toISOString(),
    subjects: exportSubjects,
    timerSessions: exportTimerSessions,
  };

  const json = JSON.stringify(exportData, null, 2);
  const fileName = `recall-backup-${todayLocal()}.json`;
  const filePath = `${FileSystem.cacheDirectory}${fileName}`;

  await FileSystem.writeAsStringAsync(filePath, json, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  await Sharing.shareAsync(filePath, {
    mimeType: 'application/json',
    dialogTitle: 'Export Study Data',
    UTI: 'public.json',
  });

  await FileSystem.deleteAsync(filePath, { idempotent: true });

  return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (__DEV__) console.error('[dataTransferService] Export failed:', msg);
    return { success: false, error: 'Export failed. Please try again.' };
  }
}

// ── Sanitize & Validate ──────────────────────────────────────────────────────

const MAX_NAME_LENGTH = 100;
const MAX_SUBJECTS = 50;
const MAX_CHAPTERS_PER_SUBJECT = 200;
const MAX_PAPERS_PER_SUBJECT = 500;
const MAX_SESSIONS_PER_SUBJECT = 5000;
const MAX_FLASHCARDS_PER_SUBJECT = 10000;
const MAX_TIMER_SESSIONS = 10000;

const SUPABASE_STORAGE_BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/`;

/** Validate an image URL is from our Supabase storage bucket (public or signed). */
function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false;
  // Accept both public and signed URL formats
  return value.startsWith(`${SUPABASE_STORAGE_BASE}public/flashcard-images/`)
    || value.startsWith(`${SUPABASE_STORAGE_BASE}sign/flashcard-images/`);
}

/** Trim and truncate a string field to a safe length. */
function sanitizeString(value: unknown, maxLength = MAX_NAME_LENGTH): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

/** Validate and return a YYYY-MM-DD date string, or empty string if invalid. */
function sanitizeDate(value: unknown): string {
  const s = typeof value === 'string' ? value.trim().slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/** Sanitize a single revision object from untrusted input. */
function sanitizeRevision(r: unknown): { id: string; date: string; cycle: string; completed: boolean } | null {
  if (!r || typeof r !== 'object') return null;
  const rev = r as Record<string, unknown>;
  const id = typeof rev.id === 'string' ? rev.id.trim().slice(0, 40) : '';
  const date = typeof rev.date === 'string' ? rev.date.trim().slice(0, 10) : '';
  const cycle = typeof rev.cycle === 'string' ? rev.cycle.trim().slice(0, 30) : '';
  if (!id || !date) return null;
  return { id, date, cycle, completed: !!rev.completed };
}

function validateImportData(data: unknown): data is ExportData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.version !== 1 && d.version !== 2) return false;
  if (!Array.isArray(d.subjects)) return false;
  if (d.subjects.length > MAX_SUBJECTS) return false;
  for (const s of d.subjects) {
    if (!s || typeof s !== 'object') return false;
    const sub = s as Record<string, unknown>;
    if (typeof sub.name !== 'string' || sub.name.trim().length === 0) return false;
    if (!Array.isArray(sub.chapters)) return false;
    if ((sub.chapters as unknown[]).length > MAX_CHAPTERS_PER_SUBJECT) return false;
    if (Array.isArray(sub.pastPapers) && (sub.pastPapers as unknown[]).length > MAX_PAPERS_PER_SUBJECT) return false;
    if (Array.isArray(sub.studySessions) && (sub.studySessions as unknown[]).length > MAX_SESSIONS_PER_SUBJECT) return false;
    if (Array.isArray(sub.flashcards) && (sub.flashcards as unknown[]).length > MAX_FLASHCARDS_PER_SUBJECT) return false;
  }
  if (Array.isArray(d.timerSessions) && (d.timerSessions as unknown[]).length > MAX_TIMER_SESSIONS) return false;
  return true;
}

// ── Import ───────────────────────────────────────────────────────────────────

export async function pickAndReadFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const fileUri = result.assets[0].uri;

  const fileInfo = await FileSystem.getInfoAsync(fileUri);
  if (fileInfo.exists && fileInfo.size && fileInfo.size > 10 * 1024 * 1024) {
    throw new Error('Import file is too large (max 10MB).');
  }

  const content = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return content;
}

function isFirestoreBackup(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return d.data != null && typeof d.data === 'object'
    && Array.isArray((d.data as Record<string, unknown>).subjects)
    && d.version === undefined;
}

export async function importData(jsonString: string): Promise<{ success: boolean; error?: string }> {
  let data: unknown;
  try {
    data = JSON.parse(jsonString);
  } catch {
    return { success: false, error: 'Invalid JSON file' };
  }

  // Handle Firestore backup format (from old web app)
  if (isFirestoreBackup(data)) {
    return importFirestoreBackup(data as Record<string, unknown>);
  }

  if (!validateImportData(data)) {
    return { success: false, error: 'Invalid backup format. Make sure this is a Recall export file.' };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Not authenticated' };

  try {
    // Fetch existing subject IDs before modifying anything — used for safe cleanup after inserts succeed
    const { data: existingSubjects } = await supabase
      .from('subjects')
      .select('id')
      .eq('user_id', user.id);
    const existingIds = existingSubjects?.map((s) => s.id) ?? [];

    // Also fetch existing timer session IDs for cleanup
    const { data: existingTimers } = await supabase
      .from('study_timer_sessions')
      .select('id');
    const existingTimerIds = existingTimers?.map((t) => t.id) ?? [];

    // Map from old subject_id -> new subject_id (for timer session mapping)
    const subjectIdMap = new Map<string, string>();

    // Import each subject with its children
    for (let si = 0; si < data.subjects.length; si++) {
      const exportSubject = data.subjects[si];

      // Create subject with all fields
      const newSubject = await retryInsert(() =>
        supabase
          .from('subjects')
          .insert({
            user_id: user.id,
            name: sanitizeString(exportSubject.name, 50),
            icon_name: sanitizeString(exportSubject.icon_name, 50),
            color_index: typeof exportSubject.color_index === 'number' ? exportSubject.color_index : null,
            custom_color: typeof exportSubject.custom_color === 'string' ? exportSubject.custom_color : null,
            sort_order: si,
            board_id: typeof exportSubject.board_id === 'string' ? exportSubject.board_id : null,
            tier_id: typeof exportSubject.tier_id === 'string' ? exportSubject.tier_id : null,
            curriculum_subject_id: typeof exportSubject.curriculum_subject_id === 'string' ? exportSubject.curriculum_subject_id : null,
            exam_date: typeof exportSubject.exam_date === 'string' ? exportSubject.exam_date : null,
          })
          .select()
          .single()
          .then(({ data, error }) => {
            if (error) throw new Error(`Create subject "${exportSubject.name}": ${error.message} (${error.code})`);
            return data;
          })
      );

      // Store mapping for v1 format (which used real subject ids) — also store by name for v2 timer sessions
      const rawSubject = exportSubject as unknown as Record<string, unknown>;
      if (typeof rawSubject.id === 'string') {
        subjectIdMap.set(rawSubject.id, newSubject.id);
      }
      // Also map by subject name for timer session resolution
      subjectIdMap.set(`name:${exportSubject.name}`, newSubject.id);

      // Batch-insert all chapters at once
      const chapterRows = exportSubject.chapters.map((ch, ci) => ({
        subject_id: newSubject.id,
        name: sanitizeString(ch.name, 50),
        topicals_completed: !!ch.topicals_completed,
        sort_order: ci,
      }));

      let chapterIdMap: string[] = [];
      if (chapterRows.length > 0) {
        const newChapters = await retryInsert(() =>
          supabase
            .from('chapters')
            .insert(chapterRows)
            .select('id')
            .then(({ data, error }) => {
              if (error) throw new Error(`Create chapters for "${exportSubject.name}": ${error.message} (${error.code})`);
              return data;
            })
        );
        chapterIdMap = (newChapters || []).map((c) => c.id);
      }

      // Upsert chapter confidence ratings
      const confidenceRows: { user_id: string; chapter_id: string; confidence: number }[] = [];
      for (let ci = 0; ci < exportSubject.chapters.length; ci++) {
        const ch = exportSubject.chapters[ci] as ExportChapter;
        if (ch.confidence != null && ch.confidence >= 1 && ch.confidence <= 5 && ci < chapterIdMap.length) {
          confidenceRows.push({ user_id: user.id, chapter_id: chapterIdMap[ci], confidence: ch.confidence });
        }
      }
      if (confidenceRows.length > 0) {
        await retryInsert(() =>
          supabase
            .from('chapter_confidence')
            .upsert(confidenceRows, { onConflict: 'user_id,chapter_id' })
            .then(({ error }) => {
              if (error) throw new Error(`Upsert chapter confidence: ${error.message} (${error.code})`);
            })
        );
      }

      // Create past papers with chapter links and notes
      const papers: ExportPastPaper[] = Array.isArray(exportSubject.pastPapers) ? exportSubject.pastPapers : [];
      for (const paper of papers) {
        const rawSession = sanitizeString(paper.session, 30).toUpperCase();
        const validSession = rawSession === 'ON' ? 'ON' : rawSession === 'JAN' ? 'JAN' : rawSession === 'FM' ? 'FM' : rawSession === 'MJ' ? 'MJ' : rawSession === 'JN' ? 'JAN' : null;
        if (!validSession) continue; // skip papers with invalid session values
        const newPaper = await retryInsert(() =>
          supabase
            .from('past_papers')
            .insert({
              subject_id: newSubject.id,
              session: validSession,
              year: Number(paper.year) || 0,
              paper_number: sanitizeString(paper.paperNumber, 10),
              score: Number(paper.score) || 0,
            })
            .select()
            .single()
            .then(({ data, error }) => {
              if (error) throw new Error(`Create past paper: ${error.message} (${error.code})`);
              return data;
            })
        );

        // Link difficult chapters
        const junctions = (paper.chapterIndices ?? [])
          .filter((idx) => idx >= 0 && idx < chapterIdMap.length)
          .map((idx) => ({
            past_paper_id: newPaper.id,
            chapter_id: chapterIdMap[idx],
          }));
        if (junctions.length > 0) {
          await retryInsert(() =>
            supabase
              .from('past_paper_chapters')
              .insert(junctions)
              .then(({ error }) => {
                if (error) throw new Error(`Link chapters to paper: ${error.message} (${error.code})`);
              })
          );
        }

        // Insert past paper notes
        const notes: ExportPastPaperNote[] = Array.isArray(paper.notes) ? paper.notes : [];
        for (const note of notes) {
          const title = sanitizeString(note.title, 200);
          const body = sanitizeString(note.body, 5000);
          if (!title && !body) continue;
          await retryInsert(() =>
            supabase
              .from('past_paper_notes')
              .insert({ past_paper_id: newPaper.id, title, body })
              .then(({ error }) => {
                if (error) throw new Error(`Create past paper note: ${error.message} (${error.code})`);
              })
          );
        }
      }

      // Insert study sessions one at a time with delay to avoid rate limits
      for (let i = 0; i < exportSubject.studySessions.length; i++) {
        // Skip sessions if no chapters were imported (chapter_id is required)
        if (chapterIdMap.length === 0) continue;

        const session = exportSubject.studySessions[i];
        const chapterIdx = exportSubject.chapters.findIndex(
          (ch) => ch.name === session.chapter_name
        );
        const newChapterId = chapterIdx >= 0 ? chapterIdMap[chapterIdx] : chapterIdMap[0];

        const studyDate = sanitizeDate(session.study_date);
        if (!studyDate) {
          if (i > 0 && i % 5 === 0) await delay(200);
          continue;
        }

        await retryInsert(() =>
          supabase
            .from('study_sessions')
            .insert({
              subject_id: newSubject.id,
              chapter_id: newChapterId || chapterIdMap[0],
              chapter_name: sanitizeString(session.chapter_name, 50),
              study_date: studyDate,
              revisions: Array.isArray(session.revisions)
                ? session.revisions.map(sanitizeRevision).filter((r): r is NonNullable<typeof r> => r !== null)
                : [],
              purged_completed_count: typeof session.purgedCompletedCount === 'number' ? session.purgedCompletedCount : 0,
            })
            .then(({ error }) => {
              if (error) throw new Error(`Create session "${session.chapter_name}": ${error.message} (${error.code})`);
            })
        );

        // Small delay every 5 inserts to avoid rate limiting
        if (i > 0 && i % 5 === 0) await delay(200);
      }

      // Insert flashcards in batches
      const flashcards: ExportFlashcard[] = Array.isArray(exportSubject.flashcards) ? exportSubject.flashcards : [];
      if (flashcards.length > 0 && chapterIdMap.length > 0) {
        const flashcardRows = flashcards.map((fc) => {
          const chIdx = typeof fc.chapterIndex === 'number' && fc.chapterIndex >= 0 && fc.chapterIndex < chapterIdMap.length
            ? fc.chapterIndex
            : 0;
          return {
            chapter_id: chapterIdMap[chIdx],
            subject_id: newSubject.id,
            front: sanitizeString(fc.front, 2000),
            back: sanitizeString(fc.back, 5000),
            confidence: [0, 1, 2].includes(fc.confidence) ? fc.confidence : 0,
            times_studied: typeof fc.times_studied === 'number' ? fc.times_studied : 0,
            correct_count: typeof fc.correct_count === 'number' ? fc.correct_count : 0,
            wrong_count: typeof fc.wrong_count === 'number' ? fc.wrong_count : 0,
            last_studied_at: typeof fc.last_studied_at === 'string' ? fc.last_studied_at : null,
            source: fc.source === 'ai' || fc.source === 'manual' ? fc.source : 'import',
            distractors: Array.isArray(fc.distractors) ? fc.distractors : null,
            front_image_url: isValidImageUrl(fc.front_image_url) ? fc.front_image_url : null,
            back_image_url: isValidImageUrl(fc.back_image_url) ? fc.back_image_url : null,
          };
        });

        // Batch insert in chunks of 100
        for (let i = 0; i < flashcardRows.length; i += 100) {
          const batch = flashcardRows.slice(i, i + 100);
          await retryInsert(() =>
            supabase
              .from('flashcards')
              .insert(batch)
              .then(({ error }) => {
                if (error) throw new Error(`Create flashcards for "${exportSubject.name}": ${error.message} (${error.code})`);
              })
          );
          if (i + 100 < flashcardRows.length) await delay(200);
        }
      }
    }

    // Import timer sessions — resolve subject by name
    const timerSessions: ExportTimerSession[] = Array.isArray(data.timerSessions) ? data.timerSessions : [];
    for (let i = 0; i < timerSessions.length; i++) {
      const ts = timerSessions[i];
      const subjectName = typeof ts.subjectName === 'string' ? ts.subjectName : '';
      const newSubjectId = subjectIdMap.get(`name:${subjectName}`);
      if (!newSubjectId) continue; // skip if subject wasn't imported

      await retryInsert(() =>
        supabase
          .from('study_timer_sessions')
          .insert({
            subject_id: newSubjectId,
            name: sanitizeString(ts.name, 100),
            duration_seconds: typeof ts.duration_seconds === 'number' ? ts.duration_seconds : 0,
            mode: ts.mode === 'countdown' ? 'countdown' : 'stopwatch',
            started_at: typeof ts.started_at === 'string' ? ts.started_at : new Date().toISOString(),
          })
          .then(({ error }) => {
            if (error) throw new Error(`Create timer session: ${error.message} (${error.code})`);
          })
      );

      if (i > 0 && i % 5 === 0) await delay(200);
    }

    // All inserts succeeded — now safe to remove the old subjects (cascade deletes their children)
    if (existingIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('subjects')
        .delete()
        .in('id', existingIds);
      if (deleteError) throw new Error(`Delete old subjects: ${deleteError.message} (${deleteError.code})`);
    }

    // Delete old timer sessions
    if (existingTimerIds.length > 0) {
      const { error: deleteTimerError } = await supabase
        .from('study_timer_sessions')
        .delete()
        .in('id', existingTimerIds);
      if (deleteTimerError) throw new Error(`Delete old timer sessions: ${deleteTimerError.message} (${deleteTimerError.code})`);
    }

    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (__DEV__) console.error('[dataTransferService] Import failed:', msg);
    return { success: false, error: 'Import failed. Please check the file and try again.' };
  }
}

// ── Firestore Backup Import ──────────────────────────────────────────────────

const FIRESTORE_ICON_MAP: Record<string, string> = {
  'Chemistry': 'FlaskConical',
  'Chemistry (Practical)': 'TestTube',
  'Math (P1)': 'Calculator',
  'Math (P2)': 'Pi',
  'Math (M1)': 'Sigma',
  'Physics': 'Atom',
  'Computer Science': 'Code',
  'Computer Science (Practical)': 'Terminal',
};

async function importFirestoreBackup(raw: Record<string, unknown>): Promise<{ success: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Not authenticated' };

  const backupData = raw.data as { subjects: any[] };
  if (!Array.isArray(backupData.subjects) || backupData.subjects.length === 0) {
    return { success: false, error: 'No subjects found in backup' };
  }

  if (backupData.subjects.length > MAX_SUBJECTS) {
    return { success: false, error: `Backup contains too many subjects (max ${MAX_SUBJECTS}).` };
  }

  try {
    // Fetch existing subject IDs before modifying anything — used for safe cleanup after inserts succeed
    const { data: existingSubjects } = await supabase
      .from('subjects')
      .select('id')
      .eq('user_id', user.id);
    const existingIds = existingSubjects?.map((s) => s.id) ?? [];

    for (let si = 0; si < backupData.subjects.length; si++) {
      const bs = backupData.subjects[si];
      const subjectName = String(bs.name || '').trim();
      if (!subjectName) continue;

      const iconName = FIRESTORE_ICON_MAP[subjectName] ?? 'BookOpen';

      // Create subject
      const newSubject = await retryInsert(() =>
        supabase
          .from('subjects')
          .insert({ user_id: user.id, name: subjectName, icon_name: iconName, sort_order: si })
          .select()
          .single()
          .then(({ data, error }) => {
            if (error) throw new Error(`Create subject "${subjectName}": ${error.message}`);
            return data;
          })
      );

      // Create chapters
      const chapters: any[] = Array.isArray(bs.chapters) ? bs.chapters : [];
      const chapterNameToId = new Map<string, string>();

      if (chapters.length > 0) {
        const chapterRows = chapters.map((ch: any, idx: number) => ({
          subject_id: newSubject.id,
          name: sanitizeString(ch.name, 100),
          topicals_completed: !!ch.topicalsCompleted,
          sort_order: idx,
        }));

        const newChapters = await retryInsert(() =>
          supabase
            .from('chapters')
            .insert(chapterRows)
            .select('id, name')
            .then(({ data, error }) => {
              if (error) throw new Error(`Create chapters for "${subjectName}": ${error.message}`);
              return data;
            })
        );

        if (newChapters) {
          for (const ch of newChapters) {
            chapterNameToId.set(ch.name, ch.id);
          }
        }
      }

      // Create study sessions (preserving existing revisions + completed status)
      const sessions: any[] = Array.isArray(bs.studySessions) ? bs.studySessions : [];
      for (let i = 0; i < sessions.length; i++) {
        const ss = sessions[i];
        const chapterName = String(ss.chapterName || '').trim();
        const chapterId = chapterNameToId.get(chapterName) || '';
        if (!chapterId) continue; // skip if chapter wasn't found

        const firestoreStudyDate = sanitizeDate(ss.studyDate);
        if (!firestoreStudyDate) {
          if (i > 0 && i % 5 === 0) await delay(200);
          continue;
        }

        const revisions = Array.isArray(ss.revisions)
          ? (ss.revisions as unknown[])
              .map((r: unknown) => {
                const sanitized = sanitizeRevision(r);
                if (!sanitized) return null;
                // Strip Firestore-specific cycle suffix if present
                return { ...sanitized, cycle: sanitized.cycle.replace(' (30 days)', '') };
              })
              .filter((r): r is { id: string; date: string; cycle: string; completed: boolean } => r !== null)
          : [];

        await retryInsert(() =>
          supabase
            .from('study_sessions')
            .insert({
              subject_id: newSubject.id,
              chapter_id: chapterId,
              chapter_name: chapterName,
              study_date: firestoreStudyDate,
              revisions,
            })
            .then(({ error }) => {
              if (error) throw new Error(`Create session "${chapterName}": ${error.message}`);
            })
        );

        if (i > 0 && i % 5 === 0) await delay(200);
      }

      // Create past papers
      const papers: any[] = Array.isArray(bs.pastPapers) ? bs.pastPapers : [];
      for (const pp of papers) {
        const session = String(pp.session || '').toUpperCase();
        const normalizedSession = session === 'ON' ? 'ON' : session === 'JAN' ? 'JAN' : session === 'FM' ? 'FM' : session === 'JN' ? 'JAN' : 'MJ';

        const newPaper = await retryInsert(() =>
          supabase
            .from('past_papers')
            .insert({
              subject_id: newSubject.id,
              session: normalizedSession,
              year: Number(pp.year) || 0,
              paper_number: sanitizeString(pp.paperNumber, 30),
              score: parseInt(String(pp.score), 10) || 0,
            })
            .select()
            .single()
            .then(({ data, error }) => {
              if (error) throw new Error(`Create past paper: ${error.message}`);
              return data;
            })
        );

        // Link difficult chapters
        if (pp.hardChapters) {
          const chapterNames = String(pp.hardChapters).split(',').map((s: string) => s.trim()).filter(Boolean);
          const junctions = chapterNames
            .map((name: string) => chapterNameToId.get(name))
            .filter((id): id is string => !!id)
            .map((chapterId) => ({ past_paper_id: newPaper.id, chapter_id: chapterId }));

          if (junctions.length > 0) {
            await retryInsert(() =>
              supabase
                .from('past_paper_chapters')
                .insert(junctions)
                .then(({ error }) => {
                  if (error) throw new Error(`Link chapters to paper: ${error.message}`);
                })
            );
          }
        }
      }
    }

    // All inserts succeeded — now safe to remove the old subjects (cascade deletes their children)
    if (existingIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('subjects')
        .delete()
        .in('id', existingIds);
      if (deleteError) throw new Error(`Delete old subjects: ${deleteError.message}`);
    }

    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (__DEV__) console.error('[dataTransferService] Firestore import failed:', msg);
    return { success: false, error: 'Import failed. Please check the file and try again.' };
  }
}
