#!/usr/bin/env node
/**
 * download-pinterest.mjs
 * Downloads all pins from a Pinterest saved board using session cookies.
 * Usage: node scripts/slideshow/download-pinterest.mjs
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(MARKETING_ROOT, "out", "photos-curated");

const COOKIES = `_auth=1; _pinterest_sess=TWc9PSZDRmVVSXpPcUpUM05WNFpBTmhsdjBQYzVYOHhGU3dCNmZscDI2eHNjWDArMXlvNFNiZmV4d0dITU1YRzVycnBUQlpnMk5iYmlyaG9tUm12Mm96eFFqU00zRVdvQXVQUk1LZFk5NjBJcHNib2ljb003dURTVXZOLzZDUi82WURkdW8zMS9PYTdISWJNRzNZMzNLSXExOWxiQnNseEZpWkV6amduWmJlK1hEUUFWRENKa3FSMDMvb0NKQkFmbUcrekt3RGRjTmdWSVFrTmdBbmlmMlBpL0NZdmhUdzRzOVdUaExjNFQwZ09Hd09naGhpNVNwZURzMW0xMW5RdTNRU0k0T3BCbW9mdmpKbTBQT3pQVlRhdnp1MGNMekRLUkpPOWpWczNPWVcvMzBxcHZ2ckZWeEhpREYwOUZ3NWZ6ZjFpVE9yRU9LYjR6OUJzem5XMGVwVHR6NGdCdFppSHlaRDl4d0JURE8rY3I1Z2xwcWNFeVN6YzVPbTkxS3ZwMmtDUFBUU2c3WXp3bmNNOGxOeERUQTlqbGFMNVY2R001dmNOekk3cHA5QlBtMjJ6ejd5Wk13QzV4L0JHYXlXSzM1Nm8zWVh3RFhqMzNuOWJZdEpGOWxKRzlCWnBLdFMzNm4zT3lyQnp1MkUxNjMvMG1vbUlxbjVoQTBHOGNqNHFWa1B0bFNSMktoUXc4VlBDaVB6cHk3Y1I0eDkzT1o5VHNvWjFLNWh2V0IzakZsZCtrWTIvV0xFbThuQ2czMU9ueVBVZDFuV1lWbitpSlZFZHZsdWJPVzB4MExjUi9WY2Q2b2NLWFBwWnNHbXI5UTd0d21RaGR0OTlNZ1BNazFFbzVpS2pzNGR4RTlsQm1jUEtNNCs5cWY0aFJtUUVuSHk0Y3BLRWVrWjZDMzl1MFcxVUJQSjNCamo1TFZ4QVRlMTUvcVRmSm1ueHVBZ3l1c1h2amlCOEJiaGxFUWh4WjJUVmxvcU5XanMvMExGd3V6YkVlKzg5K3F6N1puSEdUZ3FHSW5pWGh2ZGdUS2trdEgzSWFhVGRCZ1NUNUNsVkZqNjRRa0doQ2EwMEd2c2FIMW5aZnJyYzBTUTFXNC8vZDJmWGJtYTZZYkNWRDdrWjBTUTgrUWJYVnZJdmkzQjZTMmRjc3k5bnd2L1k0MStxeWZHZzFBWlI2cHAyZ2xib0ptOXpYdTI2Q3YraE9tVTdyWnc0dG83elV0Sk5ZZHNVYThqQk40SzU4UVZGNWZ3TysrOUNmM3pDeHFyOHVRaHpSWSt3ekIzTndZdnJWcUhHQ3EwZzhZcExNNmFQTXZzWnhhcmdLVjB1MGxSSE5Vb0R1MlE3OTNaSkxPZ2xWQWtCOHdGNzZOdkxrN0JKMVNyRHdIWkdoUEVMWVJjUEFtTlBFRWZnZ3RITlB0VU1zZnFwWnBwaXQ0NWYwejNxVUo2aDBWSXpMdll0UTl0aVBTTWp5NklXZUFmUitkTWJUSnJDNmNqaVZGS3F6MVl5U213OFUrWDhpU2dWendadlRMOGNYS0xTRnFSd1hYZFhxWmk2MTd5MWxQakpNd1pvQkU0VFo3UmhkZzd2cUtvbjllVEdZVnFhVXJXYk5OdmNpU2syVzY2cEN2b2ttM1dOT1N6bzM0MUtoTW1RSlBlaUdGV0laR08zb2h5ZkRmb0FSNlE1VDRJNytycUE1T1RUczMycGMwc0hRR3M4K21WcDlRUVJZbS9ORHEyYm5YVGpwQ3BJdStYdS9pWmRTZ1hnRXl6enk3VUJzRzRRbyt0bVJVYXJ5a1NtSlpYVHEmNTh4S0UwcS9uWVZiNnBkYWFTNW9GMHhTcGNFPQ==; csrftoken=a146a9914b2da21768bb0fece37a415e; sessionFunnelEventLogged=1; _b="AZT445VpxytAKbcVCxeDRn831cxDoPhFjYt3CssQrkOT87mjmlfmKiIE41QCZb2WtKE="`;
const CSRF = "a146a9914b2da21768bb0fece37a415e";
const USERNAME = "muaadhzaheem";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function httpsGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        return httpsGet(res.headers.location, headers).then(resolve).catch(reject);
      }
      const encoding = res.headers["content-encoding"];
      let stream = res;
      if (encoding === "gzip") stream = res.pipe(zlib.createGunzip());
      else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
      else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
      let body = "";
      stream.on("data", (c) => (body += c));
      stream.on("end", () => resolve({ status: res.statusCode, body }));
      stream.on("error", reject);
    });
    req.on("error", reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    const get = (u) => {
      https.get(u, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.pinterest.com/" } }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          get(res.headers.location);
          return;
        }
        if (res.statusCode !== 200) {
          file.close();
          fs.unlinkSync(destPath);
          reject(new Error(`HTTP ${res.statusCode}`));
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

async function fetchPinsPage(bookmark = null) {
  const options = {
    username: USERNAME,
    page_size: 100,
    ...(bookmark ? { bookmarks: [bookmark] } : {}),
  };

  const data = encodeURIComponent(JSON.stringify({ options, context: {} }));
  const sourceUrl = encodeURIComponent(`/${USERNAME}/_pins/`);
  const url = `https://www.pinterest.com/resource/UserPinsResource/get/?source_url=${sourceUrl}&data=${data}&_=${Date.now()}`;

  const { status, body } = await httpsGet(url, {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Cookie: COOKIES,
    "X-CSRFToken": CSRF,
    "X-Pinterest-AppState": "active",
    "X-Requested-With": "XMLHttpRequest",
    Accept: "application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate, br",
    "Cache-Control": "no-cache",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    Referer: `https://www.pinterest.com/${USERNAME}/_pins/`,
    Origin: "https://www.pinterest.com",
  });

  if (status !== 200) throw new Error(`API returned ${status}: ${body.slice(0, 200)}`);

  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`JSON parse failed: ${body.slice(0, 300)}`);
  }
}

function extractImageUrl(pin) {
  const images = pin?.images;
  if (!images) return null;
  return (
    images?.orig?.url ||
    images?.["736x"]?.url ||
    images?.["600x"]?.url ||
    images?.["474x"]?.url ||
    null
  );
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`\n📌 Pinterest Pin Downloader`);
  console.log(`   User: ${USERNAME}`);
  console.log(`   Output: out/photos-curated/\n`);

  const allUrls = [];
  let bookmark = null;
  let page = 0;

  while (true) {
    page++;
    console.log(`  Fetching page ${page}${bookmark ? " (with bookmark)" : ""}...`);

    let json;
    try {
      json = await fetchPinsPage(bookmark);
    } catch (err) {
      console.error(`  ❌ API error: ${err.message}`);
      break;
    }

    const data = json?.resource_response?.data || [];
    const nextBookmark = json?.resource_response?.bookmark;

    console.log(`  → Got ${data.length} pins`);

    for (const pin of data) {
      const url = extractImageUrl(pin);
      if (url) allUrls.push({ url, id: pin.id || String(allUrls.length) });
    }

    if (!nextBookmark || nextBookmark === "-end-" || data.length === 0) break;
    bookmark = nextBookmark;
    await sleep(300);
  }

  console.log(`\n  Found ${allUrls.length} images total. Downloading...\n`);

  // Clear old pexels files first
  const existing = fs.readdirSync(OUT_DIR);
  let cleared = 0;
  for (const f of existing) {
    if (f.startsWith("pexels-") && f.endsWith(".jpg")) {
      fs.unlinkSync(path.join(OUT_DIR, f));
      cleared++;
    }
  }
  if (cleared > 0) console.log(`  🗑  Removed ${cleared} old Pexels files\n`);

  let done = 0;
  let failed = 0;

  for (const { url, id } of allUrls) {
    const ext = url.split(".").pop().split("?")[0] || "jpg";
    const filename = `pinterest-${id}.${ext}`;
    const destPath = path.join(OUT_DIR, filename);

    if (fs.existsSync(destPath)) {
      done++;
      continue;
    }

    try {
      await downloadFile(url, destPath);
      done++;
      process.stdout.write(`\r  Downloaded: ${done}/${allUrls.length} | Failed: ${failed}`);
    } catch (err) {
      failed++;
      process.stdout.write(`\r  Downloaded: ${done}/${allUrls.length} | Failed: ${failed}`);
    }

    await sleep(80);
  }

  console.log(`\n\n✅ Done! ${done} downloaded, ${failed} failed`);
  console.log(`   Photos in: out/photos-curated/`);
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
