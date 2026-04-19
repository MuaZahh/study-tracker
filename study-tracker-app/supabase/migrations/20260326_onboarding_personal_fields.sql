-- Add onboarding personal fields to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS exam_feeling text,
  ADD COLUMN IF NOT EXISTS study_struggles text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS study_motivation text,
  ADD COLUMN IF NOT EXISTS success_goal text,
  ADD COLUMN IF NOT EXISTS revision_methods text[] DEFAULT '{}';
