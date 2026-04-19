CREATE TABLE IF NOT EXISTS public.webhook_events (
  event_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Allow service_role to write
GRANT INSERT, SELECT ON public.webhook_events TO service_role;

-- Auto-cleanup old events (older than 30 days)
CREATE INDEX idx_webhook_events_processed_at ON public.webhook_events (processed_at);
