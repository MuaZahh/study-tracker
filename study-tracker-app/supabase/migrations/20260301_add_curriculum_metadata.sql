-- Add curriculum metadata to subjects table so we can track which subjects
-- came from the onboarding curriculum picker vs manually created.
ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS board_id text,
  ADD COLUMN IF NOT EXISTS tier_id text,
  ADD COLUMN IF NOT EXISTS curriculum_subject_id text;
