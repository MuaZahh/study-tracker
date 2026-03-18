import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '@/src/lib/supabase';
import { Subject, Chapter, PastPaper, StudySession, Revision } from '@/src/types/database';
import { todayLocal } from '@/src/lib/dates';
import * as db from './supabaseService';

// ── Types ────────────────────────────────────────────────────────────────────

interface ExportSubject extends Subject {
  chapters: Chapter[];
  pastPapers: ExportPastPaper[];
  studySessions: StudySession[];
}

interface ExportPastPaper {
  session: string;
  year: number;
  paperNumber: string;
  score: number;
  chapterIndices: number[]; // indices into the chapters array
}

interface ExportData {
  version: number;
  exportedAt: string;
  subjects: ExportSubject[];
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

export async function exportAllData(): Promise<void> {
  // 4 bulk calls instead of N*5 per-subject calls
  const [subjects, allChapters, allSessions] = await Promise.all([
    db.fetchSubjects(),
    db.fetchAllChapters(),
    db.fetchAllStudySessions(),
  ]);

  // Group by subject
  const chaptersBySubject = new Map<string, Chapter[]>();
  const sessionsBySubject = new Map<string, StudySession[]>();
  for (const c of allChapters) {
    const list = chaptersBySubject.get(c.subject_id) ?? [];
    list.push(c);
    chaptersBySubject.set(c.subject_id, list);
  }
  for (const s of allSessions) {
    const list = sessionsBySubject.get(s.subject_id) ?? [];
    list.push(s);
    sessionsBySubject.set(s.subject_id, list);
  }

  const exportSubjects: ExportSubject[] = [];

  for (const subject of subjects) {
    const chapters = chaptersBySubject.get(subject.id) ?? [];
    // Past papers need junctions+notes — still per-subject but only 3 calls each
    const pastPapers = await db.fetchPastPapers(subject.id);
    const studySessions = sessionsBySubject.get(subject.id) ?? [];

    // Convert past papers: store chapter references as indices
    const exportPapers: ExportPastPaper[] = pastPapers.map((paper) => ({
      session: paper.session,
      year: paper.year,
      paperNumber: paper.paperNumber,
      score: paper.score,
      chapterIndices: paper.difficultChapters
        .map((dc) => chapters.findIndex((ch) => ch.id === dc.id))
        .filter((i) => i !== -1),
    }));

    exportSubjects.push({
      ...subject,
      chapters,
      pastPapers: exportPapers,
      studySessions,
    });
  }

  const exportData: ExportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    subjects: exportSubjects,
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
}

// ── Sanitize & Validate ──────────────────────────────────────────────────────

const MAX_NAME_LENGTH = 100;
const MAX_SUBJECTS = 50;
const MAX_CHAPTERS_PER_SUBJECT = 200;
const MAX_PAPERS_PER_SUBJECT = 500;
const MAX_SESSIONS_PER_SUBJECT = 5000;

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
  if (d.version !== 1) return false;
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
  }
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

    // Import each subject with its children
    for (let si = 0; si < data.subjects.length; si++) {
      const exportSubject = data.subjects[si];

      // Create subject
      const newSubject = await retryInsert(() =>
        supabase
          .from('subjects')
          .insert({
            user_id: user.id,
            name: sanitizeString(exportSubject.name, 50),
            icon_name: sanitizeString(exportSubject.icon_name, 50),
            sort_order: si,
          })
          .select()
          .single()
          .then(({ data, error }) => {
            if (error) throw new Error(`Create subject "${exportSubject.name}": ${error.message} (${error.code})`);
            return data;
          })
      );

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

      // Create past papers with chapter links
      for (const paper of exportSubject.pastPapers) {
        const newPaper = await retryInsert(() =>
          supabase
            .from('past_papers')
            .insert({
              subject_id: newSubject.id,
              session: sanitizeString(paper.session, 30),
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
        const junctions = paper.chapterIndices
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
            })
            .then(({ error }) => {
              if (error) throw new Error(`Create session "${session.chapter_name}": ${error.message} (${error.code})`);
            })
        );

        // Small delay every 5 inserts to avoid rate limiting
        if (i > 0 && i % 5 === 0) await delay(200);
      }
    }

    // All inserts succeeded — now safe to remove the old subjects (cascade deletes their children)
    if (existingIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('subjects')
        .delete()
        .in('id', existingIds);
      if (deleteError) throw new Error(`Delete old subjects: ${deleteError.message} (${deleteError.code})`);
    }

    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Import failed:', msg);
    return { success: false, error: msg };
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
        const normalizedSession = session === 'ON' ? 'ON' : session === 'JN' ? 'JN' : 'MJ';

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
    console.error('Firestore import failed:', msg);
    return { success: false, error: msg };
  }
}
