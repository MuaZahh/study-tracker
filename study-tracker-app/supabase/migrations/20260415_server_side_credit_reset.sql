-- Server-side monthly credit reset
-- Replaces the client-side reset in SubscriptionContext.tsx to prevent
-- users from manipulating credits_reset_at for unlimited free credits.

CREATE OR REPLACE FUNCTION reset_monthly_credits_if_needed()
RETURNS TABLE(ai_credits int, credits_reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_reset_at timestamptz;
  v_current_month int;
  v_reset_month int;
  v_credits int;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT p.credits_reset_at, p.ai_credits
  INTO v_reset_at, v_credits
  FROM profiles p
  WHERE p.id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  v_current_month := EXTRACT(YEAR FROM now()) * 12 + EXTRACT(MONTH FROM now());
  v_reset_month := EXTRACT(YEAR FROM COALESCE(v_reset_at, '1970-01-01'::timestamptz)) * 12
                   + EXTRACT(MONTH FROM COALESCE(v_reset_at, '1970-01-01'::timestamptz));

  IF v_reset_month < v_current_month THEN
    UPDATE profiles
    SET ai_credits = 5, credits_reset_at = now()
    WHERE id = v_user_id
    RETURNING profiles.ai_credits, profiles.credits_reset_at
    INTO v_credits, v_reset_at;
  END IF;

  RETURN QUERY SELECT v_credits, v_reset_at;
END;
$$;
