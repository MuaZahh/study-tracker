import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ── Types ───────────────────────────────────────────────────────────────────

interface RequestBody {
  study_data: Record<string, unknown>;
  preferences?: {
    exam_date?: string | null;
    board?: string | null;
  };
}

interface InsightHighlight {
  value: string;
  label: string;
}

interface InsightVisual {
  type: 'progress_bar' | 'bar_chart' | 'stat_row' | 'none';
  data: Record<string, unknown> | null;
}

interface AIInsight {
  id: string;
  category: string;
  title: string;
  description: string;
  priority: number;
  action: {
    action_key: string;
    subject_id: string | null;
  } | null;
  subject_ids: string[];
  highlight: InsightHighlight | null;
  visual: InsightVisual | null;
}

// ── Constants ───────────────────────────────────────────────────────────────

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://xsapgtmbbtszqisaktpu.supabase.co",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_PAYLOAD_BYTES = 50_000;
const RATE_LIMIT_SECONDS = 10;
const MONTHLY_FREE_CREDITS = 5;
const PRO_WEEKLY_INSIGHT_CAP = 4;
const OPENAI_MODEL = "gpt-5-nano";
const OPENAI_MAX_OUTPUT_TOKENS = 2048;
const CACHE_DURATION_DAYS = 7;

// ── Helpers ─────────────────────────────────────────────────────────────────

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function computeHash(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(data));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ── System Prompt ───────────────────────────────────────────────────────────

const VALID_ACTION_KEYS = new Set([
  'review_weak_cards', 'study_new_cards', 'refresh_stale_cards',
  'finish_almost_mastered', 'quick_review', 'deep_practice', 'generate_cards',
  'try_learn', 'try_match', 'beat_match_pb', 'start_learn',
  'open_subject', 'study_chapter', 'view_past_papers',
  'view_todays_plan', 'start_timer', 'view_home',
]);

const SYSTEM_PROMPT = `You are a study coach. Analyze the student's data and return JSON with personalized insights.

Rules:
- Reference actual subject/chapter names and numbers from the data
- Be actionable: tell the student WHAT to do
- 2 sentences max per description
- Priority 1-2: urgent, 3: moderate, 4-5: positive/minor
- Include at least 1 motivational insight
- Fewer insights (2-3) if data is sparse
- Flashcard confidence: 0=unseen, 1=weak, 2=strong
- Generate 4-6 insights covering different categories

Return ONLY valid JSON:
{"insights":[{"id":"<uuid>","category":"<category>","title":"<max 60 chars>","description":"<2 sentences>","priority":1,"highlight":{"value":"62%","label":"mastered"},"action":{"action_key":"<key>","subject_id":"<uuid or null>"},"subject_ids":["..."]}]}

Categories: exam_readiness, study_pattern, priority, strategy, motivation

action_key must be one of:
- review_weak_cards: flashcard review for weak/struggling cards (needs subject_id)
- study_new_cards: study unseen/new flashcards (needs subject_id)
- refresh_stale_cards: review cards not studied recently (needs subject_id)
- finish_almost_mastered: review cards close to mastery (needs subject_id)
- quick_review: short flashcard session (needs subject_id)
- deep_practice: learn mode for deeper MCQ practice (needs subject_id)
- generate_cards: suggest generating flashcards for a chapter (needs subject_id)
- try_learn: suggest trying learn mode (needs subject_id)
- try_match: suggest trying match mode (needs subject_id)
- beat_match_pb: challenge personal best in match (needs subject_id)
- start_learn: start a learn session (needs subject_id)
- open_subject: navigate to subject detail (needs subject_id)
- study_chapter: focus on a specific chapter (needs subject_id)
- view_past_papers: check past paper progress (needs subject_id)
- view_todays_plan: go to today's study plan
- start_timer: start a timed study session
- view_home: go to dashboard

Insight ideas to consider (pick what fits the data):
- Weak/struggling flashcard terms needing review
- Unseen cards that have never been studied
- Stale cards going cold (not reviewed in 7+ days)
- Almost-mastered cards (1 more session to lock in)
- High error rate on specific chapters
- Chapters with zero flashcards (suggest generating)
- Confidence imbalance (most cards weak/unseen)
- Study mode variety (only using flashcards, never tried learn/match)
- Subject neglect (haven't studied in days)
- Study time imbalance across subjects
- Past paper score trends (improving, plateau, declining)
- Consistency streak celebrations
- Study hours dropping or cramming patterns
- Milestones (cards mastered, hours logged)
- Spaced repetition timing (cards due for review)

- highlight: key stat number shown on the card (required)
- action: navigation action or null. subject_id required for subject-specific keys, null for global keys
- subject_ids: related subject UUIDs from input data`;

// ── Validation ──────────────────────────────────────────────────────────────

function hasMinimumData(studyData: Record<string, unknown>): boolean {
  const subjects = studyData.subjects as Array<Record<string, unknown>> | undefined;
  if (!subjects || subjects.length === 0) return false;
  // Just need at least 1 subject — AI can give useful advice even with no flashcards/papers
  return true;
}

function validateInsights(parsed: unknown): AIInsight[] | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.insights)) return null;

  const validated: AIInsight[] = [];
  for (const item of obj.insights) {
    if (typeof item !== "object" || item === null) continue;
    const insight = item as Record<string, unknown>;
    if (
      typeof insight.id !== "string" ||
      typeof insight.category !== "string" ||
      typeof insight.title !== "string" ||
      typeof insight.description !== "string" ||
      typeof insight.priority !== "number"
    ) {
      continue;
    }

    const validCategories = [
      "exam_readiness",
      "study_pattern",
      "priority",
      "strategy",
      "motivation",
    ];
    if (!validCategories.includes(insight.category)) continue;

    let action: AIInsight["action"] = null;
    if (insight.action && typeof insight.action === "object") {
      const act = insight.action as Record<string, unknown>;
      if (
        typeof act.action_key === "string" &&
        VALID_ACTION_KEYS.has(act.action_key)
      ) {
        action = {
          action_key: act.action_key,
          subject_id: typeof act.subject_id === "string" ? act.subject_id : null,
        };
      }
    }

    const subjectIds = Array.isArray(insight.subject_ids)
      ? (insight.subject_ids as unknown[]).filter(
          (id): id is string => typeof id === "string",
        )
      : [];

    // Parse highlight
    let highlight: AIInsight["highlight"] = null;
    if (insight.highlight && typeof insight.highlight === "object") {
      const h = insight.highlight as Record<string, unknown>;
      if (typeof h.value === "string" && typeof h.label === "string") {
        highlight = { value: h.value, label: h.label };
      }
    }

    // Parse visual
    let visual: AIInsight["visual"] = null;
    if (insight.visual && typeof insight.visual === "object") {
      const v = insight.visual as Record<string, unknown>;
      const validTypes = ["progress_bar", "bar_chart", "stat_row", "none"];
      if (typeof v.type === "string" && validTypes.includes(v.type)) {
        visual = {
          type: v.type as InsightVisual["type"],
          data: (v.data as Record<string, unknown>) ?? null,
        };
      }
    }

    validated.push({
      id: insight.id as string,
      category: insight.category as string,
      title: (insight.title as string).slice(0, 60),
      description: insight.description as string,
      priority: Math.min(5, Math.max(1, Math.round(insight.priority as number))),
      action,
      subject_ids: subjectIds,
      highlight,
      visual,
    });
  }

  return validated.length > 0 ? validated : null;
}

function parseInsightsFromResponse(text: string): AIInsight[] | null {
  // Try direct parse
  try {
    const parsed = JSON.parse(text);
    return validateInsights(parsed);
  } catch {
    // Fall through to cleaning
  }

  // Strip markdown code fences
  const cleaned = text
    .replace(/^```(?:json)?\s*\n?/m, "")
    .replace(/\n?```\s*$/m, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return validateInsights(parsed);
  } catch {
    // Could not parse
  }

  return null;
}

function extractTextFromOpenAIResponse(data: Record<string, unknown>): string | null {
  if (typeof data.output_text === "string" && data.output_text.trim().length > 0) {
    return data.output_text;
  }

  const output = data.output;
  if (!Array.isArray(output)) return null;

  const textParts: string[] = [];
  for (const item of output) {
    if (typeof item !== "object" || item === null) continue;
    const content = (item as Record<string, unknown>).content;
    if (!Array.isArray(content)) continue;

    for (const block of content) {
      if (typeof block !== "object" || block === null) continue;
      const text = (block as Record<string, unknown>).text;
      if (typeof text === "string") textParts.push(text);
    }
  }

  return textParts.length > 0 ? textParts.join("\n") : null;
}

// ── Main Handler ────────────────────────────────────────────────────────────

Deno.serve(async (req: Request): Promise<Response> => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // ── Content-Type Validation ──────────────────────────────────────────────
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return jsonResponse({ error: "Content-Type must be application/json" }, 415);
  }

  // ── Auth ────────────────────────────────────────────────────────────────

  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Missing or invalid authorization" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openaiApiKey = Deno.env.get("OPENAI_API_KEY");

  if (!supabaseUrl || !serviceRoleKey || !openaiApiKey) {
    return jsonResponse({ error: "Server configuration error" }, 500);
  }

  const token = authHeader.replace("Bearer ", "");
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  // ── Parse & Validate Body ─────────────────────────────────────────────

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (!body.study_data || typeof body.study_data !== "object") {
    return jsonResponse({ error: "Study data is required" }, 400);
  }

  const studyDataStr = JSON.stringify(body.study_data);
  if (studyDataStr.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ error: "Study data too large" }, 400);
  }

  if (!hasMinimumData(body.study_data)) {
    return jsonResponse(
      {
        error:
          "Not enough study data for insights. Study more to unlock AI insights.",
      },
      422,
    );
  }

  // ── Compute Data Hash ─────────────────────────────────────────────────

  const dataHash = await computeHash(studyDataStr);

  // ── Check Cache ───────────────────────────────────────────────────────

  const { data: cachedRow } = await supabase
    .from("user_ai_insights")
    .select("*")
    .eq("user_id", user.id)
    .eq("data_hash", dataHash)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (cachedRow) {
    return jsonResponse(
      {
        generated_at: cachedRow.generated_at,
        insights: cachedRow.insights,
        data_hash: cachedRow.data_hash,
        cached: true,
      },
      200,
    );
  }

  // ── Rate Limiting ─────────────────────────────────────────────────────

  const { data: lastInsight } = await supabase
    .from("user_ai_insights")
    .select("created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastInsight?.created_at) {
    const secondsSinceLast = (Date.now() - new Date(lastInsight.created_at).getTime()) / 1000;
    if (secondsSinceLast < RATE_LIMIT_SECONDS) {
      return jsonResponse(
        { error: `Please wait ${Math.ceil(RATE_LIMIT_SECONDS - secondsSinceLast)} seconds before generating again.` },
        429,
      );
    }
  }

  // ── Credit Check & Deduction ──────────────────────────────────────────

  // Fetch profile
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_pro, pro_expires_at, ai_credits, purchased_credits, credits_reset_at")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return jsonResponse({ error: "Failed to check credit balance." }, 500);
  }

  // Check if user is a Recall+ subscriber
  const proActive =
    profile.is_pro &&
    (profile.pro_expires_at == null || new Date(profile.pro_expires_at) > new Date());

  // If pro but expired, deactivate (consistent state: both fields cleared)
  if (profile.is_pro && !proActive) {
    await supabase
      .from("profiles")
      .update({ is_pro: false, pro_expires_at: null })
      .eq("id", user.id);
  }

  // Pro users: check weekly insight generation cap
  if (proActive) {
    const now = new Date();
    const dayOfWeek = now.getUTCDay();
    const weekStart = new Date(now);
    weekStart.setUTCDate(weekStart.getUTCDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    weekStart.setUTCHours(0, 0, 0, 0);

    const { count, error: countError } = await supabase
      .from("user_ai_insights")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", weekStart.toISOString());

    if (!countError && (count ?? 0) >= PRO_WEEKLY_INSIGHT_CAP) {
      return jsonResponse(
        { error: `You've reached your weekly limit of ${PRO_WEEKLY_INSIGHT_CAP} insight generations. Purchase credit packs for more.` },
        402,
      );
    }
  }

  let refundTarget: "monthly" | "purchased" | null = null;

  if (!proActive) {
    // Check monthly reset: if credits_reset_at is in a previous month, reset ai_credits to 5
    const creditsResetAt = profile.credits_reset_at ? new Date(profile.credits_reset_at) : new Date(0);
    const now = new Date();
    const resetMonth = creditsResetAt.getUTCFullYear() * 12 + creditsResetAt.getUTCMonth();
    const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();

    if (resetMonth < currentMonth) {
      await supabase
        .from("profiles")
        .update({ ai_credits: MONTHLY_FREE_CREDITS, credits_reset_at: now.toISOString() })
        .eq("id", user.id);
    }

    // Atomic deduction via RPC — single UPDATE with WHERE guard, no read-then-write race.
    // Try monthly credits first (deduct 2), fall back to purchased credits.
    const { data: monthlyOk } = await supabase.rpc("deduct_ai_credits_2", { target_user_id: user.id });

    if (monthlyOk) {
      refundTarget = "monthly";
    } else {
      const { data: purchasedOk } = await supabase.rpc("deduct_purchased_credits_2", { target_user_id: user.id });

      if (purchasedOk) {
        refundTarget = "purchased";
      } else {
        return jsonResponse(
          { error: "Not enough credits. AI insights cost 2 credits. Purchase more credits or subscribe to Recall+ to continue." },
          402,
        );
      }
    }
  }

  // ── Credit Refund Helper ──────────────────────────────────────────────

  async function refundCreditsIfDeducted(): Promise<void> {
    if (!refundTarget) return;
    try {
      const rpcName = refundTarget === "monthly"
        ? "refund_ai_credits_2"
        : "refund_purchased_credits_2";
      // Single atomic refund of 2 credits
      const { error: refundErr } = await supabase.rpc(rpcName, { target_user_id: user!.id });
      if (refundErr) throw refundErr;
    } catch {
      console.error("Failed to refund credits for user:", user!.id);
    }
  }

  // ── Build OpenAI API Request ──────────────────────────────────────────

  // Validate and cap preference strings before interpolating into the prompt
  const examDate = typeof body.preferences?.exam_date === 'string' ? body.preferences.exam_date.slice(0, 20) : null;
  const board = typeof body.preferences?.board === 'string' ? body.preferences.board.slice(0, 50) : null;

  const preferencesStr = (examDate || board)
    ? `\n\nStudent preferences:\n- Exam date: ${examDate ?? "not set"}\n- Board: ${board ?? "not set"}`
    : "";

  const userMessage = `Analyze this student's study data and generate personalized insights.${preferencesStr}\n\nStudy data:\n${studyDataStr}`;

  const openaiRequestBody = {
    model: OPENAI_MODEL,
    max_output_tokens: OPENAI_MAX_OUTPUT_TOKENS,
    reasoning: { effort: "minimal" },
    instructions: SYSTEM_PROMPT,
    input: userMessage,
  };

  // ── Call OpenAI API (with one retry on malformed JSON) ────────────────

  let insights: AIInsight[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    let openaiResponse: Response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55_000); // 55s, under Edge Function limit
    try {
      openaiResponse = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openaiApiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(openaiRequestBody),
        signal: controller.signal,
      });
    } catch {
      await refundCreditsIfDeducted();
      return jsonResponse(
        { error: "AI service is temporarily unavailable. Please try again later." },
        503,
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!openaiResponse.ok) {
      const openaiError = await openaiResponse.json().catch(() => ({}));
      console.error(
        "[generate-ai-insights] OpenAI API error:",
        openaiResponse.status,
        JSON.stringify(openaiError),
      );
      await refundCreditsIfDeducted();
      const status = openaiResponse.status;
      if (status === 429 || status >= 500) {
        return jsonResponse(
          { error: "AI service is temporarily unavailable. Please try again later." },
          503,
        );
      }
      return jsonResponse(
        { error: "AI generation failed. Please try again." },
        500,
      );
    }

    const openaiData = await openaiResponse.json();
    const responseText = extractTextFromOpenAIResponse(openaiData);

    if (!responseText) {
      if (attempt === 0) continue;
      await refundCreditsIfDeducted();
      return jsonResponse(
        { error: "AI returned an empty response. Please try again." },
        422,
      );
    }

    const parsed = parseInsightsFromResponse(responseText);
    if (!parsed) {
      if (attempt === 0) continue;
      await refundCreditsIfDeducted();
      return jsonResponse(
        { error: "Failed to generate insights. Please try again." },
        422,
      );
    }

    insights = parsed;
    break;
  }

  if (insights.length === 0) {
    await refundCreditsIfDeducted();
    return jsonResponse(
      { error: "Failed to generate insights. Please try again." },
      422,
    );
  }

  // ── Store in Database ─────────────────────────────────────────────────

  const generatedAt = new Date().toISOString();
  const expiresAt = new Date(
    Date.now() + CACHE_DURATION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  // Prune expired rows only — keep history for weekly Pro caps and auditing.
  await supabase
    .from("user_ai_insights")
    .delete()
    .eq("user_id", user.id)
    .lt("expires_at", new Date().toISOString());

  const { error: insertError } = await supabase
    .from("user_ai_insights")
    .insert({
      user_id: user.id,
      generated_at: generatedAt,
      expires_at: expiresAt,
      insights,
      data_hash: dataHash,
      credits_spent: proActive ? 0 : 2,
    });

  if (insertError) {
    console.error("[generate-ai-insights] Insert error:", insertError.message);
    await refundCreditsIfDeducted();
    return jsonResponse(
      { error: "Failed to save insights. Please try again." },
      500,
    );
  }

  // ── Return Response ───────────────────────────────────────────────────

  return jsonResponse(
    {
      generated_at: generatedAt,
      insights,
      data_hash: dataHash,
      cached: false,
    },
    200,
  );
});
