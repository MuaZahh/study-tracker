/**
 * Service layer for study plan CRUD operations.
 *
 * All Supabase queries for the study_plans table live here.
 * Uses immutable update patterns — never mutates the tasks array in place.
 */

import { supabase, SUPABASE_ANON_KEY } from '@/src/lib/supabase';
import { PlanTask, StudyPlan } from '@/src/types/database';
import { todayLocal } from '@/src/lib/dates';

// ── Types ───────────────────────────────────────────────────────────────────

export interface StudentContext {
  subjects: { name: string; exam_date: string | null; readiness_pct: number }[];
  yesterday_completed: number;
  yesterday_total: number;
  streak: number;
  weakest_subject: string;
}

export interface EnhancedPlanResult {
  tasks: PlanTask[];
  dailyMessage: string;
}

// ── Queries ─────────────────────────────────────────────────────────────────

export async function fetchTodaysPlan(): Promise<StudyPlan | null> {
  const today = todayLocal();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('study_plans')
    .select('*')
    .eq('user_id', user.id)
    .eq('plan_date', today)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    user_id: data.user_id,
    plan_date: data.plan_date,
    tasks: data.tasks as PlanTask[],
    ai_enhanced: data.ai_enhanced,
    daily_message: data.daily_message,
    created_at: data.created_at,
  };
}

// ── Mutations ───────────────────────────────────────────────────────────────

export async function savePlan(planDate: string, tasks: PlanTask[]): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase
    .from('study_plans')
    .upsert(
      {
        user_id: user.id,
        plan_date: planDate,
        tasks,
      },
      { onConflict: 'user_id,plan_date' },
    );

  if (error) throw error;
}

export async function updateTaskCompletion(
  planDate: string,
  taskId: string,
  completed: boolean,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Read current plan
  const { data, error: fetchError } = await supabase
    .from('study_plans')
    .select('tasks')
    .eq('user_id', user.id)
    .eq('plan_date', planDate)
    .single();

  if (fetchError) throw fetchError;
  if (!data) throw new Error('Plan not found for the given date');

  const currentTasks = data.tasks as PlanTask[];

  // Immutable update: build new array with the toggled task
  const updatedTasks = currentTasks.map((task) =>
    task.id === taskId ? { ...task, completed } : task,
  );

  const { error: updateError } = await supabase
    .from('study_plans')
    .update({ tasks: updatedTasks })
    .eq('user_id', user.id)
    .eq('plan_date', planDate);

  if (updateError) throw updateError;
}

// ── AI Enhancement ──────────────────────────────────────────────────────────

export async function enhancePlanWithAI(
  tasks: PlanTask[],
  studentContext: StudentContext,
): Promise<EnhancedPlanResult> {
  // Refresh session to get a valid JWT
  const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
  if (sessionError || !session) {
    throw new Error('Session expired. Please sign in again.');
  }

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/enhance-study-plan`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'apikey': SUPABASE_ANON_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ tasks, student_context: studentContext }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? 'AI enhancement failed. Please try again.');
  }

  const data = await response.json();
  // Map snake_case from Edge Function to camelCase PlanTask fields
  const mappedTasks: PlanTask[] = (data.tasks ?? []).map((t: any) => ({
    ...t,
    coachingNote: t.coaching_note ?? t.coachingNote ?? undefined,
    studyTechnique: t.study_technique ?? t.studyTechnique ?? undefined,
  }));
  return {
    tasks: mappedTasks,
    dailyMessage: (data.daily_message ?? data.dailyMessage ?? '') as string,
  };
}

export async function saveEnhancedPlan(
  planDate: string,
  tasks: PlanTask[],
  dailyMessage: string,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase
    .from('study_plans')
    .upsert(
      {
        user_id: user.id,
        plan_date: planDate,
        tasks,
        ai_enhanced: true,
        daily_message: dailyMessage,
      },
      { onConflict: 'user_id,plan_date' },
    );

  if (error) throw error;
}
