import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ── Types ───────────────────────────────────────────────────────────────────

interface RequestBody {
  study_data: Record<string, unknown>;
  /** Narrow slice for clustering — weak-card fronts & paper excerpts (optional). */
  patterns_context?: Record<string, unknown> | null;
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

interface ConceptClusterPatternRow {
  id: string;
  label: string;
  subject_id: string;
  subject_name_hint: string;
  chapter_ids: string[];
  chapter_name_hints: string[];
  flashcard_ids: string[];
  evidence: string;
}

interface PaperRecurringThemeRow {
  id: string;
  theme: string;
  subject_ids: string[];
  paper_count: number;
  evidence: string;
  action_key: string;
  primary_subject_id: string | null;
}

interface InsightPatternsPayload {
  concept_clusters: ConceptClusterPatternRow[];
  paper_recurring_themes: PaperRecurringThemeRow[];
}

// ── Constants ───────────────────────────────────────────────────────────────

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://xsapgtmbbtszqisaktpu.supabase.co",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_PAYLOAD_BYTES = 50_000;
const MAX_TOTAL_REQUEST_BYTES = 110_000;
const RATE_LIMIT_SECONDS = 10;
const MONTHLY_FREE_CREDITS = 5;
const PRO_WEEKLY_INSIGHT_CAP = 4;
const OPENAI_MODEL = "gpt-5-nano";
const OPENAI_MAX_OUTPUT_TOKENS = 4096;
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

const SYSTEM_PROMPT = `You produce ONLY "what to do next" coaching from the student's data. No open-ended chat. No tutoring dialogue. Output is a short checklist the app can attach to buttons.

Tone: calm, respectful, teenage-friendly — like a coach who READ their numbers.

TITLE rules (≤60 chars):
- Start with an imperative verb: Do / Run / Spend / Open / Start / Knock out / Finish / Attack / Dial in / Tick off / Fix / Tighten / Clear
- Name the PRIMARY subject/chapter/card situation using words from STUDY_SNAPSHOT_JSON (proper nouns as they appear).
- No questions in the title. No clichés ("crush", "grind", "level up") as standalone title.

STRICT bans — violating ANY of these disqualifies an insight (rewrite or drop it entirely):
A) Thin calendar / naming fluff: NEVER make the headline hinge on exam date alone, countdown, or naming the awarding body (Cambridge/OCR/AQA/IB etc.). Phrases like "date in sight", "exam creeping up", "[board name] countdown" are DISABLED unless the insight is mostly about fixing a weakest chapter/mode with specifics — and EVEN THEN prefer omitting exam_date from the TITLE.
B) Voyeur/pep talk: NEVER "keep going:", "You've got momentum", "stay consistent" as the main point without naming a countable thing they did poorly or skipped.
C) Insider jargon — NEVER expose raw JSON field names or dev tokens in TITLE or DESCRIPTION. Forbidden examples: pct_correct, unknown, confidence 0/1/2 buckets as labels, distribution keys, stale, unseen_count, timer_hours_*, flashcard_summary, subjects[], gen_cards as a noun, slash-commands.

DESCRIPTION rules — EXACTLY 2 sentences each (no bullets, no Markdown):
1) WHY (evidence sentence): cite ≥1 concrete number FROM THE PAYLOAD but express it LIKE A STUDENT WOULD SAY IT — e.g. "You only get cards right ~33% on Equilibria" not "(pct_correct 33)"; "Immunity pile is untouched" instead of pct_correct unknown; "~1 of your 6 Bio cards hasn't been studied" instead of unseen_count.
2) WHAT (instruction sentence): prefixed literally with "Do this:" then comma-separated steps that MATCH action_key routes (tap targets in Recall: subject, Flashcards weak pile / Learn chapter / Today's plan / Timer / Past papers).

HIGHLIGHT rules (optional — include when sentence 1 has a crisp stat to surface):
- When present: value MUST echo a NUMBER from sentence 1 (same unit). Omit entirely if no clean stat.

ACTION rules:
- Every insight SHOULD have action non-null unless an insight is unsupported by data — then SKIP that insight entirely rather than emitting calendar fluff + view_todays_plan.
- action_key MUST match what sentence 2 tells them to tap.
- Prefer study_chapter, deep_practice, review_weak_cards, view_past_papers, generate_cards over view_todays_plan when chapter/subject specificity exists.

CATEGORIES — use sparingly so each card feels earned:
- motivation: ONLY for a HARD metric they already ACHIEVED OR can measure this week FROM PAYLOAD — e.g. streak days, mastery count, PB, timer totals. NEVER motivation that is purely "exam is coming".
- exam_readiness: tie to weakest chapter/paper score/timer block — concrete next block, NOT date-only urgence.

Coverage:
- 4–6 insights; span categories; prioritize 2× priority 1–2 when signals show neglect / cramming spike / unseen pile / skew to one mode only.
- Use exam_date in sentence 2 timing ONLY IF it narrows WHICH weak task to attack today — never as the lone insight storyline.

Fewer insights (2–3) only if STUDY_SNAPSHOT_JSON is genuinely thin.

Return ONLY valid JSON with EXACTLY these top-level keys: "insights" (array), "patterns" (object).


PATTERNS (second job — concise, factual; no guesses):
Patterns object MUST be present:
"patterns": {"concept_clusters": [...], "paper_recurring_themes": [...]}
- If extra section "PATTERNS_CONTEXT JSON" appeared in user message WITH weak_cards/paper_signals arrays, analyse it; OTHERWISE both arrays MUST be exactly [] — no invented themes.

concept_clusters rules (≤8 rows):
- Every row synthesises ONE underlying topic that appears ACROSS MULTIPLE chapters for the SAME subject inside weak_cards excerpts.
- "id": uuid string; "label" ≤54 chars concise concept name — not a chapter title cut/paste unless necessary.
- "subject_id"/"subject_name_hint": MUST match payloads.
- "chapter_ids": UNIQUE array length ≥ 2 chapter UUID strings that BOTH exist under that subject in STUDY SNAPSHOT chapters list.
- "chapter_name_hints": parallel array of SAME length — human-readable names echoing STUDY SNAPSHOT / patterns_context wording.
- "flashcard_ids": length ≥ 3 EVERY id MUST be listed verbatim in weak_cards items for THAT subject inside PATTERNS_CONTEXT.
- "evidence": 1 sentence with ≥1 NUMBER (card counts/wrong_totals/confidence %) taken from STUDY_SNAPSHOT_OR_PATTERNS_CONTEXT.

paper_recurring_themes rules (≤8 rows):
- Each row groups a RECURRING exam struggle using difficult_chapters and/or notes_preview lines across ≥2 DIFFERENT paper entries referenced in patterns_context/paper_signals AND/OR difficult_chapters that repeat similarly.
- "theme" ≤70 chars actionable label.
- "subject_ids": non-empty list of UUIDs from STUDY_SNAPSHOT subjects that materially touch that theme’s papers/snippets.
- "paper_count": integer ≥ 2 truthful from how many DISTINCT (year,session[,paper]) entries you leaned on inside patterns_context/paper_signals ONLY.
- "evidence": 1 sentence naming ≥2 paper sessions (year+session shorthand) cited from patterns_context/paper_signals payloads.
- "action_key": one of view_past_papers | deep_practice | open_subject | generate_cards — must mirror what they'd tap next after reading evidence.
- "primary_subject_id": uuid for main CTA (must belong to subject_ids; non-null whenever action routes to a subject screen).

insights array unchanged format (highlight may be null or omitted when no crisp stat; action should usually be non-null):
{"insights":[{"id":"<uuid>","category":"<category>","title":"<≤60 chars imperative>","description":"<sentence1 evidence><space><sentence2 Do this: ...>","priority":1,"highlight":{"value":"62%","label":"weak"},"action":{"action_key":"<key>","subject_id":"<uuid or null>"},"subject_ids":["..."]}]}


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

Data cheat sheet — translate THESE into normal words in output (never quoted field keys):
- Per-chapter "how often cards are marked right" (~% recall on that pile)
- How many unseen / barely studied vs strong cards overall
- Time on timer last 7d vs earlier / gaps since last revision
- Mode mix — if only flashcards logged, urge Learn/Match WHERE data shows weakest chapter names
- Past paper scores if present — name year/session plainly

Insight shapes (must stay concrete — pick from real weakest signals first):
- Weakest TWO chapters BY recall % WITH named subjects
- Unseen backlog with counts + shortest path (which subject/chapter to open first)
- Mode monoculture → name specific chapter pair to try Learn/Match after
- Past paper slump with next paper TIME block + Timer CTA — not countdown pep
`;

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

    // Parse highlight (optional — UI uses title/description; cache rows may have null)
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

interface PatternWhitelist {
  subject_ids: Set<string>;
  chapters_by_subject: Map<string, Set<string>>;
  flashcard_ids_by_subject: Map<string, Set<string>>;
}

function buildPatternWhitelist(
  studyData: Record<string, unknown>,
  patternsContext: Record<string, unknown> | null | undefined,
): PatternWhitelist {
  const subject_ids = new Set<string>();
  const chapters_by_subject = new Map<string, Set<string>>();
  const subjects = (studyData.subjects as Array<Record<string, unknown>> | undefined) ?? [];
  for (const sub of subjects) {
    const sid = sub.subject_id;
    if (typeof sid !== "string") continue;
    subject_ids.add(sid);
    const chSet = new Set<string>();
    const chapters = (sub.chapters as Array<Record<string, unknown>> | undefined) ?? [];
    for (const ch of chapters) {
      const cid = ch.chapter_id;
      if (typeof cid === "string") chSet.add(cid);
    }
    chapters_by_subject.set(sid, chSet);
  }

  const flashcard_ids_by_subject = new Map<string, Set<string>>();
  const wc = patternsContext?.weak_cards as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(wc)) {
    for (const blk of wc) {
      const sid = blk.subject_id;
      const items = blk.items as unknown[] | undefined;
      if (typeof sid !== "string" || !Array.isArray(items)) continue;
      const bucket = flashcard_ids_by_subject.get(sid) ?? new Set<string>();
      for (const it of items) {
        if (typeof it !== "object" || it === null) continue;
        const fid = (it as Record<string, unknown>).id;
        if (typeof fid === "string") bucket.add(fid);
      }
      flashcard_ids_by_subject.set(sid, bucket);
    }
  }

  return { subject_ids, chapters_by_subject, flashcard_ids_by_subject };
}

function validateInsightPatterns(
  raw: unknown,
  whitelist: PatternWhitelist,
): InsightPatternsPayload {
  const empty: InsightPatternsPayload = {
    concept_clusters: [],
    paper_recurring_themes: [],
  };
  if (typeof raw !== "object" || raw === null) return empty;
  const p = raw as Record<string, unknown>;

  // ── Concept clusters ──
  const clustersOut: ConceptClusterPatternRow[] = [];
  const rawClusters = p.concept_clusters;
  if (Array.isArray(rawClusters)) {
    for (const row of rawClusters) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      if (
        typeof r.id !== "string" ||
        typeof r.label !== "string" ||
        typeof r.subject_id !== "string" ||
        typeof r.subject_name_hint !== "string" ||
        typeof r.evidence !== "string"
      ) {
        continue;
      }
      if (!whitelist.subject_ids.has(r.subject_id)) continue;

      const chIdsRaw = Array.isArray(r.chapter_ids)
        ? (r.chapter_ids as unknown[]).filter((id): id is string => typeof id === "string")
        : [];
      const chHints = Array.isArray(r.chapter_name_hints)
        ? (r.chapter_name_hints as unknown[]).filter((s): s is string => typeof s === "string")
        : [];
      const cardIds = Array.isArray(r.flashcard_ids)
        ? (r.flashcard_ids as unknown[]).filter((id): id is string => typeof id === "string")
        : [];

      const chAllowed = whitelist.chapters_by_subject.get(r.subject_id) ?? new Set<string>();
      const chFiltered = [...new Set(chIdsRaw)].filter((id) => chAllowed.has(id));
      if (chFiltered.length < 2) continue;

      const cardAllowed = whitelist.flashcard_ids_by_subject.get(r.subject_id) ?? new Set<string>();
      const cardsFiltered = [...new Set(cardIds)].filter((id) => cardAllowed.has(id));
      if (cardsFiltered.length < 3) continue;

      clustersOut.push({
        id: r.id.slice(0, 40),
        label: r.label.trim().slice(0, 55),
        subject_id: r.subject_id,
        subject_name_hint: r.subject_name_hint.trim().slice(0, 60),
        chapter_ids: chFiltered.slice(0, 12),
        chapter_name_hints: chHints.slice(0, chFiltered.length),
        flashcard_ids: cardsFiltered.slice(0, 40),
        evidence: r.evidence.trim().slice(0, 280),
      });
      if (clustersOut.length >= 8) break;
    }
  }

  // ── Paper recurring themes ──
  const themesOut: PaperRecurringThemeRow[] = [];
  const rawThemes = p.paper_recurring_themes;
  if (Array.isArray(rawThemes)) {
    for (const row of rawThemes) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      if (
        typeof r.id !== "string" ||
        typeof r.theme !== "string" ||
        typeof r.evidence !== "string" ||
        typeof r.action_key !== "string"
      ) {
        continue;
      }
      if (!VALID_ACTION_KEYS.has(r.action_key)) continue;

      const subjIds = Array.isArray(r.subject_ids)
        ? (r.subject_ids as unknown[]).filter((id): id is string => typeof id === "string")
        : [];
      const subjFiltered = [...new Set(subjIds)].filter((id) => whitelist.subject_ids.has(id));
      if (subjFiltered.length === 0) continue;

      const pc =
        typeof r.primary_subject_id === "string" && whitelist.subject_ids.has(r.primary_subject_id)
          ? r.primary_subject_id
          : subjFiltered[0] ?? null;

      let paperCount =
        typeof r.paper_count === "number" && Number.isFinite(r.paper_count)
          ? Math.round(r.paper_count)
          : 0;
      if (paperCount < 2) continue;

      // Subject-scoped routing actions need a UUID
      const needsSid = r.action_key !== "view_todays_plan" && r.action_key !== "start_timer" &&
        r.action_key !== "view_home";
      if (needsSid && !pc) continue;

      themesOut.push({
        id: r.id.slice(0, 40),
        theme: r.theme.trim().slice(0, 70),
        subject_ids: subjFiltered.slice(0, 8),
        paper_count: paperCount,
        evidence: r.evidence.trim().slice(0, 280),
        action_key: r.action_key,
        primary_subject_id: needsSid ? pc : null,
      });
      if (themesOut.length >= 8) break;
    }
  }

  return { concept_clusters: clustersOut, paper_recurring_themes: themesOut };
}

function tryParseJSONObject(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : null;
  } catch {
    /* fall through */
  }
  const cleaned = text
    .replace(/^```(?:json)?\s*\n?/m, "")
    .replace(/\n?```\s*$/m, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function parseUnifiedFromResponse(
  text: string,
  whitelist: PatternWhitelist,
): { insights: AIInsight[]; patterns: InsightPatternsPayload } | null {
  const obj = tryParseJSONObject(text);
  if (!obj) return null;
  const validatedInsights = validateInsights(obj);
  if (!validatedInsights) return null;
  const patternsPayload = validateInsightPatterns(obj.patterns, whitelist);
  return { insights: validatedInsights, patterns: patternsPayload };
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

  const pc: Record<string, unknown> | null =
    body.patterns_context !== undefined && body.patterns_context !== null
      ? body.patterns_context as Record<string, unknown>
      : null;

  if (pc !== null && typeof pc !== "object") {
    return jsonResponse({ error: "patterns_context invalid" }, 400);
  }

  const studyDataStr = JSON.stringify(body.study_data);
  if (studyDataStr.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ error: "Study data too large" }, 400);
  }

  const canonicalRequest = JSON.stringify({
    study_data: body.study_data,
    patterns_context: pc,
  });
  if (canonicalRequest.length > MAX_TOTAL_REQUEST_BYTES) {
    return jsonResponse({ error: "Combined request payload too large" }, 400);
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

  const dataHash = await computeHash(canonicalRequest);

  const patternWhitelist = buildPatternWhitelist(body.study_data, pc ?? undefined);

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
    const cachedPatternsRaw = cachedRow.insight_patterns as Record<string, unknown> | null;
    let patternsLegacy: InsightPatternsPayload = {
      concept_clusters: [],
      paper_recurring_themes: [],
    };
    if (cachedPatternsRaw && typeof cachedPatternsRaw === "object") {
      const cc = cachedPatternsRaw.concept_clusters as ConceptClusterPatternRow[] | undefined;
      const tt = cachedPatternsRaw.paper_recurring_themes as PaperRecurringThemeRow[] | undefined;
      patternsLegacy = {
        concept_clusters: Array.isArray(cc) ? cc : [],
        paper_recurring_themes: Array.isArray(tt) ? tt : [],
      };
    }
    return jsonResponse(
      {
        generated_at: cachedRow.generated_at,
        insights: cachedRow.insights,
        patterns: patternsLegacy,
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

  const userMessage =
    `Analyze STUDY_SNAPSHOT_JSON and any PATTERNS_CONTEXT_JSON attached below. Produce the unified JSON bundle required by SYSTEM instructions.${preferencesStr}` +
    `\n\nSTUDY_SNAPSHOT_JSON:\n${studyDataStr}` +
    (pc ? `\n\nPATTERNS_CONTEXT_JSON:\n${JSON.stringify(pc)}` : "");

  const openaiRequestBody = {
    model: OPENAI_MODEL,
    max_output_tokens: OPENAI_MAX_OUTPUT_TOKENS,
    reasoning: { effort: "minimal" },
    instructions: SYSTEM_PROMPT,
    input: userMessage,
  };

  // ── Call OpenAI API (with one retry on malformed JSON) ────────────────

  let insights: AIInsight[] = [];
  let patternsOut: InsightPatternsPayload = {
    concept_clusters: [],
    paper_recurring_themes: [],
  };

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

    const parsedUnified = parseUnifiedFromResponse(responseText, patternWhitelist);
    if (!parsedUnified) {
      if (attempt === 0) continue;
      await refundCreditsIfDeducted();
      return jsonResponse(
        { error: "Failed to generate insights. Please try again." },
        422,
      );
    }

    insights = parsedUnified.insights;
    patternsOut = parsedUnified.patterns;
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
      insight_patterns: patternsOut,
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
      patterns: patternsOut,
      data_hash: dataHash,
      cached: false,
    },
    200,
  );
});
