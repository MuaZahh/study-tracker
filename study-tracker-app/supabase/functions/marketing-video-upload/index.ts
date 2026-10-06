const BUCKET = "recall-marketing-videos";
const MAX_BYTES = 50 * 1024 * 1024;
const SECRET_SHA256 =
  "73e5c14290aa0a7effefbd366ceb7a879dd290c7024a829ebaf1edc4079e0870";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-upload-secret, x-file-name",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

function safeFileName(value: string | null) {
  const fallback = `recall-${Date.now()}.mp4`;
  const base = (value || fallback)
    .split("/")
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || fallback;
}

async function supabaseStorageFetch(path: string, init: RequestInit = {}) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase function environment");
  }
  return fetch(`${supabaseUrl}/storage/v1${path}`, {
    ...init,
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      ...(init.headers ?? {}),
    },
  });
}

async function ensureBucket() {
  const existing = await supabaseStorageFetch(`/bucket/${BUCKET}`);
  if (existing.ok) return;
  const existingText = await existing.text();
  const bucketMissing =
    existing.status === 404 ||
    (existing.status === 400 && existingText.toLowerCase().includes("bucket not found"));
  if (!bucketMissing) {
    throw new Error(`Bucket lookup failed ${existing.status}: ${existingText}`);
  }

  const created = await supabaseStorageFetch("/bucket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: BUCKET,
      name: BUCKET,
      public: true,
      file_size_limit: MAX_BYTES,
      allowed_mime_types: ["video/mp4", "video/quicktime", "video/webm"],
    }),
  });
  if (!created.ok) {
    throw new Error(`Bucket create failed ${created.status}: ${await created.text()}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const secret = req.headers.get("x-upload-secret") ?? "";
    if (!secret || (await sha256(secret)) !== SECRET_SHA256) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contentType = req.headers.get("content-type") ?? "video/mp4";
    if (!["video/mp4", "video/quicktime", "video/webm"].includes(contentType)) {
      return new Response(JSON.stringify({ error: `Unsupported content-type: ${contentType}` }), {
        status: 415,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.arrayBuffer();
    if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
      return new Response(JSON.stringify({ error: "Invalid file size" }), {
        status: 413,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await ensureBucket();

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const fileName = safeFileName(req.headers.get("x-file-name"));
    const objectPath = `${year}/${month}/${crypto.randomUUID()}-${fileName}`;

    const uploaded = await supabaseStorageFetch(
      `/object/${BUCKET}/${objectPath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      {
        method: "POST",
        headers: {
          "Content-Type": contentType,
          "x-upsert": "false",
        },
        body,
      },
    );
    if (!uploaded.ok) {
      throw new Error(`Upload failed ${uploaded.status}: ${await uploaded.text()}`);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${objectPath
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    return new Response(JSON.stringify({ bucket: BUCKET, path: objectPath, publicUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
