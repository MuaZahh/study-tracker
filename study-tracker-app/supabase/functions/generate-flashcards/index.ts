import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ── Types ───────────────────────────────────────────────────────────────────

interface RequestBody {
  type: "text" | "pdf";
  content?: string;
  pdf_base64?: string;
  subject_name: string;
  chapter_name: string;
  card_count?: number;
}

interface FlashcardPair {
  front: string;
  back: string;
  distractors?: string[];
}

// ── Constants ───────────────────────────────────────────────────────────────

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://xsapgtmbbtszqisaktpu.supabase.co",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const RATE_LIMIT_SECONDS = 10;
const MONTHLY_FREE_CREDITS = 5;
const PRO_MONTHLY_CAP = 40;
const DEFAULT_CARD_COUNT = 50;
const MIN_CARD_COUNT = 1;
const MAX_CARD_COUNT = 50;
const MAX_TEXT_LENGTH = 50_000;       // ~12k tokens
const MAX_NAME_LENGTH = 100;
const MAX_PDF_BASE64_LENGTH = 28_000_000; // ~20MB raw
const OPENAI_MODEL = "gpt-5-nano";
const OPENAI_MAX_OUTPUT_TOKENS = 8192;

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

const SYSTEM_PROMPT = `You are an expert flashcard creator for students.

RULES:
- Generate flashcards from the content the user provides. Base all questions and answers on the provided material.
- The subject and chapter names give context for difficulty level — but generate cards from the CONTENT, not from the names alone.
- Generate as many high-quality flashcards as the content supports. Aim for comprehensive coverage of the material — do not stop early if there is more content to cover.
- If the provided content is random characters, keyboard mashing, or completely meaningless gibberish (not real words or sentences), return an empty JSON array: []
- If the content is real study material (even if it doesn't match the subject/chapter name), generate flashcards from it.

Card format:
- Each flashcard covers ONE atomic concept.
- "front": a clear, specific question.
- "back": a concise answer (1-3 sentences), based on the provided material.
- "distractors": an array of exactly 3 plausible but WRONG answers to the "front" question. These must be:
  - The same type/format as the correct "back" answer
  - Related to the same topic (not random unrelated concepts)
  - Clearly wrong to someone who knows the material, but plausible to someone guessing
- Use the student's own terminology from the source.
- Skip trivial or obvious information.

Respond with ONLY a JSON array of {"front","back","distractors"} objects. No markdown, no explanation. If content is gibberish, respond with: []

Example: [{"front":"What is the powerhouse of the cell?","back":"Mitochondria","distractors":["Ribosome","Golgi apparatus","Endoplasmic reticulum"]}]`;

function parseCardsFromResponse(text: string): FlashcardPair[] | null {
  // Try direct parse first
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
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
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Could not parse
  }

  return null;
}

function validateCards(cards: unknown[]): FlashcardPair[] {
  const validated: FlashcardPair[] = [];
  for (const card of cards) {
    if (
      typeof card === "object" &&
      card !== null &&
      "front" in card &&
      "back" in card &&
      typeof (card as FlashcardPair).front === "string" &&
      typeof (card as FlashcardPair).back === "string" &&
      (card as FlashcardPair).front.trim().length > 0 &&
      (card as FlashcardPair).back.trim().length > 0
    ) {
      // Extract distractors if present and valid (array of 3 strings)
      const raw = card as Record<string, unknown>;
      let distractors: string[] | undefined;
      if (
        Array.isArray(raw.distractors) &&
        raw.distractors.length === 3 &&
        raw.distractors.every((d: unknown) => typeof d === "string" && (d as string).trim().length > 0)
      ) {
        distractors = (raw.distractors as string[]).map((d) => d.trim());
      }

      validated.push({
        front: (card as FlashcardPair).front.trim(),
        back: (card as FlashcardPair).back.trim(),
        ...(distractors ? { distractors } : {}),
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

  const { type, content, pdf_base64, subject_name, chapter_name } = body;
  const cardCount = Math.min(
    Math.max(body.card_count ?? DEFAULT_CARD_COUNT, MIN_CARD_COUNT),
    MAX_CARD_COUNT,
  );

  if (!type || !["text", "pdf"].includes(type)) {
    return jsonResponse(
      { error: 'Invalid type. Must be "text" or "pdf".' },
      400,
    );
  }

  if (type === "text" && (!content || content.trim().length === 0)) {
    return jsonResponse({ error: "Content is required for text input." }, 400);
  }
  if (type === "text" && content && content.length > MAX_TEXT_LENGTH) {
    return jsonResponse({ error: "Content is too long. Maximum 50,000 characters." }, 400);
  }

  if (type === "pdf" && (!pdf_base64 || pdf_base64.length === 0)) {
    return jsonResponse({ error: "PDF base64 data is required for PDF input." }, 400);
  }
  if (type === "pdf" && pdf_base64 && pdf_base64.length > MAX_PDF_BASE64_LENGTH) {
    return jsonResponse({ error: "PDF is too large. Maximum 20MB." }, 413);
  }

  if (!subject_name || subject_name.trim().length === 0) {
    return jsonResponse({ error: "Subject name is required." }, 400);
  }
  if (subject_name.length > MAX_NAME_LENGTH) {
    return jsonResponse({ error: "Subject name is too long." }, 400);
  }

  if (!chapter_name || chapter_name.trim().length === 0) {
    return jsonResponse({ error: "Chapter name is required." }, 400);
  }
  if (chapter_name.length > MAX_NAME_LENGTH) {
    return jsonResponse({ error: "Chapter name is too long." }, 400);
  }

  // ── Rate Limiting ─────────────────────────────────────────────────────

  const { data: lastGen } = await supabase
    .from("ai_generations")
    .select("created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastGen?.created_at) {
    const secondsSinceLast = (Date.now() - new Date(lastGen.created_at).getTime()) / 1000;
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

  // Pro users: check monthly generation cap
  if (proActive) {
    const now = new Date();
    const monthStart = new Date(now.getUTCFullYear(), now.getUTCMonth(), 1).toISOString();
    const { count, error: countError } = await supabase
      .from("ai_generations")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", monthStart);

    if (!countError && (count ?? 0) >= PRO_MONTHLY_CAP) {
      return jsonResponse(
        { error: `You've reached your monthly limit of ${PRO_MONTHLY_CAP} generations. Purchase credit packs for more.` },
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
    // Try monthly credits first, fall back to purchased credits.
    const { data: monthlyOk } = await supabase.rpc("deduct_ai_credit", { target_user_id: user.id });

    if (monthlyOk) {
      refundTarget = "monthly";
    } else {
      const { data: purchasedOk } = await supabase.rpc("deduct_purchased_credit", { target_user_id: user.id });

      if (purchasedOk) {
        refundTarget = "purchased";
      } else {
        return jsonResponse(
          { error: "No credits remaining. Purchase more credits or subscribe to Recall+ to continue." },
          402,
        );
      }
    }
  }

  // ── Credit Refund Helper ─────────────────────────────────────────────

  async function refundCreditIfDeducted(): Promise<void> {
    if (!refundTarget) return;
    try {
      const rpcName = refundTarget === "monthly"
        ? "refund_ai_credit"
        : "refund_purchased_credit";
      const { error } = await supabase.rpc(rpcName, { target_user_id: user!.id });
      if (error) throw error;
    } catch {
      // Best-effort refund — log but don't block the error response
      console.error("Failed to refund credit for user:", user!.id);
    }
  }

  // ── Build OpenAI API Request ──────────────────────────────────────────

  // Subject/chapter context goes in user turn (not system prompt) to prevent prompt injection
  const contextPrefix = `Generate as many flashcards as the content supports (up to ${MAX_CARD_COUNT}).\nSubject: ${subject_name.trim()}\nChapter: ${chapter_name.trim()}\n\n`;

  const userContent =
    type === "text"
      ? [{ type: "input_text" as const, text: contextPrefix + content!.trim() }]
      : [
          { type: "input_text" as const, text: contextPrefix + "Generate flashcards from this PDF document." },
          {
            type: "input_file" as const,
            filename: "study-material.pdf",
            file_data: `data:application/pdf;base64,${pdf_base64!}`,
          },
        ];

  const openaiRequestBody = {
    model: OPENAI_MODEL,
    max_output_tokens: OPENAI_MAX_OUTPUT_TOKENS,
    reasoning: { effort: "minimal" },
    instructions: SYSTEM_PROMPT,
    input: [{ role: "user", content: userContent }],
  };

  // ── Call OpenAI API (with one retry on malformed JSON) ────────────────

  let cards: FlashcardPair[] = [];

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
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI service is temporarily unavailable. Please try again later." },
        503,
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!openaiResponse.ok) {
      const openaiError = await openaiResponse.json().catch(() => ({}));
      console.error("[generate-flashcards] OpenAI API error:", openaiResponse.status, JSON.stringify(openaiError));
      const status = openaiResponse.status;
      await refundCreditIfDeducted();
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
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned an empty response. Please try again." },
        422,
      );
    }

    const parsed = parseCardsFromResponse(responseText);
    if (!parsed) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned malformed data. Please try again." },
        422,
      );
    }

    cards = validateCards(parsed);
    if (cards.length > 0) break;

    if (attempt === 0) continue;
  }

  if (cards.length === 0) {
    await refundCreditIfDeducted();
    return jsonResponse(
      { error: "No valid flashcards could be generated. Please try different content or paste the text directly." },
      422,
    );
  }

  // ── Log Generation ────────────────────────────────────────────────────

  const { error: logError } = await supabase.from("ai_generations").insert({
    user_id: user.id,
    card_count: cards.length,
    input_type: type,
  });

  if (logError) {
    console.error("Failed to log AI generation:", logError.message);
    return jsonResponse({ error: "Failed to record generation. Please try again." }, 500);
  }

  // ── Return Cards ──────────────────────────────────────────────────────

  return jsonResponse({ cards }, 200);
});
