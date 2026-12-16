-- KC-PCM-DB-TABELLENLISTE (15.12.2026, Fund Hansi im PC-Manager → Datenbank: „Tabellenliste konnte nicht geladen werden: Secret API key required“).
-- Supabase gibt die Übersicht /rest/v1/ (OpenAPI) mit dem öffentlichen Schlüssel nicht mehr heraus. Ein geheimer Schlüssel gehört nie in den
-- PC-Manager (AGENTS Regel 15). Darum diese kleine Funktion:
--   * SECURITY INVOKER (läuft mit den Rechten der eigenen Anmeldung): information_schema zeigt nur Tabellen/Sichten, auf die die
--     angemeldete Rolle überhaupt ein Recht hat. Zeilen schützt weiterhin RLS – die Funktion gibt nur NAMEN heraus, keine Inhalte.
--   * nur für angemeldete Nutzer (authenticated), nicht für anon.
create or replace function public.kc_pcm_tabellen() returns table (tabelle text)
language sql stable security invoker set search_path = '' as $$
  select t.table_name::text from information_schema.tables t
   where t.table_schema = 'public' and t.table_type in ('BASE TABLE', 'VIEW')
   order by 1
$$;
revoke all on function public.kc_pcm_tabellen() from public, anon;
grant execute on function public.kc_pcm_tabellen() to authenticated;
comment on function public.kc_pcm_tabellen() is 'KC-PCM-DB-TABELLENLISTE: Namen der Tabellen, die die eigene Anmeldung sehen darf (PC-Manager → Datenbank). Keine Inhalte.';
-- Rückweg: drop function if exists public.kc_pcm_tabellen();
