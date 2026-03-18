-- Add purged_completed_count to track completed revisions that were
-- cleaned up from old weeks. This preserves lifetime revision totals
-- while allowing the revisions JSONB array to be trimmed weekly.
ALTER TABLE public.study_sessions
  ADD COLUMN IF NOT EXISTS purged_completed_count integer NOT NULL DEFAULT 0;
