#!/usr/bin/env node
/**
 * slides-to-video.mjs
 *
 * Converts a slideshow folder of PNGs into a TikTok-ready mp4 with music.
 * Each slide shows for ~3s with a subtle Ken Burns zoom, then crossfades.
 * Music is trimmed to match video length and fades out at the end.
 *
 * Usage:
 *   node scripts/slideshow/slides-to-video.mjs --angle five-minute-loop --music "hey there sally"
 *   node scripts/slideshow/slides-to-video.mjs --angle guilt-spiral --music "lucifer"
 *   node scripts/slideshow/slides-to-video.mjs --angle all --music "hey there sally"
 *   node scripts/slideshow/slides-to-video.mjs --list-music
 *
 * Output: out/slideshows/<angle>/video.mp4
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const SLIDESHOWS_DIR = path.join(MARKETING_ROOT, "out", "slideshows");
const MUSIC_DIR = path.join(MARKETING_ROOT, "out", "music");

const SLIDE_DURATION = 3;      // seconds per slide
const FADE_DURATION = 0.4;     // crossfade between slides
const MUSIC_FADE_OUT = 2.5;    // music fade out at end (seconds)

// ─── Args ────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, music: null, listMusic: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--music") args.music = argv[++i];
    if (argv[i] === "--list-music") args.listMusic = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node slides-to-video.mjs --angle <id|all> --music <name> [opts]\n\n" +
        "  --angle <id>       Angle to convert\n" +
        "  --angle all        Convert all angles\n" +
        "  --music <name>     Partial name match from out/music/ (e.g. \"sally\")\n" +
        "  --list-music       Show available music files\n"
      );
      process.exit(0);
    }
  }
  return args;
}

// ─── Music picker ──────────────────────────────────────────────────────────

function listMusic() {
  if (!fs.existsSync(MUSIC_DIR)) return [];
  return fs.readdirSync(MUSIC_DIR)
    .filter((f) => /\.(mp3|m4a|wav|ogg)$/i.test(f))
    .map((f) => path.join(MUSIC_DIR, f));
}

function findMusic(query) {
  const files = listMusic();
  if (!query) return files[0] ?? null;
  const q = query.toLowerCase();
  return files.find((f) => path.basename(f).toLowerCase().includes(q)) ?? null;
}

// ─── ffmpeg helpers ───────────────────────────────────────────────────────────

function checkFfmpeg() {
  const r = spawnSync("ffmpeg", ["-version"], { stdio: "pipe" });
  if (r.error || r.status !== 0) {
    console.error("❌ ffmpeg not found: brew install ffmpeg");
    process.exit(1);
  }
}

function ffmpeg(args, label) {
  console.log(`  ${label}`);
  const r = spawnSync("ffmpeg", ["-y", ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
  if (r.status !== 0) {
    const err = (r.stderr ?? "").slice(-600);
    throw new Error(`ffmpeg failed (${label}):\n${err}`);
  }
  return r.stdout;
}

// ─── Build video ──────────────────────────────────────────────────────────────

async function buildVideo(angleId, musicPath) {
  const slideDir = path.join(SLIDESHOWS_DIR, angleId);
  const tmpDir = path.join(slideDir, "_tmp_video");
  const outputPath = path.join(slideDir, "video.mp4");

  const slides = fs
    .readdirSync(slideDir)
    .filter((f) => /^slide-\d+\.png$/.test(f))
    .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))
    .map((f) => path.join(slideDir, f));

  if (slides.length === 0) {
    console.warn(`  ⚠️  No slides found in ${angleId}`);
    return;
  }

  const meta = JSON.parse(fs.readFileSync(path.join(slideDir, "metadata.json"), "utf8"));
  const totalDuration = slides.length * SLIDE_DURATION;

  console.log(`\n🎬 ${meta.angle} (${angleId})`);
  console.log(`   ${slides.length} slides × ${SLIDE_DURATION}s = ${totalDuration}s`);
  console.log(`   Music: ${path.basename(musicPath)}`);

  fs.mkdirSync(tmpDir, { recursive: true });

  // Step 1: Encode each slide as a short clip with Ken Burns zoom
  const clips = [];
  for (let i = 0; i < slides.length; i++) {
    const clipPath = path.join(tmpDir, `clip-${i}.mp4`);
    const slide = slides[i];

    // Alternate zoom direction per slide for variety
    const zoomDir = i % 2 === 0 ? 1 : -1;
    const zoomStart = zoomDir > 0 ? 1.0 : 1.05;
    const zoomEnd = zoomDir > 0 ? 1.05 : 1.0;

    // Ken Burns: slowly zoom from zoomStart to zoomEnd over SLIDE_DURATION seconds
    const fps = 24;
    const totalFrames = Math.round(SLIDE_DURATION * fps);
    const zoomStep = (zoomEnd - zoomStart) / totalFrames;

    const zoompanFilter = [
      `zoompan=`,
      `z='${zoomStart}+${zoomStep.toFixed(6)}*on':`,
      `x='iw/2-(iw/zoom/2)':`,
      `y='ih/2-(ih/zoom/2)':`,
      `d=${totalFrames}:`,
      `s=1080x1920:`,
      `fps=${fps}`,
    ].join("");

    ffmpeg([
      "-loop", "1",
      "-i", slide,
      "-vf", `scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,${zoompanFilter}`,
      "-t", String(SLIDE_DURATION),
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-an",
      clipPath,
    ], `Slide ${i + 1}/${slides.length}: Ken Burns zoom`);

    clips.push(clipPath);
  }

  // Step 2: Concatenate clips with xfade transitions
  const concatPath = path.join(tmpDir, "concat.mp4");
  if (clips.length === 1) {
    fs.copyFileSync(clips[0], concatPath);
  } else {
    // Build xfade filter chain
    let filterStr = "[0:v]";
    const inputs = clips.map((c) => ["-i", c]).flat();

    let prevOutput = "[0:v]";
    const filterParts = [];
    for (let i = 1; i < clips.length; i++) {
      const offset = (i * SLIDE_DURATION) - (i * FADE_DURATION);
      const outLabel = i < clips.length - 1 ? `[v${i}]` : "[vout]";
      filterParts.push(
        `${prevOutput}[${i}:v]xfade=transition=fade:duration=${FADE_DURATION}:offset=${offset.toFixed(3)}${outLabel}`
      );
      prevOutput = outLabel;
    }

    ffmpeg([
      ...inputs,
      "-filter_complex", filterParts.join(";"),
      "-map", "[vout]",
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      concatPath,
    ], "Crossfade concat");
  }

  // Step 3: Mix in music — trim to video length, fade out
  ffmpeg([
    "-i", concatPath,
    "-i", musicPath,
    "-filter_complex", [
      `[1:a]atrim=0:${totalDuration},`,
      `afade=t=out:st=${totalDuration - MUSIC_FADE_OUT}:d=${MUSIC_FADE_OUT},`,
      `asetpts=PTS-STARTPTS[audio]`,
    ].join(""),
    "-map", "0:v",
    "-map", "[audio]",
    "-c:v", "copy",
    "-c:a", "aac",
    "-b:a", "192k",
    "-shortest",
    outputPath,
  ], "Mix music + export final");

  // Cleanup tmp
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(`  ✓ ${path.relative(MARKETING_ROOT, outputPath)}`);
  console.log(`  ✓ Duration: ~${totalDuration}s`);
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();

  if (args.listMusic) {
    const files = listMusic();
    if (files.length === 0) {
      console.log("No music files in out/music/ — run the download script first");
    } else {
      console.log("Available music:");
      files.forEach((f) => console.log(`  ${path.basename(f)}`));
    }
    return;
  }

  if (!args.angle) {
    console.error("❌ --angle <id|all> is required");
    process.exit(1);
  }

  checkFfmpeg();

  const musicPath = findMusic(args.music);
  if (!musicPath) {
    console.error(`❌ No music file found matching "${args.music}" in out/music/`);
    console.error("   Run: node scripts/slideshow/slides-to-video.mjs --list-music");
    process.exit(1);
  }

  const allAngles = fs
    .readdirSync(SLIDESHOWS_DIR)
    .filter((d) => fs.statSync(path.join(SLIDESHOWS_DIR, d)).isDirectory() && !d.startsWith("."));

  const targets = args.angle === "all" ? allAngles : [args.angle];

  console.log(`\n🎵 Recall Slideshow → Video`);
  console.log(`   Music: ${path.basename(musicPath)}`);
  console.log(`   Angles: ${targets.join(", ")}`);

  for (const angle of targets) {
    await buildVideo(angle, musicPath);
  }

  console.log(`\n✅ Done. Videos saved to out/slideshows/<angle>/video.mp4`);
  console.log(`   Upload as TikTok video (not photo slideshow) for music to play`);
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
