-- Atomic credit operations for Edge Functions and webhook
-- Replaces non-atomic read-then-write patterns with single SQL statements

-- ── Increment purchased credits (used by RevenueCat webhook) ──────────────
CREATE OR REPLACE FUNCTION public.increment_purchased_credits(
  user_id_input uuid,
  amount integer
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE profiles
  SET purchased_credits = purchased_credits + amount
  WHERE id = user_id_input;
$$;

GRANT EXECUTE ON FUNCTION public.increment_purchased_credits(uuid, integer) TO service_role;

-- ── Atomic deduct 1 from ai_credits (returns true if successful) ─────────
CREATE OR REPLACE FUNCTION public.deduct_ai_credit(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rows_affected integer;
BEGIN
  UPDATE profiles
  SET ai_credits = ai_credits - 1
  WHERE id = target_user_id AND ai_credits > 0;
  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deduct_ai_credit(uuid) TO service_role;

-- ── Atomic deduct 1 from purchased_credits (returns true if successful) ──
CREATE OR REPLACE FUNCTION public.deduct_purchased_credit(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rows_affected integer;
BEGIN
  UPDATE profiles
  SET purchased_credits = purchased_credits - 1
  WHERE id = target_user_id AND purchased_credits > 0;
  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deduct_purchased_credit(uuid) TO service_role;

-- ── Atomic deduct 2 from ai_credits (for insights) ──────────────────────
CREATE OR REPLACE FUNCTION public.deduct_ai_credits_2(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rows_affected integer;
BEGIN
  UPDATE profiles
  SET ai_credits = ai_credits - 2
  WHERE id = target_user_id AND ai_credits >= 2;
  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deduct_ai_credits_2(uuid) TO service_role;

-- ── Atomic deduct 2 from purchased_credits (for insights) ───────────────
CREATE OR REPLACE FUNCTION public.deduct_purchased_credits_2(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rows_affected integer;
BEGIN
  UPDATE profiles
  SET purchased_credits = purchased_credits - 2
  WHERE id = target_user_id AND purchased_credits >= 2;
  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deduct_purchased_credits_2(uuid) TO service_role;

-- ── Atomic refund 2 credits (for insights failure) ──────────────────────
CREATE OR REPLACE FUNCTION public.refund_ai_credits_2(target_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE profiles
  SET ai_credits = ai_credits + 2
  WHERE id = target_user_id;
$$;

CREATE OR REPLACE FUNCTION public.refund_purchased_credits_2(target_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE profiles
  SET purchased_credits = purchased_credits + 2
  WHERE id = target_user_id;
$$;

GRANT EXECUTE ON FUNCTION public.refund_ai_credits_2(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_purchased_credits_2(uuid) TO service_role;
