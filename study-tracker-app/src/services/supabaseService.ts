import { supabase, getRedirectUrl, extractTokensFromUrl } from '@/src/lib/supabase';
import { Subject, Chapter, Flashcard, PastPaper, PastPaperNote, Profile, StudySession, Revision, TimerSession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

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

/**
 * Check if an email is already registered via Supabase RPC.
 * Uses a SECURITY DEFINER function that queries auth.users directly.
 * No account is created — pure read-only check.
 */
export async function checkEmailExists(email: string): Promise<boolean> {
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return false;
  }
  const { data, error } = await supabase.rpc('check_email_exists', {
    email_to_check: email.trim(),
  });
  if (error) throw error;
  return data === true;
}

export interface GoogleSignInResult {
  name: string;
  email: string;
  isExistingUser: boolean;
}

export async function signInWithGoogle(): Promise<GoogleSignInResult | null> {
  // Use the app scheme for redirect — must match Supabase dashboard redirect URLs
  const redirectTo = 'studytrackerapp://google-auth';

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (!data.url) throw new Error('No OAuth URL returned');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, { showInRecents: true });
  if (result.type !== 'success') return null;

  // Extract tokens from the callback URL (fragment or query params)
  const tokens = extractTokensFromUrl(result.url);
  if (!tokens) throw new Error('No tokens in redirect URL');
  const { access_token, refresh_token } = tokens;

  // Decode JWT to get user info BEFORE establishing session.
  // This lets us check onboarding status via direct REST calls
  // without triggering onAuthStateChange prematurely.
  const jwtPayload = JSON.parse(atob(access_token.split('.')[1]));
  const userId = jwtPayload.sub as string;
  const email = (jwtPayload.email as string) ?? '';
  const userMeta = jwtPayload.user_metadata as Record<string, string> | undefined;
  const name = userMeta?.full_name ?? userMeta?.name ?? '';

  // Check if existing user via direct REST API (no setSession yet)
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
  const headers = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${access_token}`,
  };

  let isExistingUser = false;
  try {
    const [profileRes, subjectRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}&select=onboarded`, { headers }),
      fetch(`${supabaseUrl}/rest/v1/subjects?user_id=eq.${userId}&select=id`, {
        headers: { ...headers, 'Prefer': 'count=exact', 'Range': '0-0' },
      }),
    ]);

    if (profileRes.ok) {
      const profiles = await profileRes.json();
      const hasOnboarded = profiles?.[0]?.onboarded === true;
      const contentRange = subjectRes.headers.get('content-range') ?? '';
      const total = parseInt(contentRange.split('/')[1] ?? '0', 10);
      isExistingUser = hasOnboarded && total > 0;
    }
  } catch (err) {
    console.warn('[signInWithGoogle] existing user check failed:', err);
  }

  // Now establish the session
  const { error: se } = await supabase.auth.setSession({ access_token, refresh_token });
  if (se) throw se;

  return { name, email, isExistingUser };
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

export async function resetPasswordForEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getRedirectUrl('reset-password'),
  });
  if (error) throw error;
}

export async function resetPassword(newPassword: string): Promise<void> {
  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
  if (updateError) throw updateError;
  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) throw signOutError;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_user');
  if (error) throw error;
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

/**
 * Complete onboarding: batch-insert all subjects, then batch-insert all chapters.
 * Total: 1 getUser + 1 subjects insert + 1 chapters insert + 1 profile update = 4 calls.
 */
export async function completeOnboarding(
  subjects: OnboardingSubjectPayload[],
  timezoneOffset: string
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Clean up any subjects from a previous partial attempt (idempotency).
  // Chapters cascade-delete via FK, so only subjects need explicit cleanup.
  const { count: existingCount } = await supabase
    .from('subjects')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);
  if ((existingCount ?? 0) > 0) {
    const { error: delErr } = await supabase
      .from('subjects')
      .delete()
      .eq('user_id', user.id);
    if (delErr) throw delErr;
  }

  // 1. Batch-insert subjects + chapters (skip if user selected none)
  if (subjects.length > 0) {
    const subjectRows = subjects.map((s, i) => ({
      user_id: user.id,
      name: s.subjectName,
      icon_name: 'BookOpen',
      sort_order: i,
      board_id: s.boardId,
      tier_id: s.tierId,
      curriculum_subject_id: s.subjectId,
      color_index: 0,
    }));

    const { data: newSubjects, error: subErr } = await supabase
      .from('subjects')
      .insert(subjectRows)
      .select('id, sort_order');
    if (subErr) throw subErr;
    if (!newSubjects) throw new Error('Failed to create subjects');

    // Sort by sort_order to match input order
    newSubjects.sort((a, b) => a.sort_order - b.sort_order);

    // 2. Batch-insert ALL chapters across all subjects at once
    const allChapterRows: { subject_id: string; name: string; sort_order: number }[] = [];
    for (let i = 0; i < subjects.length; i++) {
      const subjectId = newSubjects[i].id;
      for (let j = 0; j < subjects[i].chapters.length; j++) {
        allChapterRows.push({
          subject_id: subjectId,
          name: subjects[i].chapters[j],
          sort_order: j,
        });
      }
    }

    if (allChapterRows.length > 0) {
      const { error: chErr } = await supabase.from('chapters').insert(allChapterRows);
      if (chErr) throw chErr;
    }
  }

  // 3. Mark user as onboarded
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

/**
 * Apply subject changes from manage-subjects screen.
 * @param nextSortOrder - the sort_order to start from for new subjects (pass subjects.length from client)
 */
export async function applySubjectChanges(
  toAdd: OnboardingSubjectPayload[],
  toRemoveIds: string[],
  nextSortOrder: number
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Batch delete removed subjects
  if (toRemoveIds.length > 0) {
    const { error } = await supabase
      .from('subjects')
      .delete()
      .in('id', toRemoveIds);
    if (error) throw error;
  }

  if (toAdd.length === 0) return;

  // Batch-insert all new subjects
  const subjectRows = toAdd.map((s, i) => ({
    user_id: user.id,
    name: s.subjectName,
    icon_name: 'BookOpen',
    sort_order: nextSortOrder + i,
    board_id: s.boardId,
    tier_id: s.tierId,
    curriculum_subject_id: s.subjectId,
    color_index: 0,
  }));

  const { data: newSubjects, error: subErr } = await supabase
    .from('subjects')
    .insert(subjectRows)
    .select('id, sort_order');
  if (subErr) throw subErr;
  if (!newSubjects) return;

  newSubjects.sort((a, b) => a.sort_order - b.sort_order);

  // Batch-insert all chapters across all new subjects
  const allChapterRows: { subject_id: string; name: string; sort_order: number }[] = [];
  for (let i = 0; i < toAdd.length; i++) {
    const subjectId = newSubjects[i].id;
    for (let j = 0; j < toAdd[i].chapters.length; j++) {
      allChapterRows.push({
        subject_id: subjectId,
        name: toAdd[i].chapters[j],
        sort_order: j,
      });
    }
  }

  if (allChapterRows.length > 0) {
    const { error: chErr } = await supabase.from('chapters').insert(allChapterRows);
    if (chErr) throw chErr;
  }
}

/**
 * Backfill curriculum metadata for subjects that don't have it.
 * Uses a single batch update instead of per-subject calls.
 */
export async function backfillCurriculumMetadata(subjects: Subject[]): Promise<boolean> {
  const { CURRICULUMS } = await import('@/src/data/onboarding/curriculums');
  const updates: { id: string; board_id: string; tier_id: string; curriculum_subject_id: string }[] = [];

  for (const subject of subjects) {
    if (subject.curriculum_subject_id) continue;

    for (const board of CURRICULUMS) {
      let found = false;
      for (const tier of board.tiers) {
        const match = tier.subjects.find(s => s.name === subject.name);
        if (match) {
          updates.push({
            id: subject.id,
            board_id: board.id,
            tier_id: tier.id,
            curriculum_subject_id: match.id,
          });
          found = true;
          break;
        }
      }
      if (found) break;
    }
  }

  if (updates.length === 0) return false;

  // Batch update using upsert (updates only matched rows)
  for (const u of updates) {
    const { error } = await supabase
      .from('subjects')
      .update({
        board_id: u.board_id,
        tier_id: u.tier_id,
        curriculum_subject_id: u.curriculum_subject_id,
      })
      .eq('id', u.id);
    if (error) console.warn('[backfillCurriculumMetadata] update failed for', u.id, error.message);
  }

  return true;
}

// ── Subjects ────────────────────────────────────────────────────────────────

export async function fetchSubjects(): Promise<Subject[]> {
  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/**
 * Create a subject. Pass sortOrder from client (subjects.length) to avoid an extra fetch.
 */
export async function createSubject(name: string, iconName: string, sortOrder: number, colorIndex?: number, customColor?: string): Promise<Subject> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const row: Record<string, unknown> = { user_id: user.id, name, icon_name: iconName, sort_order: sortOrder };
  if (colorIndex != null) row.color_index = colorIndex;
  if (customColor) row.custom_color = customColor;

  const { data, error } = await supabase
    .from('subjects')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSubject(id: string, updates: Partial<Pick<Subject, 'name' | 'icon_name' | 'sort_order' | 'color_index' | 'custom_color' | 'exam_date'>>): Promise<Subject> {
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

// ── Bulk Fetch (single call per table) ───────────────────────────────────────

export async function fetchAllChapters(): Promise<Chapter[]> {
  const { data, error } = await supabase
    .from('chapters')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchAllStudySessions(): Promise<StudySession[]> {
  const { data, error } = await supabase
    .from('study_sessions')
    .select('*')
    .order('study_date', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    subject_id: row.subject_id,
    chapter_id: row.chapter_id,
    chapter_name: row.chapter_name,
    study_date: row.study_date,
    revisions: (row.revisions as Revision[]) ?? [],
    purgedCompletedCount: (row.purged_completed_count as number) ?? 0,
    created_at: row.created_at,
  }));
}

export async function fetchAllTimerSessions(): Promise<TimerSession[]> {
  const { data, error } = await supabase
    .from('study_timer_sessions')
    .select('*')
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

/**
 * Create a chapter. Pass sortOrder from client (chapters.length) to avoid an extra fetch.
 */
export async function createChapter(subjectId: string, name: string, sortOrder: number): Promise<Chapter> {
  const { data, error } = await supabase
    .from('chapters')
    .insert({ subject_id: subjectId, name, sort_order: sortOrder })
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

// ── Flashcards ──────────────────────────────────────────────────────────

export async function fetchFlashcards(chapterId: string): Promise<Flashcard[]> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('*')
    .eq('chapter_id', chapterId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchFlashcardsBySubject(subjectId: string): Promise<Flashcard[]> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('*')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createFlashcard(
  chapterId: string,
  subjectId: string,
  front: string,
  back: string,
): Promise<Flashcard> {
  const { data, error } = await supabase
    .from('flashcards')
    .insert({ chapter_id: chapterId, subject_id: subjectId, front, back })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createFlashcardsBulk(
  cards: { chapter_id: string; subject_id: string; front: string; back: string; source?: string; distractors?: string[] }[],
): Promise<void> {
  if (cards.length === 0) return;
  for (let i = 0; i < cards.length; i += 100) {
    const batch = cards.slice(i, i + 100);
    const { error } = await supabase.from('flashcards').insert(batch);
    if (error) throw error;
  }
}

export async function updateFlashcard(
  id: string,
  updates: Partial<Pick<Flashcard, 'front' | 'back' | 'confidence' | 'times_studied' | 'last_studied_at'>>,
): Promise<Flashcard> {
  const { data, error } = await supabase
    .from('flashcards')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateFlashcardsBulk(
  updates: { id: string; confidence: number; times_studied: number; correct_count: number; wrong_count: number; last_studied_at: string }[],
): Promise<{ succeeded: number; failed: number }> {
  let succeeded = 0;
  let failed = 0;
  for (const u of updates) {
    let saved = false;
    for (let attempt = 0; attempt < 3 && !saved; attempt++) {
      try {
        const { error } = await supabase
          .from('flashcards')
          .update({
            confidence: u.confidence,
            times_studied: u.times_studied,
            correct_count: u.correct_count,
            wrong_count: u.wrong_count,
            last_studied_at: u.last_studied_at,
          })
          .eq('id', u.id);
        if (error) throw error;
        saved = true;
      } catch (err: any) {
        const isNetwork = err?.message?.includes('Network request failed');
        if (!isNetwork || attempt === 2) {
          console.warn('[updateFlashcardsBulk] update failed for', u.id, err?.message);
          failed++;
        } else {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    }
    if (saved) succeeded++;
  }
  if (succeeded === 0 && failed > 0) {
    throw new Error(`All ${failed} flashcard updates failed`);
  }
  return { succeeded, failed };
}

export async function deleteFlashcard(id: string): Promise<void> {
  const { error } = await supabase.from('flashcards').delete().eq('id', id);
  if (error) throw error;
}

export async function countFlashcardsBySubject(subjectId: string): Promise<number> {
  const { count, error } = await supabase
    .from('flashcards')
    .select('*', { count: 'exact', head: true })
    .eq('subject_id', subjectId);
  if (error) throw error;
  return count ?? 0;
}

/** Fetch flashcard counts per subject in one query — used by the boot preloader */
export async function fetchAllFlashcardCounts(): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('subject_id');
  if (error) {
    console.warn('[fetchAllFlashcardCounts] failed:', error.message);
    return new Map();
  }
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    counts.set(row.subject_id, (counts.get(row.subject_id) ?? 0) + 1);
  }
  return counts;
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

/**
 * Bulk-fetch ALL past papers for the current user (cross-subject).
 * 3 queries: papers, junction rows with chapters, notes.
 */
export async function fetchAllPastPapers(): Promise<PastPaper[]> {
  const { data: papers, error: papersError } = await supabase
    .from('past_papers')
    .select('*')
    .order('year', { ascending: false });
  if (papersError) {
    console.warn('[fetchAllPastPapers] papers query failed:', papersError.message);
    return [];
  }
  if (!papers || papers.length === 0) return [];

  const paperIds = papers.map((p) => p.id);

  // Batch junction + notes in parallel
  const [juncResult, notesResult] = await Promise.all([
    supabase.from('past_paper_chapters').select('past_paper_id, chapter_id, chapters(*)').in('past_paper_id', paperIds),
    supabase.from('past_paper_notes').select('*').in('past_paper_id', paperIds),
  ]);
  if (juncResult.error) console.warn('[fetchAllPastPapers] junction query failed:', juncResult.error.message);
  if (notesResult.error) console.warn('[fetchAllPastPapers] notes query failed:', notesResult.error.message);

  const chaptersByPaper = new Map<string, Chapter[]>();
  for (const j of juncResult.data ?? []) {
    const list = chaptersByPaper.get(j.past_paper_id) ?? [];
    if (j.chapters) list.push(j.chapters as unknown as Chapter);
    chaptersByPaper.set(j.past_paper_id, list);
  }

  const notesByPaper = new Map<string, PastPaperNote[]>();
  for (const n of notesResult.data ?? []) {
    const list = notesByPaper.get(n.past_paper_id) ?? [];
    list.push({ id: n.id, past_paper_id: n.past_paper_id, title: n.title, body: n.body, created_at: n.created_at, updated_at: n.updated_at });
    notesByPaper.set(n.past_paper_id, list);
  }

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

/**
 * Create a past paper. Returns a constructed PastPaper — no refetch needed.
 * Caller should pass chapters list for the difficultChapters field.
 */
export async function createPastPaper(
  subjectId: string,
  data: { session: string; year: number; paperNumber: string; score: number },
  chapterIds: string[],
  chapters: Chapter[]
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

  // Construct PastPaper from local data — no refetch needed
  const difficultChapters = chapterIds
    .map(cid => chapters.find(ch => ch.id === cid))
    .filter((ch): ch is Chapter => !!ch);

  return {
    id: paper.id,
    subject_id: paper.subject_id,
    session: paper.session as PastPaper['session'],
    year: paper.year,
    paperNumber: paper.paper_number,
    score: paper.score,
    difficultChapters,
    notes: [],
    created_at: paper.created_at,
  };
}

/**
 * Update a past paper. Returns updated chapter list for optimistic update.
 */
export async function updatePastPaper(
  id: string,
  updates: { session?: string; year?: number; paperNumber?: string; score?: number },
  chapterIds?: string[],
  chapters?: Chapter[]
): Promise<Chapter[] | undefined> {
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

    // Return resolved chapters for optimistic update
    if (chapters) {
      return chapterIds
        .map(cid => chapters.find(ch => ch.id === cid))
        .filter((ch): ch is Chapter => !!ch);
    }
  }

  return undefined;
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
    purgedCompletedCount: (row.purged_completed_count as number) ?? 0,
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
    .maybeSingle();
  if (fetchError) throw fetchError;
  if (!session) throw new Error(`Session ${sessionId} not found`);

  const revisions = (session.revisions as Revision[]).map((r) =>
    r.id === revisionId ? { ...r, completed } : r
  );

  const { error } = await supabase
    .from('study_sessions')
    .update({ revisions })
    .eq('id', sessionId);
  if (error) throw error;
}

/**
 * Update a session's revisions array and purged count (used by weekly cleanup).
 */
export async function updateStudySessionRevisions(
  sessionId: string,
  revisions: Revision[],
  purgedCompletedCount: number,
): Promise<void> {
  const { error } = await supabase
    .from('study_sessions')
    .update({ revisions, purged_completed_count: purgedCompletedCount })
    .eq('id', sessionId);
  if (error) throw error;
}

// ── Chapter Confidence ──────────────────────────────────────────────────────

export async function upsertChapterConfidence(chapterId: string, confidence: number): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  if (confidence < 1 || confidence > 5) throw new Error('Confidence must be between 1 and 5');
  const { error } = await supabase
    .from('chapter_confidence')
    .upsert({ user_id: user.id, chapter_id: chapterId, confidence }, { onConflict: 'user_id,chapter_id' });
  if (error) throw error;
}

export async function fetchChapterConfidence(chapterIds: string[]): Promise<Map<string, number>> {
  if (chapterIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('chapter_confidence')
    .select('chapter_id, confidence')
    .in('chapter_id', chapterIds);
  if (error) throw error;
  const map = new Map<string, number>();
  for (const row of data ?? []) map.set(row.chapter_id, row.confidence);
  return map;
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

