-- RPC function to check if an email is already registered.
-- Uses SECURITY DEFINER to access auth.users (which clients can't query directly).
-- Returns true if the email exists, false otherwise.
CREATE OR REPLACE FUNCTION public.check_email_exists(email_to_check text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM auth.users WHERE email = lower(trim(email_to_check))
  );
END;
$$;

-- Allow anonymous and authenticated users to call this function
GRANT EXECUTE ON FUNCTION public.check_email_exists(text) TO anon, authenticated;
