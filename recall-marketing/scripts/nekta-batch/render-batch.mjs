#!/usr/bin/env node
/**
 * Batch-render UGC Avatar videos using a fixed Remotion composition in this repo
 * (see src/UgcAvatarHookVideo.tsx). The Nekta app bundle had a layout bug: <Video>
 * sat in <Sequence> without <AbsoluteFill>, so 100% sizing broke and exports showed
 * wrong aspect ratio / black bars.
 *
 * Build the bundle once:
 *   cd ../.. && npm run bundle:ugc
 *
 * Requires:
 *   - Bundle at ../../out/ugc-bundle (override with RECALL_UGC_BUNDLE)
 *   - Nekta stock UGC hooks on disk (unless hook.hookBackgroundFile / hook.hookBackgroundUrl is set)
 *   - OPENAI_API_KEY (or --no-tts for silent captions-only)
 *   - Optional: scripts/nekta-batch/ugc-defaults.json (end card + music)
 *   - Optional: scripts/nekta-batch/music/*.{mp3,wav,m4a,aac} (royalty-free beds)
 *   - Optional: hook MP4 via hook.hookBackgroundFile or remote hook.hookBackgroundUrl (cached under .work/hook-url-cache)
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import {
  ensureBrowser,
  renderMedia,
  selectComposition,
} from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FPS = 30;
const COMPOSITION_ID = "UgcAvatarHookVideo";

/** recall-marketing/ (parent of scripts/nekta-batch) */
const RECALL_MARKETING_ROOT = path.join(__dirname, "..", "..");
const DEFAULT_UGC_BUNDLE = path.join(RECALL_MARKETING_ROOT, "out", "ugc-bundle");

const DEFAULT_NEKTA_APP =
  "/Applications/Nekta AI Marketing Studio.app/Contents/Resources/app.asar.unpacked";
const NEKTA_UNPACKED = process.env.NEKTA_APP ?? DEFAULT_NEKTA_APP;

const DOCUMENTS_MOV_DIR =
  process.env.DOCUMENTS_MOV_DIR ?? path.join(os.homedir(), "Documents");

/** Optional AI / custom hook MP4s (see ai-broll/README.md). `hook.hookBackgroundFile` is relative to this folder unless absolute. */
const AI_BROLL_HOOKS_DIR =
  process.env.AI_BROLL_HOOKS_DIR ??
  path.join(__dirname, "ai-broll", "hooks");

const NEKTA_USER_DATA =
  process.env.NEKTA_USER_DATA ??
  path.join(
    os.homedir(),
    "Library/Application Support/Nekta AI Marketing Studio",
  );

const VIDEOS_JSON = path.join(__dirname, "videos.json");
const UGC_DEFAULTS_JSON = path.join(__dirname, "ugc-defaults.json");
const WORK_ROOT = path.join(__dirname, ".work");
const AUDIO_DIR = path.join(WORK_ROOT, "audio");
const OUT_DIR =
  process.env.RECALL_UGC_OUT ??
  path.join(__dirname, "..", "..", "out", "nekta-recall-ugc");

function tryLoadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = t.match(/^(?:export\s+)?([\w]+)=(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined && val) process.env[key] = val;
  }
}

function loadEnvFiles() {
  tryLoadEnvFile(path.join(__dirname, ".env"));
  tryLoadEnvFile(path.join(__dirname, "..", "..", ".env"));
  tryLoadEnvFile(path.join(os.homedir(), ".env"));
}

function parseArgs(argv) {
  let start = 1;
  let end = 30;
  let registerDb = true;
  let noTts = false;
  let noMusic = false;
  let noEndCard = false;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--start") start = Number(argv[++i]);
    else if (argv[i] === "--end") end = Number(argv[++i]);
    else if (argv[i] === "--ids") {
      // --ids 5 → render only story 5; --ids 2,4 → stories 2 and 4
      const raw = argv[++i];
      const ids = String(raw).split(",").map(Number).filter(Boolean);
      if (ids.length === 1) { start = ids[0]; end = ids[0]; }
      else if (ids.length > 1) { start = Math.min(...ids); end = Math.max(...ids); }
    }
    else if (argv[i] === "--no-db") registerDb = false;
    else if (argv[i] === "--no-tts") noTts = true;
    else if (argv[i] === "--no-music") noMusic = true;
    else if (argv[i] === "--no-end-card") noEndCard = true;
  }
  return { start, end, registerDb, noTts, noMusic, noEndCard };
}

/** Guess clip length from filenames like foo_10s.mov when durationMs omitted (no-tts). */
function inferDurationMsFromFilename(filename) {
  const m = filename.match(/_(\d+)s\.mov$/i);
  if (m) return Number(m[1]) * 1000;
  return undefined;
}

function inferTextDurationMs(text, { minMs = 2400, maxMs = 6200 } = {}) {
  const wordCount = String(text ?? "").split(/\s+/).filter(Boolean).length;
  const estimated = Math.ceil((wordCount * 0.34 + 0.8) * 1000);
  return Math.min(maxMs, Math.max(minMs, estimated));
}

function getCompositorDir() {
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const nekBase = path.join(NEKTA_UNPACKED, "node_modules/@remotion");
  const localBase = path.join(RECALL_MARKETING_ROOT, "node_modules/@remotion");

  const candidates = [];
  if (process.platform === "darwin") {
    candidates.push(path.join(localBase, `compositor-darwin-${arch}`));
    candidates.push(path.join(nekBase, `compositor-darwin-${arch}`));
  }
  if (process.platform === "linux") {
    candidates.push(path.join(localBase, "compositor-linux-x64-gnu"));
    candidates.push(path.join(nekBase, "compositor-linux-x64-gnu"));
  }
  if (process.platform === "win32") {
    candidates.push(path.join(localBase, "compositor-win32-x64-msvc"));
    candidates.push(path.join(nekBase, "compositor-win32-x64-msvc"));
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c;
    }
  }

  throw new Error(
    `Remotion compositor not found. Run \`npm install\` in ${RECALL_MARKETING_ROOT} ` +
      `(or install Nekta so ${nekBase} exists).`,
  );
}

function createMediaServer() {
  return new Promise((resolve, reject) => {
    const mimeTypes = {
      ".mp3": "audio/mpeg",
      ".wav": "audio/wav",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
      ".mov": "video/quicktime",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".m4a": "audio/mp4",
      ".aac": "audio/aac",
    };

    const server = http.createServer((req, res) => {
      if (!req.url) {
        res.writeHead(400);
        res.end("Bad request");
        return;
      }
      const url = new URL(req.url, "http://localhost");
      const filePath = url.searchParams.get("path");
      if (!filePath) {
        res.writeHead(400);
        res.end("Missing path parameter");
        return;
      }
      const decodedPath = decodeURIComponent(filePath);
      if (!fs.existsSync(decodedPath)) {
        res.writeHead(404);
        res.end("File not found");
        return;
      }
      const ext = path.extname(decodedPath).toLowerCase();
      const contentType = mimeTypes[ext] || "application/octet-stream";
      const stat = fs.statSync(decodedPath);
      const fileSize = stat.size;
      const range = req.headers.range;
      if (range) {
        const match = range.match(/bytes=(\d+)-(\d*)/);
        if (match) {
          const start = parseInt(match[1], 10);
          const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
          const chunkSize = end - start + 1;
          res.writeHead(206, {
            "Content-Type": contentType,
            "Content-Length": chunkSize,
            "Content-Range": `bytes ${start}-${end}/${fileSize}`,
            "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*",
          });
          fs.createReadStream(decodedPath, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": fileSize,
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
      });
      fs.createReadStream(decodedPath).pipe(res);
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        resolve({ server, port: addr.port });
      } else {
        reject(new Error("No server address"));
      }
    });
    server.on("error", reject);
  });
}

function fileUrl(port, absPath) {
  return `http://127.0.0.1:${port}/?path=${encodeURIComponent(absPath)}`;
}

const DEFAULT_UGC_DEFAULTS = {
  story: {
    defaultProtagonistName: "Adam",
    personalizeEndCardHeadline: false,
  },
  endCard: {
    enabled: true,
    durationMs: 3800,
    headline: "Download Recall today",
    subline:
      "Revision plans, flashcards, and AI insights — without the chaos.",
    ctaLine: "Search Recall on the App Store",
  },
  music: {
    enabled: true,
    dir: "music",
    pick: "roundRobin",
    defaultMood: "neutral",
    categoryMood: {
      "Problem-Solution": "stress",
      POV: "hype",
      Advice: "frustrated",
      Transformation: "relief",
      "Quick Tips": "hype",
      Trending: "hype",
    },
    volumeWithVoiceover: 0.11,
    volumeNoVoiceover: 0.26,
  },
};

function loadUgcDefaults() {
  const base = JSON.parse(JSON.stringify(DEFAULT_UGC_DEFAULTS));
  if (!fs.existsSync(UGC_DEFAULTS_JSON)) {
    return base;
  }
  try {
    const j = JSON.parse(fs.readFileSync(UGC_DEFAULTS_JSON, "utf8"));
    if (j.story && typeof j.story === "object") {
      Object.assign(base.story, j.story);
    }
    if (j.endCard && typeof j.endCard === "object") {
      Object.assign(base.endCard, j.endCard);
    }
    if (j.music && typeof j.music === "object") {
      Object.assign(base.music, j.music);
    }
    return base;
  } catch (e) {
    console.warn("ugc-defaults.json:", e.message);
    return base;
  }
}

function listMusicFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(mp3|wav|m4a|aac)$/i.test(f))
    .map((f) => path.join(dir, f))
    .sort();
}

function pickMusicTrack(files, videoId, pick) {
  if (!files.length) return null;
  if (pick === "random") {
    const idx =
      (((videoId * 7919 + 104729) % files.length) + files.length) %
      files.length;
    return files[idx];
  }
  return files[(videoId - 1) % files.length];
}

function substituteStoryTemplate(str, name) {
  if (str == null || typeof str !== "string") return str;
  const n = String(name ?? "you").trim() || "you";
  const cap = n.length ? n.charAt(0).toUpperCase() + n.slice(1) : n;
  return str
    .replaceAll("{{name}}", n)
    .replaceAll("{{Name}}", cap)
    .replaceAll("{{app}}", "Recall");
}

function loadMusicManifest(musicDir) {
  const p = path.join(musicDir, "manifest.json");
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function resolveMusicMood(videoSpec, ugcDefaults) {
  if (videoSpec.musicMood) return String(videoSpec.musicMood).toLowerCase();
  const map = ugcDefaults.music?.categoryMood ?? {};
  const cat = videoSpec.category;
  if (cat && map[cat]) return String(map[cat]).toLowerCase();
  if (videoSpec.storyTone)
    return String(videoSpec.storyTone).toLowerCase();
  return String(ugcDefaults.music?.defaultMood ?? "neutral").toLowerCase();
}

/**
 * Prefer manifest moods; fallback to flat dir + pickMusicTrack.
 */
function pickTrackForVideo(musicDir, manifest, mood, videoId, pick) {
  const moodLc = String(mood).toLowerCase();
  const allFlat = listMusicFiles(musicDir);
  if (!manifest?.tracks?.length) {
    return pickMusicTrack(allFlat, videoId, pick);
  }
  const resolved = manifest.tracks
    .filter((t) => t.file)
    .map((t) => ({
      ...t,
      abs: path.join(musicDir, t.file),
    }))
    .filter((t) => fs.existsSync(t.abs));
  if (resolved.length === 0) {
    return pickMusicTrack(allFlat, videoId, pick);
  }
  const moodMatch = resolved.filter((t) => {
    const moods = (t.moods ?? []).map((m) => String(m).toLowerCase());
    if (moods.length === 0) return moodLc === "neutral";
    return moods.includes(moodLc);
  });
  const pool = (moodMatch.length > 0 ? moodMatch : resolved).map((t) => t.abs);
  return pickMusicTrack(pool, videoId, pick);
}

function urlHookCachePath(url) {
  const hash = crypto.createHash("sha256").update(url).digest("hex").slice(0, 24);
  const dir = path.join(WORK_ROOT, "hook-url-cache");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${hash}.mp4`);
}

async function downloadToFile(url, dest) {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error(`Hook video download failed ${r.status}: ${url}`);
  }
  const buf = Buffer.from(await r.arrayBuffer());
  await fs.promises.writeFile(dest, buf);
}

/**
 * Local file under ai-broll/hooks, absolute path, or hook.hookBackgroundUrl (cached under .work/hook-url-cache).
 */
async function resolveHookBackgroundPathAsync(videoSpec, nekHookPaths, videoId) {
  const urlRaw = videoSpec.hook?.hookBackgroundUrl;
  if (urlRaw && /^https?:\/\//i.test(String(urlRaw).trim())) {
    const u = String(urlRaw).trim();
    const dest = urlHookCachePath(u);
    if (!fs.existsSync(dest)) {
      console.log("Downloading hookBackgroundUrl →", path.basename(dest));
      await downloadToFile(u, dest);
    }
    return dest;
  }

  const rel = videoSpec.hook?.hookBackgroundFile;
  if (rel && String(rel).trim()) {
    const custom = path.isAbsolute(rel)
      ? rel
      : path.join(AI_BROLL_HOOKS_DIR, rel);
    if (fs.existsSync(custom)) return custom;
    console.warn(
      `hookBackgroundFile missing (${custom}), using Nekta stock hook`,
    );
  }
  return nekHookPaths[(videoId - 1) % Math.max(1, nekHookPaths.length)];
}

async function openaiTtsWithTimestamps(apiKey, voice, text, audioOutPath) {
  const speechResponse = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      input: text,
      voice,
    }),
  });

  if (!speechResponse.ok) {
    const err = await speechResponse.text();
    throw new Error(`TTS failed: ${speechResponse.status} ${err}`);
  }

  const audioBuf = Buffer.from(await speechResponse.arrayBuffer());
  await fs.promises.writeFile(audioOutPath, audioBuf);

  const formData = new FormData();
  formData.append(
    "file",
    new Blob([audioBuf], { type: "audio/mpeg" }),
    "speech.mp3",
  );
  formData.append("model", "whisper-1");
  formData.append("response_format", "verbose_json");
  formData.append("timestamp_granularities[]", "word");

  const tr = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  });

  if (!tr.ok) {
    const err = await tr.text();
    throw new Error(`Whisper failed: ${tr.status} ${err}`);
  }

  const transcription = await tr.json();
  const durationSec = transcription.duration ?? 0;
  const words = transcription.words ?? [];

  if (words.length > 0) {
    words[words.length - 1].end = durationSec;
  }

  const wordStrings = [];
  const starts = [];
  const ends = [];
  for (const w of words) {
    wordStrings.push(w.word);
    starts.push(w.start);
    ends.push(w.end);
  }

  return {
    durationMs: Math.ceil(durationSec * 1000),
    words: wordStrings.map((word, i) => ({
      word,
      startMs: Math.round(starts[i] * 1000),
      endMs: Math.round(ends[i] * 1000),
    })),
    audioUrlPath: audioOutPath,
  };
}

function getAudioDurationMs(audioPath) {
  const r = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      audioPath,
    ],
    { encoding: "utf-8" },
  );
  const seconds = Number(r.stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return inferTextDurationMs(path.basename(audioPath), {
      minMs: 2200,
      maxMs: 7000,
    });
  }
  return Math.ceil(seconds * 1000);
}

function approximateWordTimings(text, durationMs) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const step = durationMs / words.length;
  return words.map((word, i) => ({
    word,
    startMs: Math.round(i * step),
    endMs: Math.round((i + 1) * step),
  }));
}

async function localTtsWithTimestamps(_apiKey, _voice, text, audioOutPath) {
  const aiffPath = audioOutPath.replace(/\.[^.]+$/, ".aiff");
  const say = spawnSync(
    "say",
    ["-v", process.env.MACOS_TTS_VOICE || "Samantha", "-o", aiffPath, text],
    { encoding: "utf-8" },
  );
  if (say.status !== 0) {
    throw new Error(`macOS say failed: ${say.stderr || say.stdout}`);
  }

  const ffmpeg = spawnSync(
    "ffmpeg",
    ["-y", "-i", aiffPath, "-codec:a", "libmp3lame", "-q:a", "4", audioOutPath],
    { encoding: "utf-8" },
  );
  if (ffmpeg.status !== 0) {
    throw new Error(`ffmpeg audio conversion failed: ${ffmpeg.stderr || ffmpeg.stdout}`);
  }
  fs.rmSync(aiffPath, { force: true });

  const durationMs = getAudioDurationMs(audioOutPath);
  return {
    durationMs,
    words: approximateWordTimings(text, durationMs),
    audioUrlPath: audioOutPath,
  };
}

async function ttsWithTimestamps(apiKey, voice, text, audioOutPath) {
  if (apiKey?.trim()) {
    return openaiTtsWithTimestamps(apiKey, voice, text, audioOutPath);
  }
  return localTtsWithTimestamps(apiKey, voice, text, audioOutPath);
}

function listUgcHookVideos() {
  const dir = path.join(NEKTA_USER_DATA, "content/video");
  if (!fs.existsSync(dir)) {
    throw new Error(`Nekta UGC library not found: ${dir}`);
  }
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => path.join(dir, f))
    .filter((p) => {
      try {
        return fs.statSync(p).isFile();
      } catch {
        return false;
      }
    });
}

function resolveMov(filename) {
  const p = path.join(DOCUMENTS_MOV_DIR, filename);
  if (!fs.existsSync(p)) {
    throw new Error(`Missing screen recording: ${p}`);
  }
  return p;
}

async function buildClip(port, apiKey, voice, spec, audioPath) {
  const bg = resolveMov(spec.file);
  const tts = await ttsWithTimestamps(apiKey, voice, spec.text, audioPath);

  return {
    backgroundVideoUrl: fileUrl(port, bg),
    durationMs: spec.durationMs,
    offsetStartMs: spec.offsetStartMs,
    captionsType: spec.captionsType ?? "roundedTextbox",
    captionsAlign: spec.captionsAlign ?? "bottom",
    highlightColor: spec.highlightColor ?? "#ffff00",
    message: {
      words: tts.words,
      audioUrl: fileUrl(port, tts.audioUrlPath),
      durationMs: tts.durationMs,
    },
  };
}

async function buildHookClip(port, apiKey, hookSpec, hookBgPath, audioPath) {
  const voice = hookSpec.voice ?? "alloy";
  const tts = await ttsWithTimestamps(
    apiKey,
    voice,
    hookSpec.text,
    audioPath,
  );

  return {
    backgroundVideoUrl: fileUrl(port, hookBgPath),
    captionsType: hookSpec.captionsType ?? "roundedTextbox",
    captionsAlign: hookSpec.captionsAlign ?? "top",
    highlightColor: hookSpec.highlightColor ?? "#ffff00",
    message: {
      words: tts.words,
      audioUrl: fileUrl(port, tts.audioUrlPath),
      durationMs: tts.durationMs,
    },
  };
}

function buildHookClipTextOnly(port, hookSpec, hookBgPath) {
  return {
    backgroundVideoUrl: fileUrl(port, hookBgPath),
    captionsType: hookSpec.captionsType ?? "roundedTextbox",
    captionsAlign: hookSpec.captionsAlign ?? "top",
    highlightColor: hookSpec.highlightColor ?? "#ffff00",
    text: hookSpec.text,
  };
}

function buildClipTextOnly(port, spec) {
  const bg = resolveMov(spec.file);
  const inferred = inferDurationMsFromFilename(spec.file);
  const textDuration = inferTextDurationMs(spec.text);
  return {
    backgroundVideoUrl: fileUrl(port, bg),
    durationMs: spec.durationMs ?? Math.min(inferred ?? textDuration, textDuration),
    offsetStartMs: spec.offsetStartMs,
    captionsType: spec.captionsType ?? "roundedTextbox",
    captionsAlign: spec.captionsAlign ?? "bottom",
    highlightColor: spec.highlightColor ?? "#ffff00",
    text: spec.text,
  };
}

function registerNektaLibrary(outputPath, title, durationMs) {
  const dbPath = path.join(NEKTA_USER_DATA, "nekta-studio.db");
  if (!fs.existsSync(dbPath)) return;

  const uid = crypto.randomUUID();
  const mediaFileName = `${uid}.mp4`;
  const nekMediaDir = path.join(NEKTA_USER_DATA, "media");
  const nekDest = path.join(nekMediaDir, mediaFileName);

  fs.mkdirSync(nekMediaDir, { recursive: true });
  fs.copyFileSync(outputPath, nekDest);

  const name = `${title} (${new Date().toLocaleDateString("en-GB")})`;
  const esc = (s) => s.replace(/'/g, "''");

  const sql = `INSERT INTO media_assets (uid, library_id, name, file_path, type, duration, created_at) VALUES ('${uid}', (SELECT id FROM libraries WHERE is_default = 1 LIMIT 1), '${esc(name)}', '${esc(nekDest)}', 'video', ${durationMs}, ${Math.floor(Date.now() / 1000)});`;

  const r = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf-8" });
  if (r.status !== 0) {
    console.warn("sqlite3 insert skipped:", r.stderr || r.stdout);
    console.warn("Video file saved at:", outputPath);
  } else {
    console.log("Registered in Nekta library:", name);
  }
}

async function renderOne({
  videoSpec,
  port,
  apiKey,
  hookBackgrounds,
  browserExecutable,
  binariesDirectory,
  bundleLocation,
  registerDb,
  noTts,
  ugcDefaults,
  noMusic,
  noEndCard,
}) {
  const hookPath = await resolveHookBackgroundPathAsync(
    videoSpec,
    hookBackgrounds,
    videoSpec.id,
  );

  const rawName =
    videoSpec.protagonistName ?? ugcDefaults.story?.defaultProtagonistName;
  const protagonistName =
    rawName != null && String(rawName).trim()
      ? String(rawName).trim()
      : "you";

  const hookSpecForRender = {
    ...videoSpec.hook,
    text: substituteStoryTemplate(videoSpec.hook.text, protagonistName),
  };

  const clipsForRender = videoSpec.clips.map((c) => ({
    ...c,
    text: substituteStoryTemplate(c.text, protagonistName),
  }));

  let hook;
  const content = [];

  if (noTts) {
    hook = buildHookClipTextOnly(port, hookSpecForRender, hookPath);
    for (const clip of clipsForRender) {
      content.push(buildClipTextOnly(port, clip));
    }
  } else {
    const audioPrefix = path.join(
      AUDIO_DIR,
      `v${String(videoSpec.id).padStart(2, "0")}`,
    );
    await fs.promises.mkdir(AUDIO_DIR, { recursive: true });

    const hookAudio = `${audioPrefix}_hook.mp3`;
    hook = await buildHookClip(
      port,
      apiKey,
      hookSpecForRender,
      hookPath,
      hookAudio,
    );

    let i = 0;
    for (const clip of clipsForRender) {
      const voice = clip.voice ?? videoSpec.hook.voice ?? "alloy";
      const clipAudio = `${audioPrefix}_c${i++}.mp3`;
      content.push(await buildClip(port, apiKey, voice, clip, clipAudio));
    }
  }

  const logoAbs = path.join(
    RECALL_MARKETING_ROOT,
    "public/assets/recall-light.png",
  );
  const logoUrl = fs.existsSync(logoAbs) ? fileUrl(port, logoAbs) : undefined;

  let endCard = null;
  if (!noEndCard && ugcDefaults.endCard?.enabled !== false) {
    endCard = { ...ugcDefaults.endCard, logoUrl };
    endCard.headline = substituteStoryTemplate(
      endCard.headline ?? "",
      protagonistName,
    );
    endCard.subline = substituteStoryTemplate(
      endCard.subline ?? "",
      protagonistName,
    );
    endCard.ctaLine = substituteStoryTemplate(
      endCard.ctaLine ?? "",
      protagonistName,
    );
  }

  let backgroundMusicUrl = null;
  const backgroundMusicVolume = noTts
    ? Number(ugcDefaults.music.volumeNoVoiceover)
    : Number(ugcDefaults.music.volumeWithVoiceover);

  if (!noMusic && ugcDefaults.music?.enabled !== false) {
    const musicDir = path.join(__dirname, ugcDefaults.music.dir ?? "music");
    const manifest = loadMusicManifest(musicDir);
    const mood = resolveMusicMood(videoSpec, ugcDefaults);
    const track = pickTrackForVideo(
      musicDir,
      manifest,
      mood,
      videoSpec.id,
      ugcDefaults.music.pick ?? "roundRobin",
    );
    if (track) {
      backgroundMusicUrl = fileUrl(port, track);
    }
  }

  const inputProps = {
    hook,
    content,
    endCard,
    backgroundMusicUrl,
    backgroundMusicVolume,
  };

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: COMPOSITION_ID,
    inputProps,
    binariesDirectory,
    browserExecutable,
    chromiumOptions: { enableMultiProcessOnLinux: true },
  });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const safeTitle = `${String(videoSpec.id).padStart(2, "0")}_${videoSpec.title.replace(/[/\\?%*:|"<>]/g, "-")}`;
  const outputPath = path.join(OUT_DIR, `${safeTitle}.mp4`);

  console.log(`Rendering #${videoSpec.id}: ${videoSpec.title} …`);

  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: "h264",
    outputLocation: outputPath,
    inputProps,
    binariesDirectory,
    browserExecutable,
  });

  const durationMs = Math.round(
    (composition.durationInFrames / composition.fps) * 1000,
  );

  if (registerDb) {
    registerNektaLibrary(outputPath, `Recall UGC — ${videoSpec.title}`, durationMs);
  }

  console.log(`Done: ${outputPath}`);
}

async function main() {
  loadEnvFiles();
  const { start, end, registerDb, noTts, noMusic, noEndCard } = parseArgs(
    process.argv,
  );
  const ugcDefaults = loadUgcDefaults();
  const apiKey = process.env.OPENAI_API_KEY;
  if (!noTts && !apiKey?.trim()) {
    console.warn(
      "OPENAI_API_KEY missing; using local macOS voiceover fallback. Add OPENAI_API_KEY for higher-quality TTS + Whisper timings.",
    );
  }
  if (noTts) {
    console.warn(
      "Using --no-tts: no AI voiceover (add OPENAI_API_KEY and omit --no-tts for full Nekta-style audio).",
    );
  }

  if (!fs.existsSync(NEKTA_UNPACKED)) {
    console.warn(
      `Nekta app path not found (hook MP4 lookup may fail): ${NEKTA_UNPACKED}`,
    );
  }

  const bundleLocation = process.env.RECALL_UGC_BUNDLE?.trim()
    ? path.resolve(process.env.RECALL_UGC_BUNDLE)
    : DEFAULT_UGC_BUNDLE;

  if (!fs.existsSync(bundleLocation)) {
    console.error(
      `Remotion bundle not found: ${bundleLocation}\n` +
        `Run: cd ${RECALL_MARKETING_ROOT} && npm install && npm run bundle:ugc`,
    );
    process.exit(1);
  }

  const binariesDirectory = getCompositorDir();
  if (!fs.existsSync(binariesDirectory)) {
    console.error(`Compositor binaries missing: ${binariesDirectory}`);
    process.exit(1);
  }

  const videos = JSON.parse(fs.readFileSync(VIDEOS_JSON, "utf8"));
  const subset = videos.filter((v) => v.id >= start && v.id <= end);
  if (subset.length === 0) {
    console.error(`No videos for range ${start}–${end}`);
    process.exit(1);
  }

  console.log(`Remotion bundle: ${bundleLocation}`);
  console.log(`MOV source dir: ${DOCUMENTS_MOV_DIR}`);
  console.log(`Output: ${OUT_DIR}`);

  const musicDir = path.join(__dirname, ugcDefaults.music.dir ?? "music");
  const musicCount = listMusicFiles(musicDir).length;
  const musicOn =
    !noMusic &&
    ugcDefaults.music?.enabled !== false &&
    musicCount > 0;
  console.log(
    `End card: ${noEndCard || ugcDefaults.endCard?.enabled === false ? "off" : "on"}`,
  );
  console.log(
    `Background music: ${noMusic || ugcDefaults.music?.enabled === false ? "disabled" : musicOn ? `${musicCount} track(s) → rotated per video` : `no audio files in ${musicDir} (add .mp3 — see music/README.md)`}`,
  );

  const hookBackgrounds = listUgcHookVideos();
  console.log(`Using ${hookBackgrounds.length} Nekta stock UGC hooks`);

  const { server, port } = await createMediaServer();

  let browserExecutable;
  try {
    const browserStatus = await ensureBrowser();
    if (browserStatus.type === "no-browser" || !browserStatus.path) {
      throw new Error("Chrome headless shell unavailable after ensureBrowser()");
    }
    browserExecutable = browserStatus.path;

    for (const spec of subset) {
      const params = {
        videoSpec: spec,
        port,
        apiKey,
        hookBackgrounds,
        browserExecutable,
        binariesDirectory,
        bundleLocation,
        registerDb,
        noTts,
        ugcDefaults,
        noMusic,
        noEndCard,
      };
      try {
        await renderOne(params);
      } catch (firstErr) {
        // Remotion's proxy can occasionally fail on the first attempt when audio
        // and video are fetched concurrently. Wait briefly, then retry once.
        console.warn(
          `Render #${spec.id} failed (${firstErr.message?.slice(0, 80) ?? firstErr}). Retrying in 3s…`,
        );
        await new Promise((r) => setTimeout(r, 3000));
        await renderOne(params);
      }
    }
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
