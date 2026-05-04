import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// -- Types --------------------------------------------------------------------

interface PlanTask {
  [key: string]: unknown;
}

interface StudentContext {
  subjects: {
    name: string;
    exam_date: string | null;
    readiness_pct: number;
  }[];
  yesterday_completed: number;
  yesterday_total: number;
  streak: number;
  weakest_subject: string;
}

interface RequestBody {
  tasks: PlanTask[];
  student_context: StudentContext;
}

interface EnhancedTask extends PlanTask {
  coaching_note: string;
  study_technique: string;
}

interface EnhanceResponse {
  tasks: EnhancedTask[];
  daily_message: string;
}

// -- Constants ----------------------------------------------------------------

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FREE_MONTHLY_LIMIT = 5;
const MAX_TASKS = 10;
const OPENAI_MODEL = "gpt-5-nano";
const OPENAI_MAX_OUTPUT_TOKENS = 2048;

// -- Helpers ------------------------------------------------------------------

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `You are a supportive study coach for a student preparing for exams.

You will receive a daily study plan (list of tasks) and student context. Your job:
1. Reorder tasks for optimal cognitive load (don't start with the hardest task)
2. Add a short "coaching_note" to each task (1 sentence, encouraging, specific to their data)
3. Add a "study_technique" to each task (1 sentence, practical advice for HOW to study this)
4. Write a "daily_message" (1-2 sentences, personalized encouragement based on their recent performance)

Respond with ONLY valid JSON:
{
  "tasks": [{ ...originalTaskFields, "coaching_note": "...", "study_technique": "..." }],
  "daily_message": "..."
}`;

function parseEnhanceResponse(text: string): EnhanceResponse | null {
  // Try direct parse first
  try {
    const parsed = JSON.parse(text);
    if (parsed && Array.isArray(parsed.tasks) && typeof parsed.daily_message === "string") {
      return parsed;
    }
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
    if (parsed && Array.isArray(parsed.tasks) && typeof parsed.daily_message === "string") {
      return parsed;
    }
  } catch {
    // Could not parse
  }

  return null;
}

function validateStudentContext(ctx: unknown): ctx is StudentContext {
  if (typeof ctx !== "object" || ctx === null) return false;
  const c = ctx as Record<string, unknown>;

  if (!Array.isArray(c.subjects)) return false;
  if (typeof c.yesterday_completed !== "number") return false;
  if (typeof c.yesterday_total !== "number") return false;
  if (typeof c.streak !== "number") return false;
  if (typeof c.weakest_subject !== "string") return false;

  for (const sub of c.subjects) {
    if (typeof sub !== "object" || sub === null) return false;
    const s = sub as Record<string, unknown>;
    if (typeof s.name !== "string") return false;
    if (s.exam_date !== null && typeof s.exam_date !== "string") return false;
    if (typeof s.readiness_pct !== "number") return false;
  }

  return true;
}

function validateEnhancedTasks(tasks: unknown[]): EnhancedTask[] {
  const validated: EnhancedTask[] = [];
  for (const task of tasks) {
    if (
      typeof task === "object" &&
      task !== null &&
      "coaching_note" in task &&
      "study_technique" in task &&
      typeof (task as EnhancedTask).coaching_note === "string" &&
      typeof (task as EnhancedTask).study_technique === "string" &&
      (task as EnhancedTask).coaching_note.trim().length > 0 &&
      (task as EnhancedTask).study_technique.trim().length > 0
    ) {
      validated.push({
        ...(task as EnhancedTask),
        coaching_note: (task as EnhancedTask).coaching_note.trim(),
        study_technique: (task as EnhancedTask).study_technique.trim(),
      });
    }
  }
  return validated;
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

// -- Main Handler -------------------------------------------------------------

Deno.serve(async (req: Request): Promise<Response> => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // -- Auth -------------------------------------------------------------------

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

  // -- Parse & Validate Body --------------------------------------------------

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const { tasks, student_context } = body;

  if (!Array.isArray(tasks) || tasks.length === 0) {
    return jsonResponse({ error: "Tasks must be a non-empty array." }, 400);
  }

  if (tasks.length > MAX_TASKS) {
    return jsonResponse(
      { error: `Tasks array exceeds maximum of ${MAX_TASKS} items.` },
      400,
    );
  }

  if (!validateStudentContext(student_context)) {
    return jsonResponse(
      {
        error:
          "Invalid student_context. Required fields: subjects (array), yesterday_completed (number), yesterday_total (number), streak (number), weakest_subject (string).",
      },
      400,
    );
  }

  // -- Rate Limit & Credits Check ---------------------------------------------

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const { count, error: countError } = await supabase
    .from("ai_generations")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", monthStart.toISOString());

  if (countError) {
    return jsonResponse({ error: "Failed to check rate limit." }, 500);
  }

  const freeGenerationsUsed = count ?? 0;
  let creditDeducted: "monthly" | "purchased" | null = null;

  if (freeGenerationsUsed >= FREE_MONTHLY_LIMIT) {
    // Free tier exhausted -- attempt to deduct a credit via atomic RPC.
    // Try monthly credits first, fall back to purchased credits.
    const { data: monthlyOk } = await supabase.rpc("deduct_ai_credit", { target_user_id: user.id });

    if (monthlyOk) {
      creditDeducted = "monthly";
    } else {
      const { data: purchasedOk } = await supabase.rpc("deduct_purchased_credit", { target_user_id: user.id });

      if (purchasedOk) {
        creditDeducted = "purchased";
      } else {
        return jsonResponse(
          {
            error:
              "No credits remaining. Purchase more credits or subscribe to Recall+ to continue.",
          },
          402,
        );
      }
    }
  }

  // -- Credit Refund Helper ---------------------------------------------------

  async function refundCreditIfDeducted(): Promise<void> {
    if (!creditDeducted) return;
    try {
      const rpcName = creditDeducted === "monthly"
        ? "refund_ai_credit"
        : "refund_purchased_credit";
      const { error } = await supabase.rpc(rpcName, { target_user_id: user!.id });
      if (error) throw error;
    } catch {
      console.error("Failed to refund credit for user:", user!.id);
    }
  }

  // -- Build OpenAI API Request -----------------------------------------------

  const userMessage = JSON.stringify({
    tasks,
    student_context,
  });

  const openaiRequestBody = {
    model: OPENAI_MODEL,
    max_output_tokens: OPENAI_MAX_OUTPUT_TOKENS,
    reasoning: { effort: "minimal" },
    instructions: SYSTEM_PROMPT,
    input: userMessage,
  };

  // -- Call OpenAI API (with one retry on malformed JSON) ---------------------

  let enhanceResult: EnhanceResponse | null = null;
  const controller = new AbortController();
  const abortTimeout = setTimeout(() => controller.abort(), 55000);

  for (let attempt = 0; attempt < 2; attempt++) {
    let openaiResponse: Response;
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
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI service is temporarily unavailable. Please try again later." },
        503,
      );
    }

    if (!openaiResponse.ok) {
      const status = openaiResponse.status;
      if (status === 429 || status >= 500) {
        await refundCreditIfDeducted();
        return jsonResponse(
          { error: "AI service is temporarily unavailable. Please try again later." },
          503,
        );
      }
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI generation failed. Please try again." },
        500,
      );
    }

    const openaiData = await openaiResponse.json();
    const responseText = extractTextFromOpenAIResponse(openaiData);

    if (!responseText) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned an empty response. Please try again." },
        422,
      );
    }

    const parsed = parseEnhanceResponse(responseText);
    if (!parsed) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned malformed data. Please try again." },
        422,
      );
    }

    const validatedTasks = validateEnhancedTasks(parsed.tasks);
    if (validatedTasks.length === 0) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned no valid enhanced tasks. Please try again." },
        422,
      );
    }

    enhanceResult = {
      tasks: validatedTasks,
      daily_message: parsed.daily_message.trim(),
    };
    break;
  }

  clearTimeout(abortTimeout);

  if (!enhanceResult) {
    await refundCreditIfDeducted();
    return jsonResponse(
      { error: "Failed to enhance study plan. Please try again." },
      422,
    );
  }

  // -- Log Generation ---------------------------------------------------------

  const { error: logError } = await supabase.from("ai_generations").insert({
    user_id: user.id,
    card_count: enhanceResult.tasks.length,
    input_type: "study_plan",
  });

  if (logError) {
    console.error("Failed to log AI generation:", logError.message);
    return jsonResponse(
      { error: "Failed to record generation. Please try again." },
      500,
    );
  }

  // -- Return Enhanced Plan ---------------------------------------------------

  return jsonResponse(
    { tasks: enhanceResult.tasks, daily_message: enhanceResult.daily_message },
    200,
  );
});
