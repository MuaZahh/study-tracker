#!/usr/bin/env node
/**
 * generate-hook.mjs
 *
 * Generates the Seedance hook clip for a Recall pain-point angle via Together AI.
 *
 * Pipeline:
 *   1. Look up Seedance prompt for the chosen angle
 *   2. Submit t2v generation job to Together AI
 *   3. Poll until complete
 *   4. Download the mp4 to out/videos/<angle-id>/hook.mp4
 *   5. Write metadata.json with all captions and demo instructions
 *
 * The hook.mp4 is the first 2–3s of the final video.
 * For the full video, add your screen recording as the middle section
 * and stitch with ffmpeg (see stitch-video.mjs).
 *
 * Usage:
 *   node scripts/video/generate-hook.mjs --angle decision-fatigue
 *   node scripts/video/generate-hook.mjs --angle all
 *   node scripts/video/generate-hook.mjs --angle fake-confidence --dry-run
 *
 * Env (set in .env or shell):
 *   TOGETHER_API_KEY   — required, your Together AI key
 *   VIDEO_MODEL        — optional, default: black-forest-labs/FLUX.1-schnell (image)
 *                        set to seedance model name when available in your account
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";
import { VIDEO_PROMPTS, getPrompt } from "./prompts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_ROOT = path.join(MARKETING_ROOT, "out", "videos");

// ─── Config ──────────────────────────────────────────────────────────────────

const TOGETHER_API_BASE = "https://api.together.xyz/v1";

// Default model — override via VIDEO_MODEL env var
// Together AI Seedance 1.0 Lite (t2v): bytedance/Seedance1-Lite
// Together AI Seedance 1.0 Pro (t2v): bytedance/Seedance1-Pro
const DEFAULT_VIDEO_MODEL = "bytedance/Seedance1-Lite";

// Video params for TikTok (9:16 vertical, short hook clip)
const VIDEO_CONFIG = {
  width: 768,
  height: 1280,
  num_frames: 81, // ~3.4s at 24fps — Seedance outputs fixed frame counts
  fps: 24,
};

// Polling interval and max wait
const POLL_INTERVAL_MS = 5_000;
const MAX_POLL_ATTEMPTS = 60; // 5 min max

// ─── Env loading ──────────────────────────────────────────────────────────────

function loadEnv() {
  const envPath = path.join(MARKETING_ROOT, ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split("\n");
    for (const line of lines) {
      const match = line.match(/^([A-Z_]+)\s*=\s*(.+)$/);
      if (match) {
        process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
      }
    }
  }
}

function requireEnv(key) {
  const val = process.env[key];
  if (!val) {
    console.error(`❌ Missing env var: ${key}`);
    console.error(`   Add it to recall-marketing/.env or export it in your shell`);
    console.error(`   Example: TOGETHER_API_KEY=your_key_here`);
    process.exit(1);
  }
  return val;
}

// ─── HTTP helpers ─────────────────────────────────────────────────────────────

function togetherRequest(method, endpoint, body, apiKey) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: "api.together.xyz",
      path: `/v1${endpoint}`,
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            reject(new Error(`Together AI ${res.statusCode}: ${JSON.stringify(parsed)}`));
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Together AI non-JSON response (${res.statusCode}): ${data}`));
        }
      });
    });

    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    const get = (u) => {
      https.get(u, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          file.close();
          return get(res.headers.location);
        }
        res.pipe(file);
        file.on("finish", () => file.close(resolve));
      }).on("error", (err) => {
        fs.unlink(destPath, () => {});
        reject(err);
      });
    };
    get(url);
  });
}

// ─── Together AI video generation ────────────────────────────────────────────

async function submitVideoJob(prompt, model, apiKey, dryRun) {
  if (dryRun) {
    console.log(`  [dry-run] Would POST to Together AI with model: ${model}`);
    console.log(`  [dry-run] Prompt: "${prompt.slice(0, 80)}..."`);
    return { id: "dry-run-job-id" };
  }

  console.log(`  Submitting to Together AI (${model})...`);
  const response = await togetherRequest("POST", "/video/generation", {
    model,
    prompt,
    ...VIDEO_CONFIG,
  }, apiKey);

  if (!response.id) {
    throw new Error(`No job id in response: ${JSON.stringify(response)}`);
  }

  console.log(`  Job submitted: ${response.id}`);
  return response;
}

async function pollJobUntilDone(jobId, apiKey, dryRun) {
  if (dryRun) {
    console.log(`  [dry-run] Would poll job ${jobId} until complete`);
    return { status: "completed", output: { url: "https://example.com/hook.mp4" } };
  }

  for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt++) {
    const job = await togetherRequest("GET", `/video/generation/${jobId}`, null, apiKey);

    const status = job.status ?? "unknown";
    const elapsed = Math.round((attempt * POLL_INTERVAL_MS) / 1000);
    process.stdout.write(`\r  Polling (${elapsed}s): ${status}...   `);

    if (status === "completed" || status === "succeeded") {
      process.stdout.write("\n");
      return job;
    }

    if (status === "failed" || status === "error" || status === "cancelled") {
      process.stdout.write("\n");
      throw new Error(`Job ${jobId} ${status}: ${JSON.stringify(job.error ?? job)}`);
    }

    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  throw new Error(`Job ${jobId} timed out after ${MAX_POLL_ATTEMPTS} attempts`);
}

function extractVideoUrl(job) {
  // Together AI returns output.url or output[0].url or choices[0].video_url
  const out = job.output;
  if (!out) throw new Error(`No output in job: ${JSON.stringify(job)}`);
  if (typeof out.url === "string") return out.url;
  if (Array.isArray(out) && out[0]?.url) return out[0].url;
  if (Array.isArray(job.choices) && job.choices[0]?.video_url) return job.choices[0].video_url;
  throw new Error(`Cannot find video URL in job output: ${JSON.stringify(out)}`);
}

// ─── Per-angle generation ─────────────────────────────────────────────────────

async function generateHook(prompt, model, apiKey, dryRun) {
  const outDir = path.join(OUT_ROOT, prompt.id);
  fs.mkdirSync(outDir, { recursive: true });

  const hookPath = path.join(outDir, "hook.mp4");
  const metaPath = path.join(outDir, "metadata.json");

  console.log(`\n🎬 Angle: ${prompt.angle} (${prompt.id})`);
  console.log(`   Hook caption: "${prompt.hookCaption}"`);
  console.log(`   Prompt: "${prompt.seedancePrompt.slice(0, 60)}..."`);

  // Submit job
  const job = await submitVideoJob(prompt.seedancePrompt, model, apiKey, dryRun);

  // Poll
  const completedJob = await pollJobUntilDone(job.id, apiKey, dryRun);

  // Download
  if (!dryRun) {
    const videoUrl = extractVideoUrl(completedJob);
    console.log(`  Downloading hook clip...`);
    await downloadFile(videoUrl, hookPath);
    console.log(`  ✓ saved ${path.relative(MARKETING_ROOT, hookPath)}`);
  } else {
    console.log(`  [dry-run] Would download to ${path.relative(MARKETING_ROOT, hookPath)}`);
  }

  // Write metadata
  const metadata = {
    id: prompt.id,
    angle: prompt.angle,
    generatedAt: new Date().toISOString(),
    model,
    videoConfig: VIDEO_CONFIG,
    content: {
      seedancePrompt: prompt.seedancePrompt,
      hookCaption: prompt.hookCaption,
      mirrorBeat: prompt.mirrorBeat,
      reframeBeat: prompt.reframeBeat,
      demoCaption: prompt.demoCaption,
      demoWorkflow: prompt.demoWorkflow,
      payCaption: prompt.payCaption,
    },
    files: {
      hook: "hook.mp4",
      stitched: "final.mp4 (run stitch-video.mjs after adding screen recording)",
    },
    nextSteps: [
      "Record screen capture of the demo workflow listed in content.demoWorkflow",
      "Save as screen-recording.mp4 in this directory",
      "Run: node scripts/video/stitch-video.mjs --angle " + prompt.id,
    ],
  };

  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2));
  console.log(`  ✓ metadata.json written`);
  if (!dryRun) {
    console.log(`\n  Next: record screen-recording.mp4 then run stitch-video.mjs`);
  }
}

// ─── Args ─────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, dryRun: false, listAngles: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--list") args.listAngles = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node generate-hook.mjs --angle <id|all> [--dry-run]\n\n" +
        "  --angle <id>   Generate hook clip for this angle\n" +
        "  --angle all    Generate hook clips for all angles\n" +
        "  --dry-run      Print plan without calling Together AI\n" +
        "  --list         Show available angle ids\n\n" +
        "  Costs (Together AI):\n" +
        "    Seedance 1.0 Lite: ~$0.14/video\n" +
        "    Seedance 1.0 Pro:  ~$0.57/video\n\n" +
        "  Set TOGETHER_API_KEY in recall-marketing/.env"
      );
      process.exit(0);
    }
  }
  return args;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  loadEnv();

  const args = parseArgs();

  if (args.listAngles) {
    console.log("Available angles:");
    VIDEO_PROMPTS.forEach((p) => console.log(`  ${p.id.padEnd(25)} — ${p.angle}`));
    return;
  }

  if (!args.angle) {
    console.error("❌ --angle <id|all> is required");
    console.error("   Run with --list to see available angles");
    process.exit(1);
  }

  const apiKey = args.dryRun ? "dry-run" : requireEnv("TOGETHER_API_KEY");
  const model = process.env.VIDEO_MODEL ?? DEFAULT_VIDEO_MODEL;

  const targets = args.angle === "all"
    ? VIDEO_PROMPTS
    : [getPrompt(args.angle)];

  const costPerVideo = model.includes("Pro") ? 0.57 : 0.14;
  const totalCost = (targets.length * costPerVideo).toFixed(2);

  console.log(`\n🎬 Recall Hook Generator`);
  console.log(`   Model: ${model}`);
  console.log(`   Angles: ${targets.map((p) => p.id).join(", ")}`);
  console.log(`   Estimated cost: $${totalCost} (~$${costPerVideo}/video)`);
  console.log(`   Output: out/videos/`);
  if (args.dryRun) console.log(`   Mode: DRY RUN`);

  for (const prompt of targets) {
    await generateHook(prompt, model, apiKey, args.dryRun);
  }

  if (!args.dryRun) {
    console.log(`\n✅ Done. Hook clips saved to out/videos/`);
    console.log(`   Each folder: hook.mp4 + metadata.json`);
    console.log(`   Next: add screen-recording.mp4 then run stitch-video.mjs`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
