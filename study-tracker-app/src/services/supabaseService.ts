import { supabase } from '@/src/lib/supabase';
import { Subject, Chapter, PastPaper, PastPaperNote, Profile, StudySession, Revision, TimerSession } from '@/src/types/database';
import { ThemeMode } from '@/src/constants/theme';
import { formatLocalDate } from '@/src/lib/dates';

// ── Auth ────────────────────────────────────────────────────────────────────

export async function signUp(email: string, password: string, fullName: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw error;
  return data;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function updateProfile(fullName: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq('id', user.id);
  if (error) throw error;

  // Also update auth metadata so it's available on the user object
  await supabase.auth.updateUser({ data: { full_name: fullName } });
}

export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_user');
  if (error) throw error;
}

export async function fetchProfile(): Promise<Profile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();
  if (error) throw error;
  return data;
}

// ── Onboarding ─────────────────────────────────────────────────────────────

export interface OnboardingSubjectPayload {
  boardId: string;
  tierId: string;
  subjectId: string;
  subjectName: string;
  syllabusYear?: string;
  chapters: string[];
}

export async function completeOnboarding(
  subjects: OnboardingSubjectPayload[],
  timezoneOffset: string
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // 1. Create each subject and its chapters
  for (let i = 0; i < subjects.length; i++) {
    const s = subjects[i];
    // Use a generic book icon; users can customise later
    const { data: newSubject, error: subErr } = await supabase
      .from('subjects')
      .insert({
        user_id: user.id,
        name: s.subjectName,
        icon_name: 'BookOpen',
        sort_order: i,
        board_id: s.boardId,
        tier_id: s.tierId,
        curriculum_subject_id: s.subjectId,
        ...(s.syllabusYear ? { syllabus_year: s.syllabusYear } : {}),
      })
      .select()
      .single();
    if (subErr) throw subErr;

    // Bulk-insert chapters for this subject
    if (s.chapters.length > 0) {
      const chapterRows = s.chapters.map((ch, idx) => ({
        subject_id: newSubject.id,
        name: ch,
        sort_order: idx,
      }));
      const { error: chErr } = await supabase
        .from('chapters')
        .insert(chapterRows);
      if (chErr) throw chErr;
    }
  }

  // 2. Mark user as onboarded and save timezone
  const { error: profileErr } = await supabase
    .from('profiles')
    .update({
      onboarded: true,
      timezone_offset: timezoneOffset,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);
  if (profileErr) throw profileErr;
}

export async function applySubjectChanges(
  toAdd: OnboardingSubjectPayload[],
  toRemoveIds: string[]
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Delete removed subjects (cascade handles chapters, sessions, papers)
  for (const id of toRemoveIds) {
    const { error } = await supabase.from('subjects').delete().eq('id', id);
    if (error) throw error;
  }

  // Get current max sort_order for new subjects
  const existing = await fetchSubjects();
  let nextOrder = existing.length;

  // Add new subjects with chapters
  for (const s of toAdd) {
    const { data: newSubject, error: subErr } = await supabase
      .from('subjects')
      .insert({
        user_id: user.id,
        name: s.subjectName,
        icon_name: 'BookOpen',
        sort_order: nextOrder++,
        board_id: s.boardId,
        tier_id: s.tierId,
        curriculum_subject_id: s.subjectId,
        ...(s.syllabusYear ? { syllabus_year: s.syllabusYear } : {}),
      })
      .select()
      .single();
    if (subErr) throw subErr;

    if (s.chapters.length > 0) {
      const chapterRows = s.chapters.map((ch, idx) => ({
        subject_id: newSubject.id,
        name: ch,
        sort_order: idx,
      }));
      const { error: chErr } = await supabase.from('chapters').insert(chapterRows);
      if (chErr) throw chErr;
    }
  }
}

export async function backfillCurriculumMetadata(subjects: Subject[]): Promise<boolean> {
  const { CURRICULUMS } = await import('@/src/data/onboarding/curriculums');
  let updated = false;

  for (const subject of subjects) {
    if (subject.curriculum_subject_id) continue; // already tagged

    // Search curriculum JSON for a name match
    for (const board of CURRICULUMS) {
      let found = false;
      for (const tier of board.tiers) {
        const match = tier.subjects.find(s => s.name === subject.name);
        if (match) {
          await supabase
            .from('subjects')
            .update({
              board_id: board.id,
              tier_id: tier.id,
              curriculum_subject_id: match.id,
            })
            .eq('id', subject.id);
          updated = true;
          found = true;
          break;
        }
      }
      if (found) break;
    }
  }

  return updated;
}

// ── Theme ──────────────────────────────────────────────────────────────────

export async function fetchUserTheme(): Promise<ThemeMode> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 'light';

  const { data, error } = await supabase
    .from('profiles')
    .select('theme')
    .eq('id', user.id)
    .single();
  if (error || !data?.theme) return 'light';
  return data.theme as ThemeMode;
}

export async function updateUserTheme(theme: ThemeMode): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase
    .from('profiles')
    .update({ theme })
    .eq('id', user.id);
  if (error) console.error('Failed to save theme:', error);
}

// ── Subjects ────────────────────────────────────────────────────────────────

export async function fetchSubjects(): Promise<Subject[]> {
  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createSubject(name: string, iconName: string): Promise<Subject> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Get next sort order
  const subjects = await fetchSubjects();
  const nextOrder = subjects.length;

  const { data, error } = await supabase
    .from('subjects')
    .insert({ user_id: user.id, name, icon_name: iconName, sort_order: nextOrder })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSubject(id: string, updates: Partial<Pick<Subject, 'name' | 'icon_name' | 'sort_order'>>): Promise<Subject> {
  const { data, error } = await supabase
    .from('subjects')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteSubject(id: string) {
  const { error } = await supabase.from('subjects').delete().eq('id', id);
  if (error) throw error;
}

// ── Chapters ────────────────────────────────────────────────────────────────

export async function fetchChapters(subjectId: string): Promise<Chapter[]> {
  const { data, error } = await supabase
    .from('chapters')
    .select('*')
    .eq('subject_id', subjectId)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createChapter(subjectId: string, name: string): Promise<Chapter> {
  const chapters = await fetchChapters(subjectId);
  const nextOrder = chapters.length;

  const { data, error } = await supabase
    .from('chapters')
    .insert({ subject_id: subjectId, name, sort_order: nextOrder })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateChapter(id: string, updates: Partial<Pick<Chapter, 'name' | 'topicals_completed' | 'sort_order'>>): Promise<Chapter> {
  const { data, error } = await supabase
    .from('chapters')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteChapter(id: string) {
  const { error } = await supabase.from('chapters').delete().eq('id', id);
  if (error) throw error;
}

// ── Past Papers ─────────────────────────────────────────────────────────────

export async function fetchPastPapers(subjectId: string): Promise<PastPaper[]> {
  // Fetch papers
  const { data: papers, error: papersError } = await supabase
    .from('past_papers')
    .select('*')
    .eq('subject_id', subjectId)
    .order('year', { ascending: false });
  if (papersError) throw papersError;
  if (!papers || papers.length === 0) return [];

  // Fetch junction rows with chapter data for all papers in one query
  const paperIds = papers.map((p) => p.id);
  const { data: junctions, error: juncError } = await supabase
    .from('past_paper_chapters')
    .select('past_paper_id, chapter_id, chapters(*)')
    .in('past_paper_id', paperIds);
  if (juncError) throw juncError;

  // Group chapters by paper ID
  const chaptersByPaper = new Map<string, Chapter[]>();
  for (const j of junctions ?? []) {
    const list = chaptersByPaper.get(j.past_paper_id) ?? [];
    if (j.chapters) list.push(j.chapters as unknown as Chapter);
    chaptersByPaper.set(j.past_paper_id, list);
  }

  // Fetch notes for all papers in one query
  const { data: notes, error: notesError } = await supabase
    .from('past_paper_notes')
    .select('*')
    .in('past_paper_id', paperIds);
  if (notesError) throw notesError;

  const notesByPaper = new Map<string, PastPaperNote[]>();
  for (const n of notes ?? []) {
    const list = notesByPaper.get(n.past_paper_id) ?? [];
    list.push({
      id: n.id,
      past_paper_id: n.past_paper_id,
      title: n.title,
      body: n.body,
      created_at: n.created_at,
      updated_at: n.updated_at,
    });
    notesByPaper.set(n.past_paper_id, list);
  }

  // Map to PastPaper type
  return papers.map((p) => ({
    id: p.id,
    subject_id: p.subject_id,
    session: p.session as PastPaper['session'],
    year: p.year,
    paperNumber: p.paper_number,
    score: p.score,
    difficultChapters: chaptersByPaper.get(p.id) ?? [],
    notes: notesByPaper.get(p.id) ?? [],
    created_at: p.created_at,
  }));
}

export async function createPastPaper(
  subjectId: string,
  data: { session: string; year: number; paperNumber: string; score: number },
  chapterIds: string[]
): Promise<PastPaper> {
  // Insert paper
  const { data: paper, error: paperError } = await supabase
    .from('past_papers')
    .insert({
      subject_id: subjectId,
      session: data.session,
      year: data.year,
      paper_number: data.paperNumber,
      score: data.score,
    })
    .select()
    .single();
  if (paperError) throw paperError;

  // Insert junction rows
  if (chapterIds.length > 0) {
    const junctions = chapterIds.map((chapterId) => ({
      past_paper_id: paper.id,
      chapter_id: chapterId,
    }));
    const { error: juncError } = await supabase
      .from('past_paper_chapters')
      .insert(junctions);
    if (juncError) throw juncError;
  }

  // Fetch the full paper with chapters
  const papers = await fetchPastPapers(subjectId);
  return papers.find((p) => p.id === paper.id)!;
}

export async function updatePastPaper(
  id: string,
  updates: { session?: string; year?: number; paperNumber?: string; score?: number },
  chapterIds?: string[]
): Promise<void> {
  // Update paper fields
  const dbUpdates: Record<string, unknown> = {};
  if (updates.session !== undefined) dbUpdates.session = updates.session;
  if (updates.year !== undefined) dbUpdates.year = updates.year;
  if (updates.paperNumber !== undefined) dbUpdates.paper_number = updates.paperNumber;
  if (updates.score !== undefined) dbUpdates.score = updates.score;

  if (Object.keys(dbUpdates).length > 0) {
    const { error } = await supabase
      .from('past_papers')
      .update(dbUpdates)
      .eq('id', id);
    if (error) throw error;
  }

  // Replace junction rows if chapterIds provided
  if (chapterIds !== undefined) {
    // Delete existing links
    const { error: delError } = await supabase
      .from('past_paper_chapters')
      .delete()
      .eq('past_paper_id', id);
    if (delError) throw delError;

    // Insert new links
    if (chapterIds.length > 0) {
      const junctions = chapterIds.map((chapterId) => ({
        past_paper_id: id,
        chapter_id: chapterId,
      }));
      const { error: insError } = await supabase
        .from('past_paper_chapters')
        .insert(junctions);
      if (insError) throw insError;
    }
  }
}

export async function deletePastPaper(id: string) {
  const { error } = await supabase.from('past_papers').delete().eq('id', id);
  if (error) throw error;
}

// ── Past Paper Notes ────────────────────────────────────────────────────────

export async function createPastPaperNote(
  pastPaperId: string,
  title: string,
  body: string
): Promise<PastPaperNote> {
  const { data, error } = await supabase
    .from('past_paper_notes')
    .insert({ past_paper_id: pastPaperId, title, body })
    .select()
    .single();
  if (error) throw error;
  return {
    id: data.id,
    past_paper_id: data.past_paper_id,
    title: data.title,
    body: data.body,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export async function updatePastPaperNote(
  noteId: string,
  title: string,
  body: string
): Promise<void> {
  const { error } = await supabase
    .from('past_paper_notes')
    .update({ title, body, updated_at: new Date().toISOString() })
    .eq('id', noteId);
  if (error) throw error;
}

export async function deletePastPaperNote(noteId: string): Promise<void> {
  const { error } = await supabase
    .from('past_paper_notes')
    .delete()
    .eq('id', noteId);
  if (error) throw error;
}

// ── Study Sessions ──────────────────────────────────────────────────────────

function generateRevisions(studyDate: string): Revision[] {
  // Day 1 = the day after the study date (study day doesn't count)
  const dayOne = new Date(studyDate + 'T00:00:00');
  dayOne.setDate(dayOne.getDate() + 1);

  const revisions: Revision[] = [];
  const initialDays = [3, 7, 14, 30];

  // Initial spaced revisions (counted from dayOne)
  for (let i = 0; i < initialDays.length; i++) {
    const d = new Date(dayOne);
    d.setDate(d.getDate() + initialDays[i] - 1); // -1 because dayOne is already day 1
    revisions.push({
      id: `rev-${i}`,
      date: formatLocalDate(d),
      cycle: `Day ${initialDays[i]}`,
      completed: false,
    });
  }

  // Maintenance revisions every 30 days after Day 30, until Dec 31 2028
  const endDate = new Date('2028-12-31T00:00:00');
  let idx = revisions.length;
  let lastDate = new Date(dayOne);
  lastDate.setDate(lastDate.getDate() + 30 - 1); // Day 30 position

  while (true) {
    const next = new Date(lastDate);
    next.setDate(next.getDate() + 30);
    if (next > endDate) break;
    revisions.push({
      id: `rev-${idx}`,
      date: formatLocalDate(next),
      cycle: 'Maintenance',
      completed: false,
    });
    lastDate = next;
    idx++;
  }

  return revisions;
}

export async function fetchStudySessions(subjectId: string): Promise<StudySession[]> {
  const { data, error } = await supabase
    .from('study_sessions')
    .select('*')
    .eq('subject_id', subjectId)
    .order('study_date', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    subject_id: row.subject_id,
    chapter_id: row.chapter_id,
    chapter_name: row.chapter_name,
    study_date: row.study_date,
    revisions: (row.revisions as Revision[]) ?? [],
    created_at: row.created_at,
  }));
}

export async function createStudySession(
  subjectId: string,
  chapterId: string,
  chapterName: string,
  studyDate: string
): Promise<StudySession> {
  const revisions = generateRevisions(studyDate);
  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      subject_id: subjectId,
      chapter_id: chapterId,
      chapter_name: chapterName,
      study_date: studyDate,
      revisions,
    })
    .select()
    .single();
  if (error) throw error;
  return {
    id: data.id,
    subject_id: data.subject_id,
    chapter_id: data.chapter_id,
    chapter_name: data.chapter_name,
    study_date: data.study_date,
    revisions: data.revisions as Revision[],
    created_at: data.created_at,
  };
}

export async function toggleRevision(
  sessionId: string,
  revisionId: string,
  completed: boolean
): Promise<void> {
  // Fetch current revisions
  const { data: session, error: fetchError } = await supabase
    .from('study_sessions')
    .select('revisions')
    .eq('id', sessionId)
    .single();
  if (fetchError) throw fetchError;

  const revisions = (session.revisions as Revision[]).map((r) =>
    r.id === revisionId ? { ...r, completed } : r
  );

  const { error } = await supabase
    .from('study_sessions')
    .update({ revisions })
    .eq('id', sessionId);
  if (error) throw error;
}

export async function deleteStudySession(id: string): Promise<void> {
  const { error } = await supabase.from('study_sessions').delete().eq('id', id);
  if (error) throw error;
}

// ── Timer Sessions ──────────────────────────────────────────────────────────

export async function fetchTimerSessions(subjectId: string): Promise<TimerSession[]> {
  const { data, error } = await supabase
    .from('study_timer_sessions')
    .select('*')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    subject_id: row.subject_id,
    name: row.name ?? '',
    duration_seconds: row.duration_seconds,
    mode: row.mode as TimerSession['mode'],
    started_at: row.started_at,
    created_at: row.created_at,
  }));
}

export async function createTimerSession(
  subjectId: string,
  name: string,
  durationSeconds: number,
  mode: TimerSession['mode'],
  startedAt: string
): Promise<TimerSession> {
  const { data, error } = await supabase
    .from('study_timer_sessions')
    .insert({
      subject_id: subjectId,
      name,
      duration_seconds: durationSeconds,
      mode,
      started_at: startedAt,
    })
    .select()
    .single();
  if (error) throw error;
  return {
    id: data.id,
    subject_id: data.subject_id,
    name: data.name ?? '',
    duration_seconds: data.duration_seconds,
    mode: data.mode as TimerSession['mode'],
    started_at: data.started_at,
    created_at: data.created_at,
  };
}

export async function deleteTimerSession(id: string): Promise<void> {
  const { error } = await supabase.from('study_timer_sessions').delete().eq('id', id);
  if (error) throw error;
}
