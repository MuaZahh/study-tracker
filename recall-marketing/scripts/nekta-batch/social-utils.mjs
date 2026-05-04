import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RECALL_MARKETING_ROOT = path.join(__dirname, "..", "..");

export function loadEnvFiles() {
  for (const filePath of [
    path.join(__dirname, ".env"),
    path.join(RECALL_MARKETING_ROOT, ".env"),
    path.join(process.cwd(), ".env"),
  ]) {
    if (!fs.existsSync(filePath)) continue;
    const text = fs.readFileSync(filePath, "utf8");
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const m = t.match(/^(?:export\s+)?([\w]+)=(.*)$/);
      if (!m) continue;
      let val = m[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    }
  }
}

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      out._.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next == null || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}. Add it to scripts/nekta-batch/.env.`);
  }
  return value;
}

export async function bufferGraphql(query, variables = {}) {
  const apiKey = requireEnv("BUFFER_API_KEY");
  const response = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Buffer HTTP ${response.status}: ${JSON.stringify(body)}`);
  }
  if (body?.errors?.length) {
    throw new Error(`Buffer GraphQL error: ${JSON.stringify(body.errors)}`);
  }
  return body.data;
}

export function gqlString(value) {
  return JSON.stringify(String(value ?? ""));
}

export function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".webm") return "video/webm";
  return "video/mp4";
}

export function makeStorageObjectPath(filePath) {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const base = path
    .basename(filePath)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-");
  const hash = crypto
    .createHash("sha256")
    .update(`${filePath}:${fs.statSync(filePath).mtimeMs}:${Date.now()}`)
    .digest("hex")
    .slice(0, 8);
  return `${yyyy}/${mm}/${hash}-${base}`;
}

export async function ensurePublicSupabaseBucket({
  supabaseUrl,
  serviceRoleKey,
  bucket,
}) {
  const bucketUrl = `${supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`;
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };
  const existing = await fetch(bucketUrl, { headers });
  if (existing.ok) return;
  if (existing.status !== 404) {
    const text = await existing.text();
    throw new Error(`Supabase bucket lookup failed ${existing.status}: ${text}`);
  }

  const created = await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: true,
      file_size_limit: 524288000,
      allowed_mime_types: ["video/mp4", "video/quicktime", "video/webm"],
    }),
  });
  if (!created.ok) {
    const text = await created.text();
    throw new Error(`Supabase bucket create failed ${created.status}: ${text}`);
  }
}

export async function uploadVideoToSupabase(filePath) {
  const supabaseUrl = requireEnv("SUPABASE_URL").replace(/\/+$/, "");
  const uploadSecret = process.env.SUPABASE_MARKETING_UPLOAD_SECRET?.trim();
  if (uploadSecret) {
    return uploadVideoViaEdgeFunction(filePath, supabaseUrl, uploadSecret);
  }

  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const bucket = process.env.SUPABASE_MARKETING_BUCKET?.trim() ||
    "recall-marketing-videos";

  if (!fs.existsSync(filePath)) {
    throw new Error(`Video file not found: ${filePath}`);
  }

  await ensurePublicSupabaseBucket({ supabaseUrl, serviceRoleKey, bucket });

  const objectPath = makeStorageObjectPath(filePath);
  const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": guessContentType(filePath),
      "x-upsert": "false",
    },
    body: fs.createReadStream(filePath),
    duplex: "half",
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase upload failed ${response.status}: ${text}`);
  }

  return `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

async function uploadVideoViaEdgeFunction(filePath, supabaseUrl, uploadSecret) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Video file not found: ${filePath}`);
  }
  const response = await fetch(
    `${supabaseUrl}/functions/v1/marketing-video-upload`,
    {
      method: "POST",
      headers: {
        "Content-Type": guessContentType(filePath),
        "x-upload-secret": uploadSecret,
        "x-file-name": path.basename(filePath),
      },
      body: fs.createReadStream(filePath),
      duplex: "half",
    },
  );
  const body = await response.json().catch(async () => ({
    error: await response.text(),
  }));
  if (!response.ok) {
    throw new Error(
      `Marketing upload function failed ${response.status}: ${JSON.stringify(body)}`,
    );
  }
  if (!body.publicUrl) {
    throw new Error(`Marketing upload function returned no publicUrl`);
  }
  return body.publicUrl;
}

export function loadCaptions() {
  const captionsPath = path.join(__dirname, "social-captions.json");
  return JSON.parse(fs.readFileSync(captionsPath, "utf8"));
}

export function renderCaption({ platform, captionId, rawCaption }) {
  const config = loadCaptions();
  const entry =
    config.captions.find((c) => c.id === captionId) ?? config.captions[0];
  const url =
    process.env.RECALL_DOWNLOAD_URL?.trim() ||
    process.env.RECALL_BIO_URL?.trim() ||
    "";
  const linkInBio = config.defaults.linkInBio;
  const hashtags = config.defaults.hashtags[platform] ?? "";
  const template = rawCaption || entry[platform] || entry.instagram;

  return template
    .replaceAll("{{url}}", url)
    .replaceAll("{{linkInBio}}", linkInBio)
    .replaceAll("{{hashtags}}", hashtags)
    .trim();
}

export function renderFirstComment() {
  const config = loadCaptions();
  const url =
    process.env.RECALL_DOWNLOAD_URL?.trim() ||
    process.env.RECALL_BIO_URL?.trim() ||
    "";
  if (!url) return "";
  return config.defaults.firstComment.replaceAll("{{url}}", url).trim();
}
