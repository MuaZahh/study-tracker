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
  const subjects = await db.fetchSubjects();

  const exportSubjects: ExportSubject[] = [];

  for (const subject of subjects) {
    const chapters = await db.fetchChapters(subject.id);
    const pastPapers = await db.fetchPastPapers(subject.id);
    const studySessions = await db.fetchStudySessions(subject.id);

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
  const fileName = `study-tracker-backup-${todayLocal()}.json`;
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

export async function importData(jsonString: string): Promise<{ success: boolean; error?: string }> {
  let data: unknown;
  try {
    data = JSON.parse(jsonString);
  } catch {
    return { success: false, error: 'Invalid JSON file' };
  }

  if (!validateImportData(data)) {
    return { success: false, error: 'Invalid backup format. Make sure this is a Study Tracker export file.' };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Not authenticated' };

  try {
    // Delete all existing subjects (cascades to chapters, past_papers, study_sessions)
    const { error: deleteError } = await supabase.from('subjects').delete().eq('user_id', user.id);
    if (deleteError) throw new Error(`Delete subjects: ${deleteError.message} (${deleteError.code})`);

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

        await retryInsert(() =>
          supabase
            .from('study_sessions')
            .insert({
              subject_id: newSubject.id,
              chapter_id: newChapterId || chapterIdMap[0],
              chapter_name: sanitizeString(session.chapter_name, 50),
              study_date: sanitizeString(session.study_date, 10),
              revisions: Array.isArray(session.revisions) ? session.revisions : [],
            })
            .then(({ error }) => {
              if (error) throw new Error(`Create session "${session.chapter_name}": ${error.message} (${error.code})`);
            })
        );

        // Small delay every 5 inserts to avoid rate limiting
        if (i > 0 && i % 5 === 0) await delay(200);
      }
    }

    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Import failed:', msg);
    return { success: false, error: msg };
  }
}
