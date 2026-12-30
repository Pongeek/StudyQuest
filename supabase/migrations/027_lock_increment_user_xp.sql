-- Lock increment_user_xp to the server.
--
-- The function is SECURITY DEFINER and Postgres lets everyone run a new
-- function by default, so anyone holding the public anon key could call
-- /rest/v1/rpc/increment_user_xp and change any user's XP. The app only calls
-- it from API routes with the service role key, so nothing else needs access.
--
-- Safe to run more than once. Changes no rows.

REVOKE EXECUTE ON FUNCTION public.increment_user_xp(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_user_xp(UUID, INTEGER) TO service_role;

-- SECURITY DEFINER functions should not resolve names through the caller's path.
ALTER FUNCTION public.increment_user_xp(UUID, INTEGER) SET search_path = public, pg_temp;
