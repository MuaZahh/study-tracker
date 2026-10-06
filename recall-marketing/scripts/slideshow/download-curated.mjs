#!/usr/bin/env node
/**
 * download-curated.mjs
 *
 * Downloads 50 handpicked Pexels photos into out/photos-curated/
 * These are specifically chosen for raw, candid, lifestyle vibes.
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(MARKETING_ROOT, "out", "photos-curated");
const PEXELS_KEY = process.env.PEXELS_API_KEY;

// 50 handpicked photo IDs — candid, lifestyle, cozy, real girls, study vibes
const CURATED_IDS = [
  // Candid stressed/tired studying
  4769486,  // student with book on head, stressed desk
  8086371,  // girl sleeping on books in library
  8086367,  // girl asleep on desk with notes
  8419623,  // student resting on desk, colorful hair
  9158508,  // exhausted student sleeping on books
  6281886,  // girl in hijab napping on textbooks
  9572685,  // tired student rubbing eyes, laptop + books

  // Cozy bedroom / writing / realness
  6698372,  // teen girl with afro writing in diary on bed
  6671714,  // girl studying on bed with laptop, cozy room
  8472794,  // girl with glasses reading book on bed
  6473410,  // girl on bed with laptop, posters behind
  6593796,  // girl lying on bed reading, cozy
  8189611,  // girl with guitar on bed, chill vibes
  10610412, // three girls on bed being themselves

  // Mirror selfie / casual
  29249364, // monochrome mirror selfie, stylish
  19749318, // girl in knit sweater mirror selfie
  21365354, // girl in striped shirt mirror selfie
  15442017, // blonde mirror selfie mustard shirt
  18194610, // girl in floral top, casual mirror shot
  8788701,  // asian girl mirror selfie, casual fit

  // Coffee shop window vibes
  20835051, // woman sipping tea by window, cozy cafe
  20153890, // girl with long hair, coffee by window
  25711178, // girl with iced coffee in cafe
  4750158,  // girl in leather jacket, coffee outdoors

  // Friends / campus / walking outside
  35890705, // group silhouette at sunset
  14267478, // two girls walking city street, arms out
  14267479, // two friends walking at sunset
  31884686, // friends walking toward beach at sunset
  33488270, // two friends walking through field at sunset

  // Actually studying / notes / focused
  19623254, // girl intensely writing notes
  8005438,  // girl in hoodie with headphones + notebook
  4769469,  // girl studying with open books casual
  7692679,  // teen girl writing homework at home
  16788497, // girl in hoodie under tree writing
  4769475,  // girl taking notes from textbook
  5427653,  // girl in classroom writing notes, focused
  5185080,  // overhead messy desk with equations

  // Cozy room / fairy lights / bedroom night vibes
  6496692,  // girl sitting on windowsill at night, lights
  36195637, // book open with fairy lights, cozy
  10577578, // tattooed hand holding jar of string lights
  34967547, // bedroom at night with fairy lights on window
  30427072, // cozy corner with flowers and string lights

  // Campus / autumn outdoor
  34623268, // students on campus lawn, sunny autumn
  20050655, // campus with brick building, autumn trees
  19446491, // gateway framed by autumn leaves
  35644425, // outdoor seating with autumn leaves

  // Extra candid lifestyle
  9906686,  // girls walking on road at sunset
  13540290, // girl behind glass window with phone at cafe
  35309464, // silhouette person in coffee shop at night
  20185297, // neon cafe sign through window, night
];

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

async function fetchPhotoSrc(id) {
  return new Promise((resolve, reject) => {
    const url = `https://api.pexels.com/v1/photos/${id}`;
    https.get(url, { headers: { Authorization: PEXELS_KEY } }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        try {
          const d = JSON.parse(body);
          resolve(d.src?.large2x || d.src?.large || null);
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!PEXELS_KEY) {
    console.error("❌ PEXELS_API_KEY not set");
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`\n🎯 Downloading ${CURATED_IDS.length} handpicked photos...`);
  console.log(`   Output: out/photos-curated/\n`);

  let done = 0;
  let failed = 0;

  for (const id of CURATED_IDS) {
    const filename = `pexels-${id}.jpg`;
    const destPath = path.join(OUT_DIR, filename);

    if (fs.existsSync(destPath)) {
      console.log(`  ⏭  ${filename} already exists`);
      done++;
      continue;
    }

    try {
      const srcUrl = await fetchPhotoSrc(id);
      if (!srcUrl) {
        console.log(`  ⚠️  ${id}: no src URL`);
        failed++;
        continue;
      }
      await downloadFile(srcUrl, destPath);
      done++;
      console.log(`  ✓ ${filename} (${done}/${CURATED_IDS.length})`);
    } catch (err) {
      console.error(`  ✗ ${id}: ${err.message}`);
      failed++;
    }

    await sleep(100);
  }

  console.log(`\n✅ Done! ${done} downloaded, ${failed} failed`);
  console.log(`   Find them in: out/photos-curated/`);
}

main().catch((err) => {
  console.error("❌ Fatal:", err.message);
  process.exit(1);
});
