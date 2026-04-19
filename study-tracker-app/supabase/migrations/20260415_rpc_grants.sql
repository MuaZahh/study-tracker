-- Restrict sensitive RPCs to authenticated users only (not anon/PUBLIC)

REVOKE EXECUTE ON FUNCTION public.delete_user() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_user() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_boot_data() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_boot_data() TO authenticated;
