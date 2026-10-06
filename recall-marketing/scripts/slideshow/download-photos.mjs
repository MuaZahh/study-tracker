#!/usr/bin/env node
/**
 * download-photos.mjs
 *
 * Downloads ~1000 lifestyle/study photos from Pexels into
 * out/photos/ for use as slideshow backgrounds.
 *
 * Usage:
 *   PEXELS_API_KEY=xxx node scripts/slideshow/download-photos.mjs
 *   PEXELS_API_KEY=xxx node scripts/slideshow/download-photos.mjs --limit 200
 *   PEXELS_API_KEY=xxx node scripts/slideshow/download-photos.mjs --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(MARKETING_ROOT, "out", "photos");

const PEXELS_KEY = process.env.PEXELS_API_KEY;

// Search queries — mix of study, lifestyle, aesthetic vibes
const QUERIES = [
  { q: "girl studying library", perPage: 80 },
  { q: "students campus walking", perPage: 80 },
  { q: "aesthetic study desk", perPage: 80 },
  { q: "girl coffee shop laptop", perPage: 80 },
  { q: "open textbook notes", perPage: 80 },
  { q: "library bookshelves interior", perPage: 80 },
  { q: "student dormroom aesthetic", perPage: 60 },
  { q: "university lecture hall", perPage: 60 },
  { q: "girl window light reading", perPage: 60 },
  { q: "morning routine lifestyle", perPage: 60 },
  { q: "notebook pen writing", perPage: 60 },
  { q: "campus outdoor students", perPage: 60 },
  { q: "aesthetic room interior", perPage: 40 },
  { q: "city lifestyle young woman", perPage: 40 },
  { q: "flashcards study revision", perPage: 40 },
];

function parseArgs() {
  const argv = process.argv.slice(2);
  const args = { dryRun: false, limit: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--limit") args.limit = parseInt(argv[++i], 10);
  }
  return args;
}

async function pexelsSearch(query, perPage, page = 1) {
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}&orientation=portrait`;
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { Authorization: PEXELS_KEY } }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(new Error(`JSON parse failed: ${body.slice(0, 200)}`));
        }
      });
    });
    req.on("error", reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    const get = (u) => {
      https.get(u, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          get(res.headers.location);
          return;
        }
        res.pipe(file);
        file.on("finish", () => file.close(resolve));
        file.on("error", reject);
      }).on("error", reject);
    };
    get(url);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const args = parseArgs();

  if (!PEXELS_KEY && !args.dryRun) {
    console.error("❌ PEXELS_API_KEY environment variable not set.");
    console.error("   Run: export PEXELS_API_KEY=your_key_here");
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const existing = new Set(fs.readdirSync(OUT_DIR).filter((f) => f.endsWith(".jpg")));
  console.log(`\n📸 Pexels Photo Downloader`);
  console.log(`   Output: out/photos/`);
  console.log(`   Already downloaded: ${existing.size} photos`);
  if (args.dryRun) console.log(`   Mode: DRY RUN`);

  let totalDownloaded = 0;
  let totalSkipped = 0;

  for (const { q, perPage } of QUERIES) {
    if (args.limit && totalDownloaded >= args.limit) break;

    console.log(`\n🔍 "${q}" (requesting ${perPage})...`);

    if (args.dryRun) {
      console.log(`   [dry-run] Would fetch up to ${perPage} photos`);
      continue;
    }

    let data;
    try {
      data = await pexelsSearch(q, perPage);
    } catch (err) {
      console.error(`   ⚠️  Search failed: ${err.message}`);
      continue;
    }

    if (!data.photos || data.photos.length === 0) {
      console.log(`   No results found`);
      continue;
    }

    console.log(`   Found ${data.photos.length} photos`);

    for (const photo of data.photos) {
      if (args.limit && totalDownloaded >= args.limit) break;

      const filename = `pexels-${photo.id}.jpg`;
      const destPath = path.join(OUT_DIR, filename);

      if (existing.has(filename)) {
        totalSkipped++;
        continue;
      }

      // Use large2x for best portrait quality, fallback to large
      const imgUrl = photo.src.large2x || photo.src.large;

      try {
        await downloadFile(imgUrl, destPath);
        existing.add(filename);
        totalDownloaded++;
        process.stdout.write(`\r   Downloaded: ${totalDownloaded} | Skipped: ${totalSkipped}`);
      } catch (err) {
        console.error(`\n   ⚠️  Failed ${photo.id}: ${err.message}`);
      }

      // Be polite to API — small delay between downloads
      await sleep(50);
    }

    console.log(`\n   ✓ Batch done`);

    // Respect rate limits between search queries
    await sleep(500);
  }

  const finalCount = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith(".jpg")).length;
  console.log(`\n✅ Done!`);
  console.log(`   Total in out/photos/: ${finalCount} photos`);
  console.log(`   Downloaded this run: ${totalDownloaded}`);
  console.log(`   Skipped (already existed): ${totalSkipped}`);
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
