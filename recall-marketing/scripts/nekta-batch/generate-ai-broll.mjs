#!/usr/bin/env node
/**
 * Generate a hook MP4 via Together AI video API, then save under ai-broll/hooks/
 * using the filename from hook.hookBackgroundFile in videos.json.
 *
 * Prerequisites:
 *   - TOGETHER_API_KEY in .env (scripts/nekta-batch/.env or recall-marketing/.env)
 *   - Video row has hook.hookBackgroundFile (e.g. my-hook.mp4)
 *
 * Usage:
 *   npm run ugc:generate-ai-broll -- --id 1
 *   npm run ugc:generate-ai-broll -- --id 1 --dry-run
 *   npm run ugc:generate-ai-broll -- --id 1 --model vidu/vidu-2.0 --prompt "..."
 *
 * Pricing: per completed video, model-dependent — see https://www.together.ai/pricing
 * Docs: https://docs.together.ai/docs/videos-overview
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VIDEOS_JSON = path.join(__dirname, "videos.json");
const HOOKS_DIR = path.join(__dirname, "ai-broll", "hooks");
const TOGETHER_VIDEOS = "https://api.together.ai/v2/videos";

function loadEnvFiles() {
  for (const p of [
    path.join(__dirname, ".env"),
    path.join(__dirname, "..", "..", ".env"),
  ]) {
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, "utf8");
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const m = t.match(/^(?:export\s+)?([\w]+)=(.*)$/);
      if (!m) continue;
      let val = m[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[m[1]] === undefined && val) process.env[m[1]] = val;
    }
  }
}

function parseArgs(argv) {
  let id = null;
  let dryRun = false;
  let model = null;
  let prompt = null;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--id") id = Number(argv[++i]);
    else if (argv[i] === "--dry-run") dryRun = true;
    else if (argv[i] === "--model") model = argv[++i];
    else if (argv[i] === "--prompt") prompt = argv[++i];
  }
  return { id, dryRun, model, prompt };
}

function buildCreatePayload(model, prompt, videoSpec) {
  /** Vertical UGC; tweak per model via https://docs.together.ai/docs/videos-overview */
  const isWan = model.startsWith("Wan-AI/");
  const base = isWan
    ? {
        model,
        prompt,
        resolution: process.env.TOGETHER_VIDEO_RESOLUTION || "720P",
        ratio: process.env.TOGETHER_VIDEO_RATIO || "9:16",
        seconds: String(process.env.TOGETHER_VIDEO_SECONDS || "5"),
        generate_audio: false,
      }
    : {
        model,
        prompt,
        width: Number(process.env.TOGETHER_VIDEO_WIDTH) || 1080,
        height: Number(process.env.TOGETHER_VIDEO_HEIGHT) || 1920,
      };
  const sec = process.env.TOGETHER_VIDEO_SECONDS;
  if (sec && !isWan) base.seconds = String(sec);

  const custom = videoSpec.hook?.togetherVideoOptions;
  if (custom && typeof custom === "object") {
    Object.assign(base, custom);
  }
  if (process.env.TOGETHER_SKIP_DIMENSIONS === "1") {
    delete base.width;
    delete base.height;
  }
  return base;
}

async function togetherCreateVideo(apiKey, body) {
  const r = await fetch(TOGETHER_VIDEOS, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(`Together POST /v2/videos ${r.status}: ${text}`);
  }
  return JSON.parse(text);
}

async function togetherRetrieveVideo(apiKey, jobId) {
  const r = await fetch(`${TOGETHER_VIDEOS}/${jobId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(`Together GET /v2/videos/${jobId} ${r.status}: ${text}`);
  }
  return JSON.parse(text);
}

async function pollUntilComplete(apiKey, jobId) {
  const intervalMs = Number(process.env.TOGETHER_POLL_MS) || 10_000;
  const maxAttempts = Number(process.env.TOGETHER_POLL_MAX) || 120;
  for (let i = 0; i < maxAttempts; i++) {
    const job = await togetherRetrieveVideo(apiKey, jobId);
    const st = job.status;
    process.stderr.write(`Together video ${jobId} … ${st}\n`);
    if (st === "completed") return job;
    if (st === "failed" || st === "cancelled") {
      throw new Error(
        `Together video ${st}: ${JSON.stringify(job.error ?? job.info ?? job)}`,
      );
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Together video ${jobId} still running after ${maxAttempts} polls; increase TOGETHER_POLL_MAX`,
  );
}

async function downloadVideo(url, dest) {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error(`Video download ${r.status} from Together output URL`);
  }
  const buf = Buffer.from(await r.arrayBuffer());
  await fs.promises.writeFile(dest, buf);
}

async function generateForTogether({ apiKey, model, prompt, videoSpec, outPath }) {
  const body = buildCreatePayload(model, prompt, videoSpec);
  const created = await togetherCreateVideo(apiKey, body);
  const jobId = created.id;
  if (!jobId) {
    throw new Error(`Unexpected create response: ${JSON.stringify(created)}`);
  }
  const done = await pollUntilComplete(apiKey, jobId);
  const videoUrl = done.outputs?.video_url;
  if (!videoUrl) {
    throw new Error(`No outputs.video_url: ${JSON.stringify(done)}`);
  }
  const cost = done.outputs?.cost;
  if (cost != null) {
    process.stderr.write(`Together video cost (API): ${cost}\n`);
  }
  await downloadVideo(videoUrl, outPath);
}

async function main() {
  loadEnvFiles();
  const { id, dryRun, model: modelArg, prompt: promptArg } = parseArgs(
    process.argv,
  );
  if (!id || Number.isNaN(id)) {
    console.error(
      "Usage: generate-ai-broll.mjs --id <videoId> [--dry-run] [--model id] [--prompt \"...\"]",
    );
    process.exit(1);
  }

  const apiKey =
    process.env.TOGETHER_API_KEY?.trim() ||
    process.env.TOGETHER_AI_API_KEY?.trim();
  if (!apiKey && !dryRun) {
    console.error(
      "Set TOGETHER_API_KEY in .env (see ai-broll/README.md). Use --dry-run to preview only.",
    );
    process.exit(1);
  }

  const videos = JSON.parse(fs.readFileSync(VIDEOS_JSON, "utf8"));
  const spec = videos.find((v) => v.id === id);
  if (!spec) {
    console.error("No video with id", id);
    process.exit(1);
  }

  const rel = spec.hook?.hookBackgroundFile;
  if (!rel || !String(rel).trim()) {
    console.error(
      `Video ${id} has no hook.hookBackgroundFile; set one in videos.json`,
    );
    process.exit(1);
  }

  const model =
    modelArg ||
    process.env.TOGETHER_VIDEO_MODEL ||
    "Wan-AI/wan2.7-t2v";

  const prompt =
    promptArg ||
    spec.hook?.aiVideoPrompt ||
    process.env.AI_BROLL_PROMPT ||
    `Vertical phone selfie UGC. Young student, stressed but relatable, soft natural light. No readable text on screen. PG. Scene matches: ${spec.title}. ${String(spec.hook.text).slice(0, 400)}`;

  const outPath = path.join(HOOKS_DIR, path.basename(rel));

  console.log("Video:", id, spec.title);
  console.log("Model:", model);
  console.log("Out:", outPath);
  console.log(
    "Prompt preview:",
    prompt.slice(0, 140) + (prompt.length > 140 ? "…" : ""),
  );

  if (dryRun) {
    console.log("[dry-run] skip API");
    return;
  }

  fs.mkdirSync(HOOKS_DIR, { recursive: true });
  await generateForTogether({
    apiKey,
    model,
    prompt,
    videoSpec: spec,
    outPath,
  });
  console.log("Wrote", outPath);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
