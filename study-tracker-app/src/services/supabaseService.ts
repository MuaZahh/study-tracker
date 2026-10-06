import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { supabase } from '@/src/lib/supabase';
import { Subject, Chapter, Flashcard, PastPaper, PastPaperNote, Profile, StudySession, Revision, TimerSession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

// Native Google Sign-In is lazy-required inside the Android-only code path
// below. A top-level import crashes Expo Go on iOS (the native `RNGoogleSignin`
// turbo-module isn't linked). Typeonly types could be imported at the top via
// `import type`, but we don't need them elsewhere in this file.

// ── Input Validation ─────────────────────────────────────────────────────────

const LIMITS = {
  subjectName: 50,
  chapterName: 50,
  flashcardFront: 500,
  flashcardBack: 1000,
  fullName: 100,
  timerName: 100,
  paperNumber: 10,
  noteTitle: 200,
  noteBody: 5000,
  iconName: 50,
  customColor: 20,
  timezoneOffset: 60,
} as const;

function trimAndLimit(value: string, maxLength: number, fieldName: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new Error(`${fieldName} cannot be empty`);
  if (trimmed.length > maxLength) throw new Error(`${fieldName} must be ${maxLength} characters or fewer`);
  return trimmed;
}

function trimAndLimitOptional(value: string | undefined | null, maxLength: number): string | undefined {
  if (value == null) return undefined;
  return value.trim().slice(0, maxLength) || undefined;
}

function validateScore(score: number): number {
  const n = Math.round(Number(score));
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('Score must be between 0 and 100');
  return n;
}

function validateYear(year: number): number {
  const n = Math.round(Number(year));
  if (!Number.isFinite(n) || n < 1900 || n > 2100) throw new Error('Year must be between 1900 and 2100');
  return n;
}

function validateDurationSeconds(duration: number): number {
  const n = Math.round(Number(duration));
  if (!Number.isFinite(n) || n < 0 || n > 86400 * 24) throw new Error('Duration must be between 0 and 24 hours');
  return n;
}

// ── Auth ────────────────────────────────────────────────────────────────────

export async function signUp(email: string, password: string, fullName: string = '') {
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

// ── Native Google Sign-In (Android) ───────────────────────────────────
// The native SDK shows the OS-level account picker sheet (no browser),
// validates the idToken against the Web OAuth client, then hands that
// token to Supabase via signInWithIdToken.
//
// Required env: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID — the Web OAuth client ID
// from Google Cloud Console (the same one Supabase was configured with).
// The Android OAuth client(s) in Google Cloud are verified via the APK's
// signing cert + package name — not referenced here.

// Lazily-loaded native SDK. The require() is guarded by Platform.OS === 'android'
// and wrapped in try/catch so Expo Go (no native binary linked) just no-ops.
type NativeGoogleModule = {
  GoogleSignin: {
    configure: (opts: { webClientId: string; offlineAccess?: boolean }) => void;
    hasPlayServices: () => Promise<boolean>;
    signIn: () => Promise<{ type: string; data: { idToken?: string } | null }>;
  };
  statusCodes: {
    SIGN_IN_CANCELLED: string;
    IN_PROGRESS: string;
  };
};

let googleNativeConfigured = false;
let googleNativeModule: NativeGoogleModule | null = null;

function loadGoogleNativeModule(): NativeGoogleModule | null {
  if (googleNativeModule) return googleNativeModule;
  // Short-circuit in Expo Go. The package's entry calls
  // TurboModuleRegistry.getEnforcing('RNGoogleSignin') which triggers RN's
  // error reporter (red box in dev) BEFORE our try/catch swallows the throw
  // — the only way to suppress it is to never reach the require.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    googleNativeModule = require('@react-native-google-signin/google-signin') as NativeGoogleModule;
    return googleNativeModule;
  } catch {
    // Build has no native module linked (rare — normally covered above).
    return null;
  }
}

function ensureGoogleNativeConfigured(): NativeGoogleModule | null {
  if (Platform.OS !== 'android') return null;
  const mod = loadGoogleNativeModule();
  if (!mod) return null;
  if (googleNativeConfigured) return mod;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) {
    throw new Error(
      'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID not configured. Add it to EAS env ' +
      'with the Web OAuth client ID (the one Supabase uses).',
    );
  }
  mod.GoogleSignin.configure({
    webClientId,
    offlineAccess: false,
  });
  googleNativeConfigured = true;
  return mod;
}

async function signInWithGoogleNative(): Promise<GoogleSignInResult | null> {
  const mod = ensureGoogleNativeConfigured();
  if (!mod) {
    // Native SDK not linked (e.g. Expo Go). Fall back to the browser flow.
    return signInWithGoogleBrowser();
  }
  const { GoogleSignin, statusCodes } = mod;
  try {
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    // v16+ response shape: { type: 'success' | 'cancelled' | ..., data: User | null }
    if (response.type !== 'success' || !response.data?.idToken) {
      return null; // user cancelled or no token issued
    }
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: response.data.idToken,
    });
    if (error) throw error;

    // Post-auth: resolve identity + onboarded flag (same contract as browser flow)
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Session established but no user found');

    const email = user.email ?? '';
    const userMeta = user.user_metadata as Record<string, string> | undefined;
    const name = userMeta?.full_name ?? userMeta?.name ?? '';

    let isExistingUser = false;
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('onboarded')
      .eq('id', user.id)
      .single();
    if (profileErr?.code === 'PGRST116') {
      isExistingUser = false;
    } else if (profileErr) {
      throw new Error('Unable to verify your account. Please check your connection and try again.');
    } else {
      isExistingUser = profile?.onboarded === true;
    }

    return { name, email, isExistingUser };
  } catch (err: any) {
    if (err?.code === statusCodes.SIGN_IN_CANCELLED) return null;
    if (err?.code === statusCodes.IN_PROGRESS) return null;
    throw err;
  }
}

// Public dispatcher — Android uses native SDK, iOS/web fall back to the
// existing browser OAuth flow. auth.tsx calls this transparently.
export async function signInWithGoogle(): Promise<GoogleSignInResult | null> {
  if (Platform.OS === 'android') {
    return signInWithGoogleNative();
  }
  return signInWithGoogleBrowser();
}

async function signInWithGoogleBrowser(): Promise<GoogleSignInResult | null> {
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
  if (!data.url) throw new Error('Google sign-in failed. Please check your connection and try again.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, { showInRecents: false });
  WebBrowser.dismissBrowser();
  if (result.type !== 'success') return null;

  // Validate the callback URL starts with the expected redirect scheme
  // and is followed only by a fragment, query, path, or nothing — prevents
  // prefix-spoofing (e.g. "studytrackerapp://google-authevil.com/...")
  const expectedBase = redirectTo.split('#')[0].split('?')[0];
  const urlAfterBase = result.url.slice(expectedBase.length);
  if (!result.url.startsWith(expectedBase) || (urlAfterBase.length > 0 && !['#', '?', '/'].includes(urlAfterBase[0]))) {
    throw new Error('Invalid OAuth callback URL');
  }

  // Extract PKCE code from the callback URL
  const callbackUrl = new URL(result.url);
  const code = callbackUrl.searchParams.get('code') || callbackUrl.hash?.match(/code=([^&]*)/)?.[1];
  if (!code) throw new Error('Google sign-in couldn\'t complete. Please try again.');

  // Exchange the authorization code for a session (PKCE flow)
  const { error: se } = await supabase.auth.exchangeCodeForSession(code);
  if (se) throw se;

  // Read user info from the now-authenticated session
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Session established but no user found');

  const email = user.email ?? '';
  const userMeta = user.user_metadata as Record<string, string> | undefined;
  const name = userMeta?.full_name ?? userMeta?.name ?? '';

  // Post-session existing-user check.
  // The DB trigger auto-creates a bare profile on every NEW auth user.
  // We check profile.onboarded first, then fall back to checking if the user
  // has any subjects (older accounts completed onboarding before the `onboarded`
  // column existed, so it may be null/false even for legitimate existing users).
  let isExistingUser = false;
  try {
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('onboarded')
      .eq('id', user.id)
      .single();

    if (profileErr?.code === 'PGRST116') {
      isExistingUser = false;
    } else if (profileErr) {
      throw new Error('Unable to verify your account. Please check your connection and try again.');
    } else {
      isExistingUser = profile?.onboarded === true;
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('Unable to verify your account')) throw err;
    throw new Error('Unable to verify your account. Please check your connection and try again.');
  }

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

/** Fetch the student's first name (set during onboarding/name.tsx). Null if unset. */
export async function fetchFirstName(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('first_name')
    .eq('id', user.id)
    .single();
  if (error || !data) return null;
  return (data.first_name as string | null) ?? null;
}

export async function updateProfile(fullName: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedName = trimAndLimit(fullName, LIMITS.fullName, 'Full name');
  const firstName = sanitizedName.split(/\s+/)[0]?.slice(0, 30) ?? sanitizedName;

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: sanitizedName,
      first_name: firstName.length >= 2 ? firstName : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);
  if (error) throw error;

  // Also update auth metadata so it's available on the user object
  await supabase.auth.updateUser({ data: { full_name: sanitizedName } });
}

export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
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

export interface OnboardingPersonalData {
  firstName: string | null;
  examFeeling: string | null;
  studyStruggles: string[];
  studyMotivation: string | null;
  successGoal: string | null;
  revisionMethods: string[];
  commitmentLevel: 'extreme' | 'very' | 'committed' | 'trying' | null;
}

/**
 * Complete onboarding: batch-insert all subjects, then batch-insert all chapters.
 * Total: 1 getUser + 1 subjects insert + 1 chapters insert + 1 profile update = 4 calls.
 */
export async function completeOnboarding(
  subjects: OnboardingSubjectPayload[],
  timezoneOffset: string,
  weeklyGoalHours?: number,
  personalData?: OnboardingPersonalData,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: profileRow } = await supabase
    .from('profiles')
    .select('onboarded')
    .eq('id', user.id)
    .maybeSingle();
  if (profileRow?.onboarded === true) {
    return;
  }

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
    if (delErr) throw new Error(`Cleanup failed: ${delErr.message}`);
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
      color_index: i % 7,
    }));

    const { data: newSubjects, error: subErr } = await supabase
      .from('subjects')
      .insert(subjectRows)
      .select('id, sort_order');
    if (subErr) throw new Error(`Subject creation failed: ${subErr.message}`);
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
  const profileUpdate: Record<string, unknown> = {
    onboarded: true,
    timezone_offset: trimAndLimit(timezoneOffset, LIMITS.timezoneOffset, 'Timezone offset'),
    tos_accepted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (weeklyGoalHours != null) {
    const safeGoal = Math.max(1, Math.min(40, Math.round(Number(weeklyGoalHours))));
    if (Number.isFinite(safeGoal)) {
      profileUpdate.weekly_goal_hours = safeGoal;
    }
  }
  let onboardingNameForAuth: string | null = null;
  if (personalData) {
    const ALLOWED_FEELINGS = new Set(['confident', 'good', 'okay', 'worried', 'stressed']);
    const ALLOWED_STRUGGLES = new Set(['procrastinate', 'forget_material', 'dont_know_where_to_start', 'cant_stay_focused']);
    const ALLOWED_MOTIVATIONS = new Set(['family_proud', 'dream_uni', 'prove_myself', 'just_pass']);
    const ALLOWED_GOALS = new Set(['top_grades', 'pass_everything', 'improve_grades', 'feel_prepared']);
    const ALLOWED_REVISIONS = new Set(['reread_notes', 'practice_questions', 'flashcards', 'watch_videos', 'no_method']);
    const ALLOWED_COMMITMENTS = new Set(['extreme', 'very', 'committed', 'trying']);
    const OTHER_MAX = 200;

    const sanitizeField = (val: string | null, allowed: Set<string>): string | null => {
      if (!val) return null;
      if (allowed.has(val)) return val;
      if (val.startsWith('other: ')) return 'other: ' + val.slice(7).trim().slice(0, OTHER_MAX);
      return null;
    };
    // Cap client-submitted arrays before sanitising. UI offers at most 5-6
    // options + 1 "other" per field; a compromised client could otherwise send
    // thousands of `other: <200 chars>` items and blow up the profile row.
    const MAX_ARRAY_ITEMS = 10;
    const sanitizeArray = (arr: string[], allowed: Set<string>): string[] =>
      arr.slice(0, MAX_ARRAY_ITEMS)
        .map(v => sanitizeField(v, allowed))
        .filter((v): v is string => v !== null);

    profileUpdate.exam_feeling = sanitizeField(personalData.examFeeling, ALLOWED_FEELINGS);
    profileUpdate.study_struggles = sanitizeArray(personalData.studyStruggles, ALLOWED_STRUGGLES);
    profileUpdate.study_motivation = sanitizeField(personalData.studyMotivation, ALLOWED_MOTIVATIONS);
    profileUpdate.success_goal = sanitizeField(personalData.successGoal, ALLOWED_GOALS);
    profileUpdate.revision_methods = sanitizeArray(personalData.revisionMethods, ALLOWED_REVISIONS);
    profileUpdate.commitment_level = personalData.commitmentLevel && ALLOWED_COMMITMENTS.has(personalData.commitmentLevel)
      ? personalData.commitmentLevel
      : null;
    // First name: trim + 2-30 chars. Anything shorter/empty writes null.
    const trimmedFirstName = personalData.firstName?.trim().slice(0, 30) ?? '';
    const safeFirstName = trimmedFirstName.length >= 2 ? trimmedFirstName : null;
    profileUpdate.first_name = safeFirstName;
    profileUpdate.full_name = safeFirstName ?? '';
    onboardingNameForAuth = safeFirstName;
  }
  const { error: profileErr } = await supabase
    .from('profiles')
    .update(profileUpdate)
    .eq('id', user.id);
  if (profileErr) throw new Error(`Profile update failed: ${profileErr.message}`);

  if (onboardingNameForAuth) {
    await supabase.auth.updateUser({ data: { full_name: onboardingNameForAuth } });
  }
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
      .in('id', toRemoveIds)
      .eq('user_id', user.id);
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
    color_index: (nextSortOrder + i) % 7,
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
    if (error) { if (__DEV__) console.warn('[backfillCurriculumMetadata] update failed for', u.id, error.message); }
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

  const sanitizedName = trimAndLimit(name, LIMITS.subjectName, 'Subject name');
  const sanitizedIcon = trimAndLimit(iconName, LIMITS.iconName, 'Icon name');
  const sanitizedColor = trimAndLimitOptional(customColor, LIMITS.customColor);

  const row: Record<string, unknown> = { user_id: user.id, name: sanitizedName, icon_name: sanitizedIcon, sort_order: sortOrder };
  if (colorIndex != null) row.color_index = colorIndex;
  if (sanitizedColor) row.custom_color = sanitizedColor;

  const { data, error } = await supabase
    .from('subjects')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSubject(id: string, updates: Partial<Pick<Subject, 'name' | 'icon_name' | 'sort_order' | 'color_index' | 'custom_color' | 'exam_date'>>): Promise<Subject> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedUpdates: typeof updates = { ...updates };
  if (sanitizedUpdates.name !== undefined) {
    sanitizedUpdates.name = trimAndLimit(sanitizedUpdates.name, LIMITS.subjectName, 'Subject name');
  }
  if (sanitizedUpdates.icon_name !== undefined) {
    sanitizedUpdates.icon_name = trimAndLimit(sanitizedUpdates.icon_name, LIMITS.iconName, 'Icon name');
  }
  if (sanitizedUpdates.custom_color !== undefined) {
    sanitizedUpdates.custom_color = trimAndLimitOptional(sanitizedUpdates.custom_color, LIMITS.customColor) ?? null;
  }

  const { data, error } = await supabase
    .from('subjects')
    .update({ ...sanitizedUpdates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteSubject(id: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase
    .from('subjects')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

// ── Boot RPC (single round trip) ──────────────────────────────────────────

export interface BootDataResponse {
  chapters: Chapter[];
  study_sessions: StudySession[];
  timer_sessions: TimerSession[];
  flashcard_counts: Map<string, number>;
  weekly_goal_hours: number;
}

interface RawBootData {
  chapters: Array<{
    id: string; subject_id: string; name: string;
    topicals_completed: boolean; sort_order: number;
    created_at: string; updated_at: string;
  }>;
  study_sessions: Array<{
    id: string; subject_id: string; chapter_id: string;
    chapter_name: string; study_date: string;
    revisions: Revision[]; created_at: string;
    purged_completed_count: number;
  }>;
  timer_sessions: Array<{
    id: string; subject_id: string; name: string;
    duration_seconds: number; mode: string;
    started_at: string; created_at: string;
  }>;
  flashcard_counts: Array<{ subject_id: string; count: number }>;
  profile: { weekly_goal_hours: number } | null;
}

/** Fetch all boot data in a single Supabase RPC call. */
export async function fetchBootData(): Promise<BootDataResponse> {
  const { data, error } = await supabase.rpc('get_boot_data');
  if (error) throw error;

  const raw = data as RawBootData;

  const chapters: Chapter[] = (raw.chapters ?? []).map((c) => ({
    id: c.id,
    subject_id: c.subject_id,
    name: c.name,
    topicals_completed: c.topicals_completed,
    sort_order: c.sort_order,
    created_at: c.created_at,
    updated_at: c.updated_at,
  }));

  const studySessions: StudySession[] = (raw.study_sessions ?? []).map((row) => ({
    id: row.id,
    subject_id: row.subject_id,
    chapter_id: row.chapter_id,
    chapter_name: row.chapter_name,
    study_date: row.study_date,
    revisions: (row.revisions as Revision[]) ?? [],
    purgedCompletedCount: (row.purged_completed_count as number) ?? 0,
    created_at: row.created_at,
  }));

  const timerSessions: TimerSession[] = (raw.timer_sessions ?? []).map((row) => ({
    id: row.id,
    subject_id: row.subject_id,
    name: row.name ?? '',
    duration_seconds: row.duration_seconds,
    mode: row.mode as TimerSession['mode'],
    started_at: row.started_at,
    created_at: row.created_at,
  }));

  const flashcardCounts = new Map<string, number>();
  for (const fc of raw.flashcard_counts ?? []) {
    flashcardCounts.set(fc.subject_id, fc.count);
  }

  return {
    chapters,
    study_sessions: studySessions,
    timer_sessions: timerSessions,
    flashcard_counts: flashcardCounts,
    weekly_goal_hours: raw.profile?.weekly_goal_hours ?? 10,
  };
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
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedName = trimAndLimit(name, LIMITS.chapterName, 'Chapter name');
  const { data, error } = await supabase
    .from('chapters')
    .insert({ subject_id: subjectId, name: sanitizedName, sort_order: sortOrder })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateChapter(id: string, updates: Partial<Pick<Chapter, 'name' | 'topicals_completed' | 'sort_order'>>): Promise<Chapter> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedUpdates: typeof updates = { ...updates };
  if (sanitizedUpdates.name !== undefined) {
    sanitizedUpdates.name = trimAndLimit(sanitizedUpdates.name, LIMITS.chapterName, 'Chapter name');
  }
  const { data, error } = await supabase
    .from('chapters')
    .update({ ...sanitizedUpdates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteChapter(id: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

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
  const sanitizedFront = trimAndLimit(front, LIMITS.flashcardFront, 'Flashcard front');
  const sanitizedBack = trimAndLimit(back, LIMITS.flashcardBack, 'Flashcard back');
  const { data, error } = await supabase
    .from('flashcards')
    .insert({ chapter_id: chapterId, subject_id: subjectId, front: sanitizedFront, back: sanitizedBack })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createFlashcardsBulk(
  cards: { chapter_id: string; subject_id: string; front: string; back: string; source?: string; distractors?: string[] }[],
): Promise<void> {
  if (cards.length === 0) return;
  const sanitizedCards = cards.map((c) => ({
    ...c,
    front: trimAndLimit(c.front, LIMITS.flashcardFront, 'Flashcard front'),
    back: trimAndLimit(c.back, LIMITS.flashcardBack, 'Flashcard back'),
  }));
  for (let i = 0; i < sanitizedCards.length; i += 100) {
    const batch = sanitizedCards.slice(i, i + 100);
    const { error } = await supabase.from('flashcards').insert(batch);
    if (error) throw error;
  }
}

export async function updateFlashcard(
  id: string,
  updates: Partial<Pick<Flashcard, 'front' | 'back' | 'confidence' | 'times_studied' | 'last_studied_at' | 'front_image_url' | 'back_image_url'>>,
): Promise<Flashcard> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Note: flashcards don't have a direct user_id column — ownership is enforced
  // through RLS policies (flashcard -> subject -> user). The auth guard above
  // ensures the caller is authenticated, and RLS prevents cross-user access.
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
  updates: { id: string; confidence: Flashcard['confidence']; times_studied: number; correct_count: number; wrong_count: number; last_studied_at: string }[],
): Promise<{ succeeded: number; failed: number }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Note: flashcards don't have a direct user_id column — ownership is enforced
  // through RLS policies (flashcard -> subject -> user). The auth guard above
  // ensures the caller is authenticated, and RLS prevents cross-user access.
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
          if (__DEV__) console.warn('[updateFlashcardsBulk] update failed for', u.id, err?.message);
          failed++;
        } else {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    }
    if (saved) succeeded++;
  }
  if (succeeded === 0 && failed > 0) {
    throw new Error('We couldn\'t save your study results. Please check your connection and try again.');
  }
  return { succeeded, failed };
}

export async function deleteFlashcard(id: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Fetch image URLs before deleting so we can clean up storage
  const { data: card } = await supabase
    .from('flashcards')
    .select('front_image_url, back_image_url')
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabase.from('flashcards').delete().eq('id', id);
  if (error) throw error;

  // Fire-and-forget: clean up images from Supabase Storage
  if (card) {
    const paths = [card.front_image_url, card.back_image_url]
      .filter((url): url is string => typeof url === 'string' && url.length > 0)
      .map((url) => {
        // Extract storage path from full URL (supports both public and signed URLs):
        //   .../object/public/flashcard-images/<path>
        //   .../object/sign/flashcard-images/<path>?token=...
        const match = url.match(/flashcard-images\/(.+?)(?:\?|$)/);
        return match ? decodeURIComponent(match[1]) : null;
      })
      .filter((p): p is string => p !== null);

    if (paths.length > 0) {
      supabase.storage
        .from('flashcard-images')
        .remove(paths)
        .catch((err) => { if (__DEV__) console.warn('[deleteFlashcard] image cleanup failed:', err); });
    }
  }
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
    if (__DEV__) console.warn('[fetchAllFlashcardCounts] failed:', error.message);
    return new Map();
  }
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    counts.set(row.subject_id, (counts.get(row.subject_id) ?? 0) + 1);
  }
  return counts;
}

/** Fetch ALL flashcards for the current user (cross-subject) — used by data export */
export async function fetchAllFlashcards(): Promise<Flashcard[]> {
  const { data, error } = await supabase
    .from('flashcards')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** Fetch ALL chapter confidence ratings for the current user — used by data export */
export async function fetchAllChapterConfidence(): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('chapter_confidence')
    .select('chapter_id, confidence');
  if (error) throw error;
  const map = new Map<string, number>();
  for (const row of data ?? []) map.set(row.chapter_id, row.confidence);
  return map;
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
    if (__DEV__) console.warn('[fetchAllPastPapers] papers query failed:', papersError.message);
    return [];
  }
  if (!papers || papers.length === 0) return [];

  const paperIds = papers.map((p) => p.id);

  // Batch junction + notes in parallel
  const [juncResult, notesResult] = await Promise.all([
    supabase.from('past_paper_chapters').select('past_paper_id, chapter_id, chapters(*)').in('past_paper_id', paperIds),
    supabase.from('past_paper_notes').select('*').in('past_paper_id', paperIds),
  ]);
  if (juncResult.error) { if (__DEV__) console.warn('[fetchAllPastPapers] junction query failed:', juncResult.error.message); }
  if (notesResult.error) { if (__DEV__) console.warn('[fetchAllPastPapers] notes query failed:', notesResult.error.message); }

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
  const validSessions = ['JAN', 'FM', 'ON', 'MJ'] as const;
  const sanitizedSession = data.session?.toUpperCase().trim() as typeof validSessions[number];
  if (!validSessions.includes(sanitizedSession)) throw new Error('Session must be JAN, FM, MJ, or ON');
  const sanitizedYear = validateYear(data.year);
  const sanitizedPaperNumber = trimAndLimit(data.paperNumber, LIMITS.paperNumber, 'Paper number');
  const sanitizedScore = validateScore(data.score);

  // Insert paper
  const { data: paper, error: paperError } = await supabase
    .from('past_papers')
    .insert({
      subject_id: subjectId,
      session: sanitizedSession,
      year: sanitizedYear,
      paper_number: sanitizedPaperNumber,
      score: sanitizedScore,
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
  const validSessions = ['JAN', 'FM', 'ON', 'MJ'] as const;
  // Update paper fields
  const dbUpdates: Record<string, unknown> = {};
  if (updates.session !== undefined) {
    const sanitizedSession = updates.session.toUpperCase().trim() as typeof validSessions[number];
    if (!validSessions.includes(sanitizedSession)) throw new Error('Session must be JAN, FM, MJ, or ON');
    dbUpdates.session = sanitizedSession;
  }
  if (updates.year !== undefined) dbUpdates.year = validateYear(updates.year);
  if (updates.paperNumber !== undefined) dbUpdates.paper_number = trimAndLimit(updates.paperNumber, LIMITS.paperNumber, 'Paper number');
  if (updates.score !== undefined) dbUpdates.score = validateScore(updates.score);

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
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase.from('past_papers').delete().eq('id', id);
  if (error) throw error;
}

// ── Past Paper Notes ────────────────────────────────────────────────────────

export async function createPastPaperNote(
  pastPaperId: string,
  title: string,
  body: string
): Promise<PastPaperNote> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedTitle = title.trim().slice(0, LIMITS.noteTitle);
  const sanitizedBody = body.trim().slice(0, LIMITS.noteBody);
  const { data, error } = await supabase
    .from('past_paper_notes')
    .insert({ past_paper_id: pastPaperId, title: sanitizedTitle, body: sanitizedBody })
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
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const sanitizedTitle = title.trim().slice(0, LIMITS.noteTitle);
  const sanitizedBody = body.trim().slice(0, LIMITS.noteBody);
  const { error } = await supabase
    .from('past_paper_notes')
    .update({ title: sanitizedTitle, body: sanitizedBody, updated_at: new Date().toISOString() })
    .eq('id', noteId);
  if (error) throw error;
}

export async function deletePastPaperNote(noteId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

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

export async function deleteChapterConfidence(chapterId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase
    .from('chapter_confidence')
    .delete()
    .eq('user_id', user.id)
    .eq('chapter_id', chapterId);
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
  const sanitizedName = name.trim().slice(0, LIMITS.timerName);
  const sanitizedDuration = validateDurationSeconds(durationSeconds);
  const validModes: Array<TimerSession['mode']> = ['countdown', 'stopwatch'];
  if (!validModes.includes(mode)) throw new Error('Mode must be countdown or stopwatch');

  const { data, error } = await supabase
    .from('study_timer_sessions')
    .insert({
      subject_id: subjectId,
      name: sanitizedName,
      duration_seconds: sanitizedDuration,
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
