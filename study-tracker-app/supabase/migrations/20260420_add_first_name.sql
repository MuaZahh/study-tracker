-- Adds first_name to profiles. Populated by onboarding's name.tsx screen.
-- Nullable to keep existing accounts working; 30-char cap matches the UI input.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name TEXT
  CHECK (first_name IS NULL OR char_length(first_name) <= 30);

COMMENT ON COLUMN public.profiles.first_name IS 'Student first name captured in onboarding. Used for personalized copy throughout the app.';
