-- Harden SECURITY DEFINER credit RPCs: PostgreSQL grants EXECUTE to PUBLIC by default.
-- Explicitly revoke from PUBLIC so only service_role (granted explicitly in prior migrations)
-- can mutate credits from Edge Functions / webhooks.

REVOKE EXECUTE ON FUNCTION public.increment_purchased_credits(uuid, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.deduct_ai_credit(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.deduct_purchased_credit(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.deduct_ai_credits_2(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.deduct_purchased_credits_2(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refund_ai_credits_2(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refund_purchased_credits_2(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refund_ai_credit(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refund_purchased_credit(uuid) FROM PUBLIC;
