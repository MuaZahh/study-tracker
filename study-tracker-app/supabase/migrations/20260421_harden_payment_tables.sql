-- Harden payment/AI-related tables before launch.
--
-- Task A: webhook_events — explicit deny-all policy for authenticated/anon.
--   (service_role bypasses RLS; this removes the rls_enabled_no_policy lint.)
-- Task B: user_ai_insights — restrict INSERT to service_role only.
-- Task C: Pin search_path for SECURITY DEFINER functions.
-- Task D: Covering index on ai_generations(user_id, created_at DESC).

-- ============================================================================
-- Task A: webhook_events deny-all for authenticated/anon
-- ============================================================================

DROP POLICY IF EXISTS "webhook_events_deny_all_users" ON public.webhook_events;

CREATE POLICY "webhook_events_deny_all_users" ON public.webhook_events
  FOR ALL TO authenticated, anon
  USING (false)
  WITH CHECK (false);

-- ============================================================================
-- Task B: user_ai_insights INSERT policy scoped to service_role
-- ============================================================================

-- Existing policy discovered via pg_policies: "Service role can insert insights"
-- (cmd = INSERT, roles = {public}, with_check = true). Replace it.
DROP POLICY IF EXISTS "Service role can insert insights" ON public.user_ai_insights;
DROP POLICY IF EXISTS "user_ai_insights_insert_service_only" ON public.user_ai_insights;

CREATE POLICY "user_ai_insights_insert_service_only" ON public.user_ai_insights
  FOR INSERT TO service_role
  WITH CHECK (true);

-- ============================================================================
-- Task C: Pin search_path on SECURITY DEFINER functions
-- ============================================================================
-- All three functions take zero arguments (verified via pg_get_function_identity_arguments).

ALTER FUNCTION public.prevent_pro_self_update() SET search_path = public, pg_temp;
ALTER FUNCTION public.delete_user()            SET search_path = public, pg_temp;
ALTER FUNCTION public.handle_new_user()        SET search_path = public, pg_temp;

-- ============================================================================
-- Task D: Covering index for ai_generations user+created_at queries
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_ai_generations_user_created
  ON public.ai_generations (user_id, created_at DESC);
