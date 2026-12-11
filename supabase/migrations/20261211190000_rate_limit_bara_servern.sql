-- check_rate_limit räknar besökarnas anrop till de öppna AI-funktionerna.
-- Den var körbar med den publika nyckeln, så vem som helst kunde räkna upp en
-- annan besökares nyckel och låsa ute den, eller fylla tabellen. Bara
-- edge-funktionerna (service_role) och logga_handelse (security definer,
-- ägd av postgres) anropar den.
revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
