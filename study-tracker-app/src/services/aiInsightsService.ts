import * as Sentry from '@sentry/react-native';
import { supabase, SUPABASE_ANON_KEY } from '@/src/lib/supabase';
import type { AggregatedStudyData, PatternsContextPayload } from '@/src/lib/insightDataAggregator';

// ── Types ───────────────────────────────────────────────────────────────────

export type { AIInsight } from '@/src/types/aiInsights';
import type { AIInsight } from '@/src/types/aiInsights';
import type {
  ConceptClusterPattern,
  InsightPatternsPayload,
  PaperWeakThemePattern,
} from '@/src/types/aiInsightPatterns';

export interface AIInsightsResponse {
  readonly generated_at: string;
  readonly insights: readonly AIInsight[];
  readonly patterns: InsightPatternsPayload;
  readonly data_hash: string;
  readonly cached: boolean;
}

const EMPTY_PATTERNS: InsightPatternsPayload = {
  concept_clusters: [],
  paper_recurring_themes: [],
};

function normalizeInsightPatterns(raw: unknown): InsightPatternsPayload {
  if (!raw || typeof raw !== 'object') return EMPTY_PATTERNS;
  const o = raw as Record<string, unknown>;
  const cc = o.concept_clusters;
  const pt = o.paper_recurring_themes;
  const clusters: ConceptClusterPattern[] = Array.isArray(cc)
    ? (cc as unknown[]).flatMap((row): ConceptClusterPattern[] => {
        if (!row || typeof row !== 'object') return [];
        const r = row as Record<string, unknown>;
        if (
          typeof r.id !== 'string' ||
          typeof r.label !== 'string' ||
          typeof r.subject_id !== 'string' ||
          typeof r.subject_name_hint !== 'string' ||
          typeof r.evidence !== 'string' ||
          !Array.isArray(r.chapter_ids) ||
          !Array.isArray(r.chapter_name_hints) ||
          !Array.isArray(r.flashcard_ids)
        ) {
          return [];
        }
        return [
          {
            id: r.id,
            label: r.label,
            subject_id: r.subject_id,
            subject_name_hint: r.subject_name_hint,
            chapter_ids: [...r.chapter_ids].filter((x): x is string => typeof x === 'string'),
            chapter_name_hints: [...r.chapter_name_hints].filter((x): x is string => typeof x === 'string'),
            flashcard_ids: [...r.flashcard_ids].filter((x): x is string => typeof x === 'string'),
            evidence: r.evidence,
          },
        ];
      })
    : [];
  const themes: PaperWeakThemePattern[] = Array.isArray(pt)
    ? (pt as unknown[]).flatMap((row): PaperWeakThemePattern[] => {
        if (!row || typeof row !== 'object') return [];
        const r = row as Record<string, unknown>;
        if (
          typeof r.id !== 'string' ||
          typeof r.theme !== 'string' ||
          typeof r.evidence !== 'string' ||
          typeof r.action_key !== 'string' ||
          typeof r.paper_count !== 'number' ||
          !Array.isArray(r.subject_ids)
        ) {
          return [];
        }
        const primary =
          typeof r.primary_subject_id === 'string' ? r.primary_subject_id : null;
        return [
          {
            id: r.id,
            theme: r.theme,
            subject_ids: [...r.subject_ids].filter((x): x is string => typeof x === 'string'),
            paper_count: r.paper_count,
            evidence: r.evidence,
            action_key: r.action_key as PaperWeakThemePattern['action_key'],
            primary_subject_id: primary,
          },
        ];
      })
    : [];
  return {
    concept_clusters: clusters,
    paper_recurring_themes: themes,
  };
}

interface GeneratePreferences {
  readonly examDate?: string | null;
  readonly board?: string | null;
}

// ── Service ─────────────────────────────────────────────────────────────────

/**
 * Call the generate-ai-insights Edge Function.
 * Costs 2 credits (or free for Recall+ subscribers, capped at 4/week).
 */
export async function generateAIInsights(
  studyData: AggregatedStudyData,
  patternsContext: PatternsContextPayload | null,
  preferences: GeneratePreferences,
): Promise<AIInsightsResponse> {
  if (__DEV__) console.log('[aiInsightsService] generateAIInsights called');

  // refreshSession ensures we have a valid, non-expired token
  const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
  if (sessionError || !session) {
    if (__DEV__) console.error('[aiInsightsService] Session refresh failed:', sessionError?.message);
    throw new Error('Session expired. Please sign in again.');
  }

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-ai-insights`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': SUPABASE_ANON_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        study_data: studyData,
        patterns_context: patternsContext,
        preferences: {
          exam_date: preferences.examDate ?? null,
          board: preferences.board ?? null,
        },
      }),
      signal: controller.signal,
    });
  } catch (networkErr) {
    // Distinguish timeout from generic network failure — a 60s abort usually
    // means the AI is slow, not a broken connection.
    if (networkErr instanceof Error && networkErr.name === 'AbortError') {
      if (__DEV__) console.warn('[aiInsightsService] Request timed out after 60s');
      throw new Error('Generation took too long. Please try again in a moment.');
    }
    if (__DEV__) console.warn('[aiInsightsService] Network error:', networkErr);
    throw new Error('Please check your internet connection and try again.');
  } finally {
    clearTimeout(timeout);
  }

  if (__DEV__) console.log('[aiInsightsService] Edge Function responded:', response.status);

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const serverMsg: string = body.error ?? '';
    const status = response.status;

    if (status === 402) {
      // Expected: credit/cap limits — warn, not error
      if (__DEV__) console.warn('[aiInsightsService] Credit limit reached:', serverMsg);
      if (serverMsg.includes('weekly limit') || serverMsg.includes('weekly insight')) {
        throw new Error(
          "You've reached your weekly insight limit (4/week). Purchase credit packs for more.",
        );
      }
      throw new Error(
        "You've used all your free generations this month. Purchase credits or subscribe to Recall+ for more.",
      );
    }

    if (status === 422) {
      // Expected: not enough study data — warn, not error
      if (__DEV__) console.warn('[aiInsightsService] Not enough study data (422):', serverMsg);
      throw new Error(
        serverMsg || 'Add more flashcards or past papers to get personalised insights.',
      );
    }

    if (status === 503) {
      // Expected: AI service busy — warn, not error
      if (__DEV__) console.warn('[aiInsightsService] AI service unavailable (503)');
      throw new Error('Our AI service is temporarily busy. Please try again in a moment.');
    }

    if (status === 401) {
      // Expected: JWT expired between refreshSession and fetch, or RLS change
      if (__DEV__) console.warn('[aiInsightsService] Session expired mid-request (401)');
      throw new Error('Your session expired. Please close this screen and sign in again.');
    }

    // Unexpected failure
    if (__DEV__) console.error('[aiInsightsService] Unexpected error response:', status, body);
    const unexpectedErr = new Error(serverMsg || 'AI generation failed. Please try again.');
    Sentry.captureException(unexpectedErr, { extra: { status, serverMsg } });
    throw unexpectedErr;
  }

  const data = await response.json();
  if (!data.insights || !Array.isArray(data.insights)) {
    throw new Error('Invalid response from server');
  }
  const patternsPayload = normalizeInsightPatterns(data.patterns);
  if (__DEV__) console.log('[aiInsightsService] Generated', data.insights.length, 'insights');

  return {
    generated_at: data.generated_at,
    insights: data.insights ?? [],
    patterns: patternsPayload,
    data_hash: data.data_hash,
    cached: data.cached ?? false,
  };
}

/**
 * Fetch cached insights from the user_ai_insights table.
 * Returns null if no non-expired row exists.
 * Zero credit cost -- reads only.
 */
export async function getCachedInsights(): Promise<AIInsightsResponse | null> {
  if (__DEV__) console.log('[aiInsightsService] getCachedInsights called');

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('user_ai_insights')
    .select('generated_at, insights, data_hash, insight_patterns')
    .eq('user_id', user.id)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (__DEV__) console.warn('[aiInsightsService] getCachedInsights error:', error.message);
    return null;
  }

  if (!data) return null;

  // Normalize cached insights — old rows may lack highlight/visual fields
  const rawInsights = (data.insights as Record<string, unknown>[]) ?? [];
  const normalized: AIInsight[] = rawInsights.map((raw) => ({
    id: (raw.id as string) ?? '',
    category: (raw.category as AIInsight['category']) ?? 'motivation',
    title: (raw.title as string) ?? '',
    description: (raw.description as string) ?? '',
    priority: (raw.priority as number) ?? 3,
    action: (raw.action as AIInsight['action']) ?? null,
    subject_ids: (raw.subject_ids as string[]) ?? [],
    highlight: (raw.highlight as AIInsight['highlight']) ?? null,
    visual: (raw.visual as AIInsight['visual']) ?? null,
  }));

  const patternsPayload = normalizeInsightPatterns(data.insight_patterns);

  return {
    generated_at: data.generated_at,
    insights: normalized,
    patterns: patternsPayload,
    data_hash: data.data_hash,
    cached: true,
  };
}
