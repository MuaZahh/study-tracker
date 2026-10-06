#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(MARKETING_ROOT, "out", "photos-curated");

const URLS = process.argv.slice(2);

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    const get = (u) => {
      https.get(u, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.pinterest.com/" } }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) { get(res.headers.location); return; }
        if (res.statusCode !== 200) { file.close(); try { fs.unlinkSync(destPath); } catch {} reject(new Error(`HTTP ${res.statusCode}`)); return; }
        res.pipe(file);
        file.on("finish", () => file.close(resolve));
        file.on("error", reject);
      }).on("error", reject);
    };
    get(url);
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let done = 0, failed = 0;
  for (const url of URLS) {
    const hash = url.split("/").slice(-3).join("_").replace(/[^a-z0-9_.]/gi, "_");
    const ext = url.split(".").pop().split("?")[0] || "jpg";
    const filename = `pinterest-${hash}.${ext}`;
    const destPath = path.join(OUT_DIR, filename);
    if (fs.existsSync(destPath)) { done++; continue; }
    try {
      await downloadFile(url, destPath);
      done++;
      process.stdout.write(`\r  ${done}/${URLS.length} downloaded`);
    } catch (e) {
      failed++;
    }
    await new Promise(r => setTimeout(r, 80));
  }
  console.log(`\n✅ ${done} downloaded, ${failed} failed`);
}

main().catch(e => { console.error(e.message); process.exit(1); });
