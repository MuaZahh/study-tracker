-- Phase 3 — Cialdini commitment screen: track how committed the user said
-- they are to their success goal at onboarding time. Values come from the
-- `commitment.tsx` screen (SelectionRow single-select).
--
-- Useful for conversion analytics (trial/sub rate by commitment bucket) and
-- re-engagement copy ("You told us you were going all in — stick with it.").
--
-- Apply: npx supabase migration up  (or via Supabase dashboard)

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS commitment_level text
  CHECK (commitment_level IN ('extreme', 'very', 'committed', 'trying'));

COMMENT ON COLUMN profiles.commitment_level IS
  'Onboarding Cialdini commitment — how committed the user said they were to their success goal.';
