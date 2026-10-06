#!/usr/bin/env node
/**
 * post-to-buffer.mjs
 *
 * Uploads slideshow PNGs to catbox.moe (free, permanent hosting),
 * then queues the post to TikTok via Buffer MCP.
 *
 * Since this runs outside Claude's MCP context, it calls Buffer's
 * GraphQL API directly using the same token.
 *
 * Usage:
 *   node scripts/slideshow/post-to-buffer.mjs --angle five-minute-loop
 *   node scripts/slideshow/post-to-buffer.mjs --angle all
 *   node scripts/slideshow/post-to-buffer.mjs --angle guilt-spiral --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import http from "node:http";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const SLIDESHOWS_DIR = path.join(MARKETING_ROOT, "out", "slideshows");

// ─── Config ──────────────────────────────────────────────────────────────────

const CHANNELS = {
  tiktok: "69f84a145c4c051afa0a8185",
  instagram: "6a1a8f6dc687a22dd4404a3d",
};
const BUFFER_API_URL = "https://api.buffer.com/graphql";
const BUFFER_TOKEN = "Pt-132diPwhCW8uwtXdsscXRBYsaBlQAGsqNHYUp6A5";

// ─── Args ────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, dryRun: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node post-to-buffer.mjs --angle <id|all> [--dry-run]\n\n" +
        "  --angle <id>   Post this slideshow to TikTok via Buffer\n" +
        "  --angle all    Post all slideshows in out/slideshows/\n" +
        "  --dry-run      Upload images but don't post to Buffer"
      );
      process.exit(0);
    }
  }
  return args;
}

// ─── File upload (uguu.se — free, 48h retention, no auth) ───────────────────

function uploadFile(filePath) {
  return new Promise((resolve, reject) => {
    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);
    const boundary = `boundary${Date.now()}`;

    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="files[]"; filename="${fileName}"\r\n` +
        `Content-Type: image/png\r\n\r\n`
      ),
      fileBuffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const options = {
      hostname: "uguu.se",
      path: "/upload",
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": body.length,
        "User-Agent": "Mozilla/5.0 recall-marketing/1.0",
      },
      timeout: 30000,
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          const url = parsed?.files?.[0]?.url;
          if (!url) throw new Error(`No URL in response: ${data}`);
          resolve(url);
        } catch {
          reject(new Error(`uguu.se upload failed: ${data}`));
        }
      });
    });

    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Upload timed out")); });
    req.write(body);
    req.end();
  });
}

// ─── Buffer GraphQL ───────────────────────────────────────────────────────────

function bufferPost({ channelId, schedulingType, mode, text, assets, metadata }, dryRun) {
  if (dryRun) {
    console.log(`  [dry-run] Would post to channel ${channelId} (${schedulingType}) with ${assets.length} images`);
    return Promise.resolve({ id: "dry-run" });
  }

  const mutation = `
    mutation CreatePost($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess { post { id status dueAt } }
        ... on InvalidInputError { message }
        ... on UnexpectedError { message }
        ... on LimitReachedError { message }
        ... on RestProxyError { message code }
      }
    }
  `;

  const variables = {
    input: {
      channelId,
      schedulingType,
      mode,
      text,
      assets: assets.map((url) => ({
        image: { url, metadata: { altText: "Recall study app" } },
      })),
      ...(metadata ? { metadata } : {}),
    },
  };

  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ query: mutation, variables });
    const options = {
      hostname: "api.buffer.com",
      path: "/graphql",
      method: "POST",
      headers: {
        Authorization: `Bearer ${BUFFER_TOKEN}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.errors) reject(new Error(JSON.stringify(parsed.errors)));
          else {
            const r = parsed.data?.createPost;
            if (r?.message) reject(new Error(`Buffer: ${r.message}`));
            else resolve(r?.post ?? r);
          }
        } catch { reject(new Error(`Non-JSON: ${data.slice(0, 200)}`)); }
      });
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

// ─── Per-slideshow posting ────────────────────────────────────────────────────

async function postSlideshow(angleId, dryRun) {
  const slideDir = path.join(SLIDESHOWS_DIR, angleId);
  const metaPath = path.join(slideDir, "metadata.json");

  if (!fs.existsSync(metaPath)) {
    console.warn(`  ⚠️  No metadata.json found for "${angleId}" — run generate-slides.mjs first`);
    return;
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  const caption = meta.fullCaption ?? `${meta.caption}\n\n${meta.hashtags}`;

  // Collect slide PNGs in order
  const slides = fs
    .readdirSync(slideDir)
    .filter((f) => /^slide-\d+\.png$/.test(f))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)[0]);
      const nb = parseInt(b.match(/\d+/)[0]);
      return na - nb;
    })
    .map((f) => path.join(slideDir, f));

  console.log(`\n📱 ${meta.angle} (${angleId})`);
  console.log(`   ${slides.length} slides to upload`);
  console.log(`   Caption: "${caption.slice(0, 60)}..."`);

  // Upload each slide
  const urls = [];
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    process.stdout.write(`  Uploading slide ${i + 1}/${slides.length}...`);

    if (dryRun) {
      process.stdout.write(` [dry-run]\n`);
      urls.push(`https://files.catbox.moe/dry-run-${i + 1}.png`);
    } else {
      const url = await uploadFile(slide);
      process.stdout.write(` ✓ ${url}\n`);
      urls.push(url);
    }
  }

  // Post to TikTok (notification mode — you add music before it goes live)
  console.log(`  Queuing → TikTok (notification — add music in app before publishing)...`);
  const tiktokPost = await bufferPost({
    channelId: CHANNELS.tiktok,
    schedulingType: "notification",
    mode: "addToQueue",
    text: caption,
    assets: urls,
    metadata: { tiktok: { title: caption.split("\n")[0].slice(0, 150) } },
  }, dryRun);
  if (!dryRun) console.log(`  ✓ TikTok queued: ${tiktokPost?.dueAt ?? "scheduled"}`);

  // Post to Instagram as carousel
  console.log(`  Queuing → Instagram (carousel)...`);
  const instaPost = await bufferPost({
    channelId: CHANNELS.instagram,
    schedulingType: "automatic",
    mode: "addToQueue",
    text: caption,
    assets: urls,
    metadata: {
      instagram: { type: "post", shouldShareToFeed: true },
    },
  }, dryRun);
  if (!dryRun) console.log(`  ✓ Instagram queued: ${instaPost?.dueAt ?? "scheduled"}`);

  // Save uploaded URLs to metadata
  if (!dryRun) {
    const updatedMeta = { ...meta, uploadedUrls: urls, bufferedAt: new Date().toISOString() };
    fs.writeFileSync(metaPath, JSON.stringify(updatedMeta, null, 2));
    console.log(`  ✓ metadata.json updated`);
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();

  if (!args.angle) {
    console.error("❌ --angle <id|all> is required");
    process.exit(1);
  }

  const allAngles = fs
    .readdirSync(SLIDESHOWS_DIR)
    .filter((d) => fs.statSync(path.join(SLIDESHOWS_DIR, d)).isDirectory());

  const targets = args.angle === "all" ? allAngles : [args.angle];

  console.log(`\n🚀 Buffer Poster — TikTok`);
  console.log(`   Angles: ${targets.join(", ")}`);
  console.log(`   Channel: app.recall (TikTok)`);
  if (args.dryRun) console.log(`   Mode: DRY RUN`);

  for (const angle of targets) {
    await postSlideshow(angle, args.dryRun);
  }

  if (!args.dryRun) {
    console.log(`\n✅ Done. Check your Buffer queue at https://publish.buffer.com`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
