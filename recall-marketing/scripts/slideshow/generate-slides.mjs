#!/usr/bin/env node
/**
 * generate-slides.mjs
 *
 * Generates a complete set of TikTok slideshow images for Recall.
 * For each angle in slides-content.mjs:
 *   1. Picks a random real photo from out/photos/ as background
 *   2. Composites a rounded text bubble overlay using sharp + SVG
 *   3. Saves all slides to out/slideshows/<angle-id>/slide-N.png
 *   4. Writes a metadata.json with caption + hashtags ready to schedule
 *
 * Usage:
 *   node scripts/slideshow/generate-slides.mjs
 *   node scripts/slideshow/generate-slides.mjs --angle decision-fatigue
 *   node scripts/slideshow/generate-slides.mjs --angle forgetting-loop --dry-run
 *
 * Requires: out/photos/ populated by download-photos.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { SLIDESHOWS } from "./slides-content.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MARKETING_ROOT = path.resolve(__dirname, "../..");
const OUT_ROOT = path.join(MARKETING_ROOT, "out", "slideshows");
const PHOTOS_DIR = path.join(MARKETING_ROOT, "out", "photos-curated");

// ─── Config ──────────────────────────────────────────────────────────────────

const SLIDE_WIDTH = 1080;
const SLIDE_HEIGHT = 1920;

// Font sizes — TikTok scale on 1080px wide
const FONT_SIZES = { large: 84, medium: 68, small: 52 };

// ─── Photo pool ──────────────────────────────────────────────────────────────

// Photos that contain a person — used for the final (closing) slide
const PERSON_PHOTOS = [
  "pinterest_pin_05.jpg",
  "pinterest_pin_06.jpg",
  "pinterest_pin_08.jpg",
  "pinterest_pin_17.jpg",
  "pinterest_pin_19.jpg",
];

function loadPhotoPool() {
  if (!fs.existsSync(PHOTOS_DIR)) {
    console.error(`❌ Photos directory not found: ${PHOTOS_DIR}`);
    console.error(`   Run: npm run slides:download-photos first`);
    process.exit(1);
  }
  const photos = fs.readdirSync(PHOTOS_DIR).filter((f) => /\.(jpg|jpeg|png)$/i.test(f));
  if (photos.length === 0) {
    console.error(`❌ No photos found in ${PHOTOS_DIR}`);
    console.error(`   Run: npm run slides:download-photos first`);
    process.exit(1);
  }
  return photos.map((f) => path.join(PHOTOS_DIR, f));
}

function loadPersonPhotoPool() {
  return PERSON_PHOTOS
    .map((f) => path.join(PHOTOS_DIR, f))
    .filter((p) => fs.existsSync(p));
}

function pickRandom(pool) {
  return pool[Math.floor(Math.random() * pool.length)];
}

// ─── Args ────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = { angle: null, dryRun: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--angle") args.angle = argv[++i];
    if (argv[i] === "--dry-run") args.dryRun = true;
    if (argv[i] === "--help") {
      console.log(
        "Usage: node generate-slides.mjs [--angle <id>] [--dry-run]\n" +
        "  --angle <id>   Only generate slides for this angle id\n" +
        "  --dry-run      Print plan without making API calls or writing files"
      );
      process.exit(0);
    }
  }
  return args;
}

// ─── Text rendering — TikTok style: tight pill per line ─────────────────────

function wrapText(text, maxCharsPerLine = 22) {
  const lines = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }
    if (paragraph.length <= maxCharsPerLine) {
      lines.push(paragraph);
    } else {
      const words = paragraph.split(" ");
      let current = "";
      for (const word of words) {
        if ((current + " " + word).trim().length > maxCharsPerLine) {
          if (current) lines.push(current.trim());
          current = word;
        } else {
          current = (current + " " + word).trim();
        }
      }
      if (current) lines.push(current.trim());
    }
  }
  return lines;
}

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Approximate text width based on character count and font size
function approxTextWidth(text, fontSize) {
  // Average char width is roughly 0.55x font size for bold sans-serif
  return text.length * fontSize * 0.55;
}

function buildBubbleSvg(text, fontSize, isRecallSlide = false) {
  // Montserrat Black + thick stroke = TikTok-native look
  // Upper-third placement keeps text clear of TikTok UI (bottom) and in the eye-landing zone
  // avg Montserrat Black char width ~0.54x fontSize
  const charsPerLine = Math.round(980 / (fontSize * 0.54));
  const lines = wrapText(text, charsPerLine).filter(l => l.trim() !== "");

  const lineHeight = fontSize * 1.3;
  const totalBlockH = lines.length * lineHeight;

  // Just above center — sits naturally in the mid-upper area, clear of TikTok UI
  const blockTopY = Math.round(SLIDE_HEIGHT * 0.30);
  const blockCenterY = blockTopY + 160;
  const startY = blockCenterY - totalBlockH / 2;

  // Stroke width scales with font size — 6px at 1024px wide, we're at 1080px
  const strokeW = Math.round(fontSize * 0.08);

  const textEls = lines.map((line, i) => {
    const y = startY + i * lineHeight + fontSize * 0.82;
    // paint-order: stroke fill — stroke renders behind fill so edges stay clean
    return `<text
      x="${SLIDE_WIDTH / 2}"
      y="${y.toFixed(1)}"
      text-anchor="middle"
      font-family="Montserrat, Inter, Arial Black, sans-serif"
      font-weight="900"
      font-size="${fontSize}"
      fill="white"
      stroke="black"
      stroke-width="${strokeW}"
      stroke-linejoin="round"
      paint-order="stroke fill"
    >${escapeXml(line)}</text>`;
  });

  return Buffer.from(`<svg width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    ${textEls.join("\n    ")}
  </svg>`);
}

// ─── Background from local photo pool ────────────────────────────────────────

async function makePhotoBackground(photoPath) {
  return sharp(photoPath)
    .resize(SLIDE_WIDTH, SLIDE_HEIGHT, { fit: "cover", position: "center" })
    .png()
    .toBuffer();
}

// ─── Slide compositor ────────────────────────────────────────────────────────

async function getBackgroundBrightness(imageBuffer) {
  // Sample the middle third of the image where text will go
  const { data } = await sharp(imageBuffer)
    .resize(20, 20)
    .raw()
    .toBuffer({ resolveWithObject: true });
  let total = 0;
  for (let i = 0; i < data.length; i += 3) {
    total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return total / (data.length / 3); // 0-255
}

async function compositeSlide(background, text, fontSize, isRecallSlide) {
  const svgOverlay = buildBubbleSvg(text, fontSize, isRecallSlide);
  return sharp(background)
    .composite([{ input: svgOverlay, blend: "over" }])
    .png()
    .toBuffer();
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function generateSlideshow(slideshow, outDir, photoPool, personPool, dryRun) {
  console.log(`\n📱 Angle: ${slideshow.angle} (${slideshow.id})`);

  if (dryRun) {
    console.log(`  [dry-run] Would generate ${slideshow.slides.length} slides from ${photoPool.length} photos`);
    slideshow.slides.forEach((s, i) => {
      console.log(`  slide ${i + 1}: random photo — "${s.text.slice(0, 40).replace(/\n/g, " ")}..."`);
    });
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });

  for (let i = 0; i < slideshow.slides.length; i++) {
    const slide = slideshow.slides[i];
    const slideNum = i + 1;
    const outFile = path.join(outDir, `slide-${slideNum}.png`);
    const fontSize = FONT_SIZES[slide.textSize] ?? FONT_SIZES.medium;

    const isLastSlide = i === slideshow.slides.length - 1;
    const pool = isLastSlide && personPool.length > 0 ? personPool : photoPool;
    const photoPath = pickRandom(pool);
    console.log(`  slide ${slideNum}/${slideshow.slides.length}: ${path.basename(photoPath)} — "${slide.text.slice(0, 30).replace(/\n/g, " ")}..."`);

    const background = await makePhotoBackground(photoPath);
    const final = await compositeSlide(background, slide.text, fontSize, slide.isRecallSlide ?? false);

    fs.writeFileSync(outFile, final);
    console.log(`    ✓ saved ${path.relative(MARKETING_ROOT, outFile)}`);
  }

  const metadata = {
    id: slideshow.id,
    angle: slideshow.angle,
    generatedAt: new Date().toISOString(),
    slideCount: slideshow.slides.length,
    caption: slideshow.caption,
    hashtags: slideshow.hashtags,
    fullCaption: `${slideshow.caption}\n\n${slideshow.hashtags}`,
    slides: slideshow.slides.map((s, i) => ({
      index: i + 1,
      file: `slide-${i + 1}.png`,
      text: s.text,
      isRecallSlide: s.isRecallSlide ?? false,
    })),
  };

  fs.writeFileSync(path.join(outDir, "metadata.json"), JSON.stringify(metadata, null, 2));
  console.log(`  ✓ metadata.json written`);
}

async function main() {
  const args = parseArgs();

  const photoPool = args.dryRun ? ["(dry-run)"] : loadPhotoPool();
  const personPool = args.dryRun ? ["(dry-run)"] : loadPersonPhotoPool();

  const targets = args.angle
    ? SLIDESHOWS.filter((s) => s.id === args.angle)
    : SLIDESHOWS;

  if (targets.length === 0) {
    console.error(`❌ No slideshow found with id "${args.angle}"`);
    console.error(`   Available: ${SLIDESHOWS.map((s) => s.id).join(", ")}`);
    process.exit(1);
  }

  const totalSlides = targets.flatMap((s) => s.slides).length;

  console.log(`\n🎬 Recall Slideshow Generator`);
  console.log(`   Angles: ${targets.map((s) => s.id).join(", ")}`);
  console.log(`   Total slides: ${totalSlides}`);
  console.log(`   Photo pool: ${photoPool.length} photos`);
  console.log(`   Output: out/slideshows/`);
  console.log(`   Cost: $0.00 (local photos)`);
  if (args.dryRun) console.log(`   Mode: DRY RUN`);

  for (const slideshow of targets) {
    const outDir = path.join(OUT_ROOT, slideshow.id);
    await generateSlideshow(slideshow, outDir, photoPool, personPool, args.dryRun);
  }

  if (!args.dryRun) {
    console.log(`\n✅ All done. Find your slideshows in out/slideshows/`);
    console.log(`   Each folder has slide-1.png through slide-N.png + metadata.json`);
    console.log(`   Upload the slides in order to TikTok as a photo slideshow`);
    console.log(`   Copy the caption from metadata.json`);
  }
}

main().catch((err) => {
  console.error("❌ Fatal error:", err.message);
  process.exit(1);
});
