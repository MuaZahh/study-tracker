#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  bufferGraphql,
  gqlString,
  loadEnvFiles,
  parseArgs,
  renderCaption,
  renderFirstComment,
  requireEnv,
  uploadVideoToSupabase,
} from "./social-utils.mjs";

loadEnvFiles();

const args = parseArgs(process.argv);

const batchDir = args.dir || args["batch-dir"];
const hasVideo = Boolean(args.video);
const hasVideoUrl = Boolean(args["video-url"]);

if (
  args.help ||
  (!hasVideo && !hasVideoUrl && !batchDir)
) {
  console.log(`Usage:
  npm run buffer:queue -- --video out/nekta-recall-ugc/01_The\\ 2am\\ Cycle.mp4 --platforms youtube,tiktok
  npm run buffer:queue -- --dir out/nekta-recall-ugc --platforms youtube,tiktok --caption-set active-recall
  npm run buffer:queue -- --video-url https://.../video.mp4 --platforms instagram --caption-set active-recall

Options:
  --video <path>          Local MP4/MOV/WebM to upload to Supabase Storage
  --video-url <url>       Already-hosted public video URL
  --dir <path>            Directory of local videos; uploads each file (see --batch-match)
  --batch-match <regex>   Filename filter (default: ^(0[1-9]|10)_.*\\.mp4$ for hero 01–10)
  --platforms <list>      Comma list: instagram,tiktok,youtube (default: instagram,tiktok)
  --caption-set <id>      Caption id from social-captions.json
  --caption <text>        Exact caption for all platforms
  --mode <mode>           addToQueue, shareNow, shareNext, customScheduled (default: addToQueue)
  --due-at <iso>          Required by Buffer for customScheduled
  --dry-run               Print payloads without calling Buffer / Supabase
`);
  process.exit(args.help ? 0 : 1);
}

const platforms = String(args.platforms ?? "instagram,tiktok")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter(Boolean);

const mode = String(args.mode ?? "addToQueue");
const dueAt = args["due-at"] ? String(args["due-at"]) : "";
const captionId = args["caption-set"] ? String(args["caption-set"]) : undefined;
const rawCaption = args.caption ? String(args.caption) : undefined;
const firstComment = renderFirstComment();
const dryRun = Boolean(args["dry-run"]);
const youtubeCategoryId =
  process.env.BUFFER_YOUTUBE_CATEGORY_ID?.trim() || "27";

/** Title for YouTube API (required). Strip numeric prefix from batch filenames. */
function youtubeTitleFromBasename(basename) {
  const base = basename.replace(/\.[^.]+$/, "");
  const m = base.match(/^[0-9]+_(.+)$/);
  const short = (m ? m[1] : base).trim();
  return `${short} | Recall`;
}

function channelIdFor(platform) {
  if (platform === "instagram") return requireEnv("BUFFER_INSTAGRAM_CHANNEL_ID");
  if (platform === "tiktok") return requireEnv("BUFFER_TIKTOK_CHANNEL_ID");
  if (platform === "youtube") return requireEnv("BUFFER_YOUTUBE_CHANNEL_ID");
  throw new Error(`Unsupported platform: ${platform}`);
}

function channelIdForRun(platform) {
  if (!dryRun) return channelIdFor(platform);
  const keys = {
    instagram: "BUFFER_INSTAGRAM_CHANNEL_ID",
    tiktok: "BUFFER_TIKTOK_CHANNEL_ID",
    youtube: "BUFFER_YOUTUBE_CHANNEL_ID",
  };
  const v = process.env[keys[platform]]?.trim();
  return v || `__SET_${keys[platform]}__`;
}

function createMutation({
  platform,
  channelId,
  caption,
  videoUrl,
  youtubeTitle,
}) {
  const dueAtLine = mode === "customScheduled"
    ? `dueAt: ${gqlString(dueAt)}`
    : "";

  let metadataLine = "";
  if (platform === "instagram") {
    metadataLine = `metadata: {
          instagram: {
            type: reel
            shouldShareToFeed: true
            ${firstComment ? `firstComment: ${gqlString(firstComment)}` : ""}
          }
        }`;
  } else if (platform === "youtube") {
    metadataLine = `metadata: {
          youtube: {
            title: ${gqlString(youtubeTitle)}
            categoryId: ${gqlString(youtubeCategoryId)}
            privacy: public
            madeForKids: false
          }
        }`;
  }

  return `
    mutation CreateRecallPost {
      createPost(input: {
        text: ${gqlString(caption)}
        channelId: ${gqlString(channelId)}
        schedulingType: automatic
        mode: ${mode}
        ${dueAtLine}
        assets: {
          videos: [{ url: ${gqlString(videoUrl)} }]
        }
        ${metadataLine}
        source: "recall-marketing-script"
      }) {
        ... on PostActionSuccess {
          post {
            id
            text
            dueAt
            status
            channelService
            assets {
              source
            }
            metadata {
              ... on InstagramPostMetadata {
                firstComment
                type
              }
              ... on TiktokPostMetadata {
                type
                title
              }
              ... on YoutubePostMetadata {
                title
              }
            }
          }
        }
        ... on MutationError {
          message
        }
      }
    }
  `;
}

async function queueOneVideo({ videoUrl, basenameForTitle }) {
  const youtubeTitle = youtubeTitleFromBasename(basenameForTitle || "Recall UGC.mp4");

  for (const platform of platforms) {
    const channelId = channelIdForRun(platform);
    const caption = renderCaption({ platform, captionId, rawCaption });
    const query = createMutation({
      platform,
      channelId,
      caption,
      videoUrl,
      youtubeTitle,
    });

    if (dryRun) {
      console.log(`\n--- ${platform} dry run (${basenameForTitle}) ---`);
      console.log(query);
      continue;
    }

    console.log(`Queueing ${platform} post in Buffer…`);
    const data = await bufferGraphql(query);
    const result = data.createPost;
    if (result?.message) {
      throw new Error(`Buffer ${platform} error: ${result.message}`);
    }
    console.log(
      `${platform}: queued post ${result.post.id}${result.post.dueAt ? ` for ${result.post.dueAt}` : ""}`,
    );
  }
}

/** Jobs: local file paths and/or single hosted URL */
function collectJobs() {
  if (hasVideoUrl) {
    return [{ kind: "url", url: String(args["video-url"]), label: "hosted" }];
  }
  if (hasVideo) {
    return [{ kind: "file", path: path.resolve(String(args.video)) }];
  }
  const dir = path.resolve(String(batchDir));
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`Not a directory: ${dir}`);
  }
  const re = new RegExp(String(args["batch-match"] ?? "^(0[1-9]|10)_.*\\.mp4$"));
  const names = fs
    .readdirSync(dir)
    .filter((f) => re.test(f))
    .sort();
  if (names.length === 0) {
    throw new Error(`No files in ${dir} matching ${re}`);
  }
  return names.map((name) => ({ kind: "file", path: path.join(dir, name) }));
}

const jobs = collectJobs();

for (const job of jobs) {
  let videoUrl = "";
  let basenameForTitle = "video.mp4";

  if (job.kind === "url") {
    videoUrl = job.url;
    basenameForTitle = "Recall UGC.mp4";
  } else {
    basenameForTitle = path.basename(job.path);
    console.log(`\n=== ${basenameForTitle} ===`);
    if (dryRun) {
      videoUrl = "https://example.com/dry-run-placeholder.mp4";
      console.log("(dry-run: skipping Supabase upload)");
    } else {
      console.log(`Uploading to Supabase Storage: ${job.path}`);
      videoUrl = await uploadVideoToSupabase(job.path);
      console.log(`Public video URL: ${videoUrl}`);
    }
  }

  await queueOneVideo({ videoUrl, basenameForTitle });
}
