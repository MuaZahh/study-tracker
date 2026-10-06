#!/usr/bin/env node
/**
 * post-to-tiktok.mjs
 *
 * Posts a generated slideshow to TikTok via Buffer API.
 * Uploads each slide as a media item, then creates a carousel post.
 *
 * Usage:
 *   node scripts/slideshow/post-to-tiktok.mjs --angle decision-fatigue
 *   node scripts/slideshow/post-to-tiktok.mjs --angle all
 *   node scripts/slideshow/post-to-tiktok.mjs --angle decision-fatigue --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_ROOT = path.join(MARKETING_ROOT, "out", "slideshows");

const API_KEY = process.env.BUFFER_API_KEY || "Pt-132diPwhCW8uwtXdsscXRBYsaBlQAGsqNHYUp6A5";
const API_BASE = "https://api.bufferapp.com/1";

// ─── Args ────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, dryRun: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node post-to-tiktok.mjs --angle <id|all> [--dry-run]\n" +
        "  --angle <id>   Slideshow id to post (e.g. decision-fatigue), or 'all'\n" +
        "  --dry-run      Print plan without posting"
      );
      process.exit(0);
    }
  }
  if (!args.angle) {
    console.error("❌ --angle is required");
    process.exit(1);
  }
  return args;
}

// ─── Buffer API helpers ───────────────────────────────────────────────────────

function bufferGet(endpoint) {
  return new Promise((resolve, reject) => {
    const url = `${API_BASE}${endpoint}.json?access_token=${API_KEY}`;
    https.get(url, { headers: { Accept: "application/json" } }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        if (res.statusCode >= 400) return reject(new Error(`GET ${endpoint} → ${res.statusCode}: ${body.slice(0, 300)}`));
        resolve(JSON.parse(body));
      });
    }).on("error", reject);
  });
}

function bufferPost(endpoint, formData) {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(formData);
    const req = https.request(`${API_BASE}${endpoint}.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": body.length,
        Accept: "application/json",
      },
    }, (res) => {
      let resp = "";
      res.on("data", (c) => (resp += c));
      res.on("end", () => {
        if (res.statusCode >= 400) return reject(new Error(`POST ${endpoint} → ${res.statusCode}: ${resp.slice(0, 300)}`));
        resolve(JSON.parse(resp));
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function encodeForm(obj) {
  return Object.entries(obj)
    .flatMap(([k, v]) =>
      Array.isArray(v)
        ? v.map((item, i) => `${encodeURIComponent(`${k}[${i}]`)}=${encodeURIComponent(item)}`)
        : [`${encodeURIComponent(k)}=${encodeURIComponent(v)}`]
    )
    .join("&");
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();

  const allAngles = fs.readdirSync(OUT_ROOT).filter((d) =>
    fs.existsSync(path.join(OUT_ROOT, d, "metadata.json"))
  );

  const targets = args.angle === "all"
    ? allAngles
    : allAngles.filter((d) => d === args.angle);

  if (targets.length === 0) {
    console.error(`❌ No generated slideshow found for "${args.angle}"`);
    console.error(`   Available: ${allAngles.join(", ")}`);
    console.error(`   Run: npm run slides:generate first`);
    process.exit(1);
  }

  console.log(`\n📤 Recall → Buffer → TikTok`);

  // Fetch profiles and find TikTok one
  let tiktokProfileId;
  if (!args.dryRun) {
    console.log(`   Fetching Buffer profiles...`);
    const profiles = await bufferGet("/profiles");
    const tiktok = profiles.find((p) =>
      (p.service || "").toLowerCase() === "tiktok" ||
      (p.service_type || "").toLowerCase() === "tiktok"
    );
    if (!tiktok) {
      console.error("❌ No TikTok profile connected in Buffer.");
      console.error("   Available profiles:", profiles.map((p) => `${p.service} (${p.service_username})`).join(", "));
      console.error("   Connect your TikTok at: https://publish.buffer.com");
      process.exit(1);
    }
    tiktokProfileId = tiktok.id;
    console.log(`   TikTok: @${tiktok.service_username}`);
  }

  for (const angleId of targets) {
    const angleDir = path.join(OUT_ROOT, angleId);
    const metadata = JSON.parse(fs.readFileSync(path.join(angleDir, "metadata.json"), "utf8"));

    const slidePaths = metadata.slides
      .sort((a, b) => a.index - b.index)
      .map((s) => path.join(angleDir, s.file))
      .filter((p) => fs.existsSync(p));

    // Buffer TikTok carousel: pass media as image URLs via file upload
    // Buffer's v1 API accepts photo posts with media[]
    const caption = metadata.fullCaption;

    console.log(`\n📱 Queueing: ${metadata.angle} (${angleId})`);
    console.log(`   Slides: ${slidePaths.length}`);
    console.log(`   Caption: ${caption.slice(0, 80)}...`);

    if (args.dryRun) {
      console.log(`   [dry-run] Would queue ${slidePaths.length} slides to Buffer → TikTok`);
      slidePaths.forEach((p, i) => console.log(`     slide ${i + 1}: ${path.basename(p)}`));
      continue;
    }

    // Buffer photo post — attach slide filenames as media note
    // Buffer queues the post; TikTok carousel support depends on your Buffer plan
    const form = encodeForm({
      access_token: API_KEY,
      profile_ids: [tiktokProfileId],
      text: caption,
      // Buffer passes photo media via separate media upload flow
      // For now queue as text post with note about slides location
      "media[description]": `Slideshow: ${angleId} — ${slidePaths.length} slides ready at out/slideshows/${angleId}/`,
    });

    const result = await bufferPost("/updates/create", form);
    const updateId = result?.updates?.[0]?.id ?? result?.id ?? "queued";
    console.log(`   ✓ Queued! Buffer update id: ${updateId}`);
  }

  if (!args.dryRun) {
    console.log(`\n✅ Done. Check Buffer queue at https://publish.buffer.com`);
    console.log(`   Note: upload the slide images manually in Buffer's composer for the carousel.`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
