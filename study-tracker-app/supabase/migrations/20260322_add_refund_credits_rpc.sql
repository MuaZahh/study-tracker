-- Atomic credit refund functions for Edge Functions
-- These replace the non-atomic read-then-write (H4) refund pattern.

-- Refund 1 monthly (ai_credits) credit atomically
CREATE OR REPLACE FUNCTION public.refund_ai_credit(target_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE profiles
  SET ai_credits = ai_credits + 1
  WHERE id = target_user_id;
$$;

-- Refund 1 purchased credit atomically
CREATE OR REPLACE FUNCTION public.refund_purchased_credit(target_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE profiles
  SET purchased_credits = purchased_credits + 1
  WHERE id = target_user_id;
$$;

GRANT EXECUTE ON FUNCTION public.refund_ai_credit(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_purchased_credit(uuid) TO service_role;
