-- Add SET search_path to SECURITY DEFINER function to prevent search path injection
CREATE OR REPLACE FUNCTION delete_user()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  DELETE FROM auth.users WHERE id = auth.uid();
$$;
