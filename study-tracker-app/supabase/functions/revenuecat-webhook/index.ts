import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ---------------------------------------------------------------------------
// RevenueCat Webhook Handler
// ---------------------------------------------------------------------------
// Receives server-to-server webhook events from RevenueCat and updates the
// user's subscription / credit status in the `profiles` table using the
// service_role key (bypasses RLS).
// ---------------------------------------------------------------------------

// -- Types ------------------------------------------------------------------

interface RevenueCatEvent {
  id?: string;
  type: string;
  app_user_id: string;
  product_id: string;
  entitlement_ids?: string[];
  expiration_at_ms?: number | null;
  purchased_at_ms?: number | null;
  store?: string;
}

interface WebhookPayload {
  api_version: string;
  event: RevenueCatEvent;
}

// -- Constants --------------------------------------------------------------

const ENTITLEMENT_ID = "recall_plus";

type SupabaseServiceClient = ReturnType<typeof createClient<any>>;

const CREDIT_PACK_AMOUNTS: Record<string, number> = {
  // Live product IDs (confirmed in RevenueCat dashboard 2026-04-20).
  recall_50_credits: 50,
  recall_100_credits: 100,
  // Legacy IDs kept temporarily for in-flight webhook retries. Remove after
  // production RevenueCat logs show zero occurrences for a few months.
  recall_credits_50: 50,
  recall_credits_100: 100,
  ai_credits_50: 50,
  ai_credits_100: 100,
};

const SUBSCRIPTION_ACTIVATE_EVENTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
]);

const SUBSCRIPTION_DEACTIVATE_EVENTS = new Set([
  "EXPIRATION",
]);

// CANCELLATION means the user cancelled auto-renewal but still has access
// until the end of the billing period. We must NOT revoke is_pro here —
// only EXPIRATION should do that.

// -- Helpers ----------------------------------------------------------------

function unauthorizedResponse(): Response {
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Returns true when the event carries the `recall_plus` entitlement,
 * indicating it relates to the pro subscription (not a credit pack).
 */
function isProSubscriptionEvent(event: RevenueCatEvent): boolean {
  return Array.isArray(event.entitlement_ids) &&
    event.entitlement_ids.includes(ENTITLEMENT_ID);
}

/**
 * Postgres unique-violation on primary key (`event_id`).
 * PostgREST returns code 23505; message often includes "duplicate key".
 */
function isUniqueViolationClaimError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string }).code;
  const msg =
    `${(error as { message?: string }).message ?? ""} ${(error as { details?: string }).details ?? ""}`
      .toLowerCase();
  return code === "23505" || msg.includes("duplicate key") ||
    msg.includes("unique constraint");
}

/**
 * Releases the idempotency claim so RevenueCat retries can re-run after a transient failure.
 */
async function releaseWebhookClaim(
  supabase: SupabaseServiceClient,
  eventId: string,
): Promise<void> {
  await supabase.from("webhook_events").delete().eq("event_id", eventId);
}

// -- Main handler -----------------------------------------------------------

Deno.serve(async (req: Request): Promise<Response> => {
  // 1. Only accept POST requests
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // 2. Verify the shared webhook secret
  const webhookSecret = Deno.env.get("REVENUECAT_WEBHOOK_SECRET");
  if (!webhookSecret) {
    console.error("[revenuecat-webhook] REVENUECAT_WEBHOOK_SECRET is not set");
    // Return 200 so RevenueCat does not retry while we fix config
    return jsonResponse({ error: "Server misconfiguration" }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;

  if (token !== webhookSecret) {
    console.warn("[revenuecat-webhook] Invalid authorization header");
    return unauthorizedResponse();
  }

  // 3. Parse the request body
  let payload: WebhookPayload;
  try {
    payload = await req.json();
  } catch {
    console.error("[revenuecat-webhook] Failed to parse request body");
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const event = payload?.event;
  if (!event?.type || !event?.app_user_id) {
    console.error("[revenuecat-webhook] Missing event type or app_user_id");
    return jsonResponse({ error: "Invalid payload" }, 400);
  }

  const userId = event.app_user_id;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(userId)) {
    return jsonResponse({ error: "Invalid user ID format" }, 400);
  }
  const eventType = event.type;

  console.log(
    `[revenuecat-webhook] Received event: ${eventType} for user: ${userId}`,
  );

  // 4. Create a Supabase client with the service_role key (bypasses RLS)
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[revenuecat-webhook] Missing Supabase env vars");
    return jsonResponse({ error: "Server misconfiguration" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const eventId = event.id ??
    `${eventType}_${userId}_${event.purchased_at_ms ?? Date.now()}`;

  // Claim this event atomically via primary key (`event_id`) — races dedupe cleanly.
  const { error: claimError } = await supabase.from("webhook_events").insert({
    event_id: eventId,
    user_id: userId,
    event_type: eventType,
  });

  if (claimError) {
    if (isUniqueViolationClaimError(claimError)) {
      console.log(`[revenuecat-webhook] Duplicate event ${eventId} — skipping`);
      return jsonResponse({ ok: true, duplicate: true });
    }
    console.error("[revenuecat-webhook] Failed to insert webhook_events:", claimError);
    return jsonResponse({ ok: false, error: "Failed to record event" }, 500);
  }

  // 5. Handle the event
  try {
    // --- Credit pack purchase ---
    if (eventType === "NON_RENEWING_PURCHASE") {
      // On Google Play, product_id may include a base plan suffix
      // (e.g. "ai_credits_50:base"). Strip the suffix for lookup.
      const baseProductId = event.product_id.split(":")[0];
      const creditAmount = CREDIT_PACK_AMOUNTS[baseProductId];

      if (!creditAmount) {
        console.warn(
          `[revenuecat-webhook] Unknown credit product "${event.product_id}" (base "${baseProductId}"). Expected one of: ${
            Object.keys(CREDIT_PACK_AMOUNTS).join(", ")
          }`,
        );
        return jsonResponse({ ok: true, handled: false });
      }

      await incrementCredits(supabase, userId, creditAmount);

      console.log(
        `[revenuecat-webhook] Added ${creditAmount} credits for user: ${userId}`,
      );
      return jsonResponse({ ok: true });
    }

    // --- Subscription activation ---
    if (SUBSCRIPTION_ACTIVATE_EVENTS.has(eventType)) {
      if (!isProSubscriptionEvent(event)) {
        console.log(
          `[revenuecat-webhook] Event ${eventType} for product "${event.product_id}" does not include entitlement "${ENTITLEMENT_ID}". Received entitlements: ${
            event.entitlement_ids?.join(", ") || "(none)"
          }`,
        );
        return jsonResponse({ ok: true, handled: false });
      }

      const expiresPatch = event.expiration_at_ms != null
        ? { pro_expires_at: new Date(event.expiration_at_ms).toISOString() }
        : {};

      const { error } = await supabase
        .from("profiles")
        .update({ is_pro: true, has_insights: true, ...expiresPatch })
        .eq("id", userId);

      if (error) {
        console.error(
          `[revenuecat-webhook] DB error activating subscription: ${error.message}`,
        );
        await releaseWebhookClaim(supabase, eventId);
        return jsonResponse({ ok: false, error: "DB update failed" }, 500);
      }

      console.log(
        `[revenuecat-webhook] Activated pro for user: ${userId} (expires: ${
          "pro_expires_at" in expiresPatch ? expiresPatch.pro_expires_at : "unchanged"
        })`,
      );

      return jsonResponse({ ok: true });
    }

    // --- Subscription cancellation (auto-renewal stopped, still active) ---
    if (eventType === "CANCELLATION") {
      // User cancelled auto-renewal but retains access until billing period ends.
      // Never null out `pro_expires_at`: some payloads omit `expiration_at_ms`.
      if (event.expiration_at_ms == null) {
        console.log(
          `[revenuecat-webhook] CANCELLATION without expiration_at_ms — skipping profile update`,
        );
        return jsonResponse({ ok: true, handled: false });
      }

      const proExpiresAt = new Date(event.expiration_at_ms).toISOString();

      const { error } = await supabase
        .from("profiles")
        .update({ is_pro: true, pro_expires_at: proExpiresAt })
        .eq("id", userId);

      if (error) {
        console.error(
          `[revenuecat-webhook] DB error handling cancellation: ${error.message}`,
        );
        await releaseWebhookClaim(supabase, eventId);
        return jsonResponse({ ok: false, error: "DB update failed" }, 500);
      }

      console.log(
        `[revenuecat-webhook] Cancellation recorded for user: ${userId} (access until: ${proExpiresAt})`,
      );

      return jsonResponse({ ok: true });
    }

    // --- Subscription expiration (access revoked) ---
    if (SUBSCRIPTION_DEACTIVATE_EVENTS.has(eventType)) {
      const { error } = await supabase
        .from("profiles")
        .update({ is_pro: false, pro_expires_at: null, has_insights: false })
        .eq("id", userId);

      if (error) {
        console.error(
          `[revenuecat-webhook] DB error deactivating subscription: ${error.message}`,
        );
        await releaseWebhookClaim(supabase, eventId);
        return jsonResponse({ ok: false, error: "DB update failed" }, 500);
      }

      console.log(
        `[revenuecat-webhook] Deactivated pro for user: ${userId}`,
      );

      return jsonResponse({ ok: true });
    }

    // --- Unhandled event type ---
    console.log(
      `[revenuecat-webhook] Unhandled event type: ${eventType} — acknowledging`,
    );
    return jsonResponse({ ok: true, handled: false });
  } catch (err) {
    // Return 500 so RevenueCat retries — transient failures should be retried
    console.error(`[revenuecat-webhook] Unexpected error: ${String(err)}`);
    await releaseWebhookClaim(supabase, eventId);
    return jsonResponse({ ok: false, error: "Internal error" }, 500);
  }
});

// -- Credit increment -------------------------------------------------------

/**
 * Atomically increments `purchased_credits` for a user via RPC.
 * Throws on failure so the webhook returns 500 and RevenueCat retries.
 */
async function incrementCredits(
  supabase: SupabaseServiceClient,
  userId: string,
  creditAmount: number,
): Promise<void> {
  const { error } = await supabase.rpc(
    "increment_purchased_credits",
    {
      user_id_input: userId,
      amount: creditAmount,
    },
  );

  if (error) {
    throw new Error(`increment_purchased_credits failed: ${error.message}`);
  }
}
