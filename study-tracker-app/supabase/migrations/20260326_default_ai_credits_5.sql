-- New users should start with 5 free AI credits (not 0).
-- The monthly reset logic only fires when credits_reset_at is in a previous month,
-- but for new users credits_reset_at defaults to now() (same month), so the reset
-- never triggers — leaving them with 0 credits.
ALTER TABLE public.profiles ALTER COLUMN ai_credits SET DEFAULT 5;
