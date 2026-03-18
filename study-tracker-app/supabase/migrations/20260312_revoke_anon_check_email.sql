-- Revoke unauthenticated access to prevent email enumeration attacks
REVOKE EXECUTE ON FUNCTION public.check_email_exists(text) FROM anon;
-- Keep authenticated access for sign-up flow validation
GRANT EXECUTE ON FUNCTION public.check_email_exists(text) TO authenticated;
