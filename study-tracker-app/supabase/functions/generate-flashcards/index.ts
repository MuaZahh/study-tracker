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
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FREE_MONTHLY_LIMIT = 5;
const DEFAULT_CARD_COUNT = 12;
const MIN_CARD_COUNT = 1;
const MAX_CARD_COUNT = 30;
const MAX_TEXT_LENGTH = 50_000;       // ~12k tokens
const MAX_NAME_LENGTH = 100;
const MAX_PDF_BASE64_LENGTH = 28_000_000; // ~20MB raw
const CLAUDE_MODEL = "claude-sonnet-4-20250514";
const CLAUDE_MAX_TOKENS = 4096;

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

// ── Main Handler ────────────────────────────────────────────────────────────

Deno.serve(async (req: Request): Promise<Response> => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // ── Auth ────────────────────────────────────────────────────────────────

  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Missing or invalid authorization" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const claudeApiKey = Deno.env.get("CLAUDE_API_KEY");

  if (!supabaseUrl || !serviceRoleKey || !claudeApiKey) {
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

  // ── Rate Limit & Credits Check ───────────────────────────────────────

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
  let creditDeducted = false;

  if (freeGenerationsUsed >= FREE_MONTHLY_LIMIT) {
    // Free tier exhausted — attempt to use a credit
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("ai_credits")
      .eq("id", user.id)
      .single();

    if (profileError) {
      return jsonResponse({ error: "Failed to check credit balance." }, 500);
    }

    if ((profile?.ai_credits ?? 0) <= 0) {
      return jsonResponse(
        {
          error:
            "No free generations or credits remaining. Purchase more credits to continue.",
        },
        402,
      );
    }

    // Deduct 1 credit atomically (WHERE guard prevents going negative)
    const { data: updated, error: deductError } = await supabase
      .from("profiles")
      .update({ ai_credits: profile.ai_credits - 1 })
      .eq("id", user.id)
      .gt("ai_credits", 0)
      .select("ai_credits")
      .single();

    if (deductError || !updated) {
      return jsonResponse(
        {
          error:
            "No free generations or credits remaining. Purchase more credits to continue.",
        },
        402,
      );
    }

    creditDeducted = true;
  }

  // ── Credit Refund Helper ─────────────────────────────────────────────

  async function refundCreditIfDeducted(): Promise<void> {
    if (!creditDeducted) return;
    try {
      // Read current balance and add 1 back
      const { data: curr } = await supabase
        .from("profiles")
        .select("ai_credits")
        .eq("id", user!.id)
        .single();
      if (curr) {
        await supabase
          .from("profiles")
          .update({ ai_credits: curr.ai_credits + 1 })
          .eq("id", user!.id);
      }
    } catch {
      // Best-effort refund — log but don't block the error response
      console.error("Failed to refund credit for user:", user!.id);
    }
  }

  // ── Build Claude API Request ──────────────────────────────────────────

  // Subject/chapter context goes in user turn (not system prompt) to prevent prompt injection
  const contextPrefix = `Generate ${cardCount} flashcards.\nSubject: ${subject_name.trim()}\nChapter: ${chapter_name.trim()}\n\n`;

  const userContent =
    type === "text"
      ? [{ type: "text" as const, text: contextPrefix + content!.trim() }]
      : [
          { type: "text" as const, text: contextPrefix + "Generate flashcards from this PDF document." },
          {
            type: "document" as const,
            source: {
              type: "base64" as const,
              media_type: "application/pdf" as const,
              data: pdf_base64!,
            },
          },
        ];

  const claudeRequestBody = {
    model: CLAUDE_MODEL,
    max_tokens: CLAUDE_MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userContent }],
  };

  // ── Call Claude API (with one retry on malformed JSON) ────────────────

  let cards: FlashcardPair[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    let claudeResponse: Response;
    try {
      claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": claudeApiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-beta": "pdfs-2024-09-25",
          "content-type": "application/json",
        },
        body: JSON.stringify(claudeRequestBody),
      });
    } catch {
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI service is temporarily unavailable. Please try again later." },
        503,
      );
    }

    if (!claudeResponse.ok) {
      const claudeError = await claudeResponse.json().catch(() => ({}));
      console.error("[generate-flashcards] Claude API error:", claudeResponse.status, JSON.stringify(claudeError));
      const status = claudeResponse.status;
      await refundCreditIfDeducted();
      if (status === 529 || status >= 500) {
        return jsonResponse(
          { error: "AI service is temporarily unavailable. Please try again later.", debug: claudeError },
          503,
        );
      }
      return jsonResponse(
        { error: "AI generation failed. Please try again.", debug: claudeError },
        500,
      );
    }

    const claudeData = await claudeResponse.json();
    console.log("[generate-flashcards] Claude response:", JSON.stringify(claudeData).substring(0, 500));
    const textBlock = claudeData.content?.find(
      (b: { type: string }) => b.type === "text",
    );

    if (!textBlock?.text) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned an empty response. Please try again.", debug_response: JSON.stringify(claudeData.content?.map((b: any) => b.type)).substring(0, 200) },
        422,
      );
    }
    console.log("[generate-flashcards] Claude text (first 200):", textBlock.text.substring(0, 200));

    const parsed = parseCardsFromResponse(textBlock.text);
    if (!parsed) {
      if (attempt === 0) continue;
      await refundCreditIfDeducted();
      return jsonResponse(
        { error: "AI returned malformed data. Please try again.", debug_response: textBlock.text.substring(0, 300) },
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
      { error: "No valid flashcards could be generated. Please try different content or paste the text directly.", debug_response: "cards array was empty after validation" },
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
