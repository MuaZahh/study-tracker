#!/usr/bin/env node
/**
 * stitch-video.mjs
 *
 * Stitches the Seedance hook clip + your screen recording into a final TikTok video.
 *
 * Final structure:
 *   0–3s   hook.mp4        (Seedance pain hook)
 *   3–15s  screen-recording.mp4  (you supply this — Recall app demo)
 *   15–20s payoff frame    (last frame of screen recording, held + caption)
 *
 * Requires:
 *   - ffmpeg installed (brew install ffmpeg)
 *   - out/videos/<angle-id>/hook.mp4  (from generate-hook.mjs)
 *   - out/videos/<angle-id>/screen-recording.mp4  (you record this)
 *
 * Usage:
 *   node scripts/video/stitch-video.mjs --angle decision-fatigue
 *   node scripts/video/stitch-video.mjs --angle all
 *   node scripts/video/stitch-video.mjs --angle fake-confidence --dry-run
 *
 * Output:
 *   out/videos/<angle-id>/final.mp4  — ready to upload to TikTok
 */

import fs from "node:fs";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { VIDEO_PROMPTS, getPrompt } from "./prompts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_ROOT = path.join(MARKETING_ROOT, "out", "videos");

// ─── ffmpeg helpers ───────────────────────────────────────────────────────────

function checkFfmpeg() {
  const result = spawnSync("ffmpeg", ["-version"], { stdio: "pipe" });
  if (result.error || result.status !== 0) {
    console.error("❌ ffmpeg not found. Install it: brew install ffmpeg");
    process.exit(1);
  }
}

function ffmpeg(args, dryRun, label) {
  const cmd = ["ffmpeg", "-y", ...args].join(" ");
  if (dryRun) {
    console.log(`  [dry-run] ${label}`);
    console.log(`           ${cmd.slice(0, 120)}`);
    return;
  }
  console.log(`  Running: ${label}`);
  const result = spawnSync("ffmpeg", ["-y", ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed:\n${result.stderr?.slice(-800) ?? "no stderr"}`);
  }
}

// ─── Caption rendering (ffmpeg drawtext) ──────────────────────────────────────

function escapeDrawtext(text) {
  // ffmpeg drawtext requires escaping : \ ' in filter expressions
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'");
}

/**
 * Builds an ffmpeg drawtext filter for a caption overlay.
 * Renders lowercase white text with black border, centred, at a given y offset.
 */
function drawtextFilter(text, yPct = 0.12, fontSize = 56) {
  const escaped = escapeDrawtext(text);
  return [
    `drawtext=text='${escaped}'`,
    `fontsize=${fontSize}`,
    `fontcolor=white`,
    `borderw=4`,
    `bordercolor=black`,
    `x=(w-text_w)/2`,
    `y=h*${yPct}`,
    `font=Arial Bold`,
    `line_spacing=12`,
  ].join(":");
}

// ─── Stitch pipeline ──────────────────────────────────────────────────────────

async function stitchAngle(prompt, dryRun) {
  const dir = path.join(OUT_ROOT, prompt.id);
  const hookPath = path.join(dir, "hook.mp4");
  const recordingPath = path.join(dir, "screen-recording.mp4");
  const finalPath = path.join(dir, "final.mp4");
  const tmpDir = path.join(dir, "_tmp");

  console.log(`\n🎬 Stitching: ${prompt.angle} (${prompt.id})`);

  // Check inputs exist (skip in dry-run)
  if (!dryRun) {
    if (!fs.existsSync(hookPath)) {
      console.warn(`  ⚠️  hook.mp4 not found — run generate-hook.mjs first`);
      console.warn(`     Expected: ${path.relative(MARKETING_ROOT, hookPath)}`);
      return;
    }
    if (!fs.existsSync(recordingPath)) {
      console.warn(`  ⚠️  screen-recording.mp4 not found`);
      console.warn(`     Record the Recall demo (${prompt.demoWorkflow})`);
      console.warn(`     Save as: ${path.relative(MARKETING_ROOT, recordingPath)}`);
      return;
    }
    fs.mkdirSync(tmpDir, { recursive: true });
  } else {
    console.log(`  Inputs: hook.mp4 + screen-recording.mp4`);
  }

  // Step 1: Add hook caption overlay to hook.mp4
  const hookCaptioned = path.join(tmpDir, "hook-captioned.mp4");
  ffmpeg([
    "-i", hookPath,
    "-vf", `${drawtextFilter(prompt.hookCaption, 0.10, 58)}`,
    "-c:a", "copy",
    hookCaptioned,
  ], dryRun, "Add hook caption overlay");

  // Step 2: Normalise screen recording to 1080×1920 9:16, add demo caption
  const recordingNorm = path.join(tmpDir, "screen-norm.mp4");
  ffmpeg([
    "-i", recordingPath,
    "-vf", [
      "scale=1080:1920:force_original_aspect_ratio=decrease",
      "pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black",
      drawtextFilter(prompt.demoCaption, 0.08, 52),
    ].join(","),
    "-c:a", "copy",
    recordingNorm,
  ], dryRun, "Normalise screen recording + demo caption");

  // Step 3: Freeze last frame of screen recording for payoff (2s)
  const payoffClip = path.join(tmpDir, "payoff.mp4");
  const payCaption = prompt.payCaption
    ? drawtextFilter(prompt.payCaption, 0.88, 52)
    : null;
  const payoffFilters = [
    "tpad=stop_mode=clone:stop_duration=2",
    ...(payCaption ? [payCaption] : []),
  ].join(",");

  ffmpeg([
    "-i", recordingNorm,
    "-vf", payoffFilters,
    "-t", "2",
    payoffClip,
  ], dryRun, "Freeze payoff frame");

  // Step 4: Concatenate hook + screen recording + payoff
  const concatList = path.join(tmpDir, "concat.txt");
  if (!dryRun) {
    fs.writeFileSync(concatList,
      [hookCaptioned, recordingNorm, payoffClip]
        .map((f) => `file '${f}'`)
        .join("\n")
    );
  }

  ffmpeg([
    "-f", "concat",
    "-safe", "0",
    "-i", dryRun ? "/dev/null" : concatList,
    "-c", "copy",
    finalPath,
  ], dryRun, "Concatenate all segments");

  // Clean up tmp
  if (!dryRun) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    console.log(`  ✓ final.mp4 → ${path.relative(MARKETING_ROOT, finalPath)}`);
    console.log(`\n  Caption to copy (TikTok):`);
    console.log(`    ${prompt.hookCaption}`);
    console.log(`    #gcse #alevels #studytok #revision #recallapp #examtips`);
  }
}

// ─── Args ─────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, dryRun: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node stitch-video.mjs --angle <id|all> [--dry-run]\n\n" +
        "  --angle <id>   Stitch final.mp4 for this angle\n" +
        "  --angle all    Stitch all angles that have screen-recording.mp4\n" +
        "  --dry-run      Show commands without running them\n\n" +
        "  Requires ffmpeg: brew install ffmpeg\n" +
        "  Requires: out/videos/<angle>/hook.mp4\n" +
        "            out/videos/<angle>/screen-recording.mp4"
      );
      process.exit(0);
    }
  }
  return args;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();

  if (!args.angle) {
    console.error("❌ --angle <id|all> is required");
    process.exit(1);
  }

  if (!args.dryRun) checkFfmpeg();

  const targets = args.angle === "all"
    ? VIDEO_PROMPTS
    : [getPrompt(args.angle)];

  console.log(`\n✂️  Recall Video Stitcher`);
  console.log(`   Angles: ${targets.map((p) => p.id).join(", ")}`);
  if (args.dryRun) console.log(`   Mode: DRY RUN`);

  for (const prompt of targets) {
    await stitchAngle(prompt, args.dryRun);
  }

  if (!args.dryRun) {
    console.log(`\n✅ Done. Final videos in out/videos/`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
