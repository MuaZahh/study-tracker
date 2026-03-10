/**
 * Import a Firestore backup JSON into the Supabase database.
 *
 * Usage: call `importBackup(backupJson)` where backupJson is the parsed
 * contents of the backup file.
 */
import { supabase } from '@/src/lib/supabase';

// ── Icon mapping for known subjects ──────────────────────────────────────────
const SUBJECT_ICON_MAP: Record<string, string> = {
  'Chemistry': 'FlaskConical',
  'Chemistry (Practical)': 'TestTube',
  'Math (P1)': 'Calculator',
  'Math (P2)': 'Pi',
  'Math (M1)': 'Sigma',
  'Physics': 'Atom',
  'Computer Science': 'Code',
  'Computer Science (Practical)': 'Terminal',
};

// ── Types for the backup JSON ────────────────────────────────────────────────
interface BackupRevision {
  id: string;
  date: string;
  cycle: string;
  completed: boolean;
}

interface BackupStudySession {
  id: number;
  chapterName: string;
  studyDate: string;
  lastRevisionCompleted: number;
  revisions: BackupRevision[];
}

interface BackupChapter {
  id: number;
  name: string;
  topicalsCompleted: boolean;
}

interface BackupPastPaper {
  id: number;
  score: string;
  session: string;
  hardChapters: string;
  year: number;
  paperNumber: string;
}

interface BackupSubject {
  id: number;
  name: string;
  chapters: BackupChapter[];
  studySessions: BackupStudySession[];
  pastPapers: BackupPastPaper[];
}

interface BackupData {
  id: string;
  data: {
    subjects: BackupSubject[];
    dismissedRevisions?: string[];
  };
  metadata?: {
    subjectCount: number;
    totalStudySessions: number;
    totalChapters: number;
  };
}

export type ImportProgress = {
  step: string;
  current: number;
  total: number;
};

/**
 * Import backup data into Supabase.
 * Returns a summary of what was imported.
 */
export async function importBackup(
  backup: BackupData,
  onProgress?: (p: ImportProgress) => void,
): Promise<{ subjects: number; chapters: number; sessions: number; papers: number }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const backupSubjects = backup.data.subjects;
  let totalChapters = 0;
  let totalSessions = 0;
  let totalPapers = 0;

  for (let si = 0; si < backupSubjects.length; si++) {
    const bs = backupSubjects[si];
    const iconName = SUBJECT_ICON_MAP[bs.name] ?? 'BookOpen';

    onProgress?.({ step: `Creating subject: ${bs.name}`, current: si + 1, total: backupSubjects.length });

    // ── 1. Create subject ──────────────────────────────────────────────────
    const { data: subject, error: subjectError } = await supabase
      .from('subjects')
      .insert({
        user_id: user.id,
        name: bs.name,
        icon_name: iconName,
        sort_order: si,
      })
      .select()
      .single();
    if (subjectError) {
      console.error(`[IMPORT] Failed to create subject "${bs.name}":`, subjectError);
      continue;
    }

    // ── 2. Create chapters (batch insert) ──────────────────────────────────
    const chapterNameToId = new Map<string, string>();

    if (bs.chapters.length > 0) {
      const chapterRows = bs.chapters.map((ch, idx) => ({
        subject_id: subject.id,
        name: ch.name,
        topicals_completed: ch.topicalsCompleted ?? false,
        sort_order: idx,
      }));

      const { data: chapters, error: chapterError } = await supabase
        .from('chapters')
        .insert(chapterRows)
        .select();
      if (chapterError) {
        console.error(`[IMPORT] Failed to create chapters for "${bs.name}":`, chapterError);
      } else if (chapters) {
        for (const ch of chapters) {
          chapterNameToId.set(ch.name, ch.id);
        }
        totalChapters += chapters.length;
      }
    }

    // ── 3. Create study sessions (preserving existing revisions) ───────────
    if (bs.studySessions.length > 0) {
      const sessionRows = bs.studySessions.map((ss) => {
        // Find the chapter ID by name; fall back to first chapter if not found
        const chapterId = chapterNameToId.get(ss.chapterName) ?? '';

        // Normalize revision cycle names to match the app's format
        const revisions = ss.revisions.map((r) => ({
          id: r.id,
          date: r.date,
          cycle: r.cycle.replace(' (30 days)', ''), // "Maintenance (30 days)" → "Maintenance"
          completed: r.completed,
        }));

        return {
          subject_id: subject.id,
          chapter_id: chapterId,
          chapter_name: ss.chapterName,
          study_date: ss.studyDate,
          revisions,
        };
      });

      // Insert in batches of 50 to avoid request size limits
      for (let i = 0; i < sessionRows.length; i += 50) {
        const batch = sessionRows.slice(i, i + 50);
        const { error: sessionError } = await supabase
          .from('study_sessions')
          .insert(batch);
        if (sessionError) {
          console.error(`[IMPORT] Failed to create study sessions for "${bs.name}" (batch ${i}):`, sessionError);
        } else {
          totalSessions += batch.length;
        }
      }
    }

    // ── 4. Create past papers ──────────────────────────────────────────────
    if (bs.pastPapers.length > 0) {
      for (const pp of bs.pastPapers) {
        // Normalize session: "JN" → "JN", "MJ" → "MJ", "ON" → "ON"
        const session = pp.session?.toUpperCase() === 'JN' ? 'JN'
          : pp.session?.toUpperCase() === 'ON' ? 'ON'
          : 'MJ';

        const { data: paper, error: paperError } = await supabase
          .from('past_papers')
          .insert({
            subject_id: subject.id,
            session,
            year: pp.year,
            paper_number: pp.paperNumber,
            score: parseInt(pp.score, 10) || 0,
          })
          .select()
          .single();
        if (paperError) {
          console.error(`[IMPORT] Failed to create past paper:`, paperError);
          continue;
        }

        // Link difficult chapters via junction table
        if (pp.hardChapters) {
          const chapterNames = pp.hardChapters.split(',').map((s) => s.trim()).filter(Boolean);
          const chapterIds = chapterNames
            .map((name) => chapterNameToId.get(name))
            .filter((id): id is string => !!id);

          if (chapterIds.length > 0) {
            const junctions = chapterIds.map((chapterId) => ({
              past_paper_id: paper.id,
              chapter_id: chapterId,
            }));
            const { error: juncError } = await supabase
              .from('past_paper_chapters')
              .insert(junctions);
            if (juncError) {
              console.error(`[IMPORT] Failed to link chapters to past paper:`, juncError);
            }
          }
        }

        totalPapers++;
      }
    }
  }

  return {
    subjects: backupSubjects.length,
    chapters: totalChapters,
    sessions: totalSessions,
    papers: totalPapers,
  };
}
