-- KC-F-M16 (21.12.2026, Prüfung fünf, AGENTS Regel 19): Die Tabellenliste für PC-Manager → Datenbank nennt keine Tabellen mit
-- Mitglieder-Nachrichten, Chat-Inhalten oder Anlagen mehr. Dieselbe Sperrliste prüft der PC-Manager selbst
-- (pc-manager/kc-supabase-tabellen.js, GESPERRT) – auch wenn ein Name von Hand gesetzt wird.
-- Unverändert: SECURITY INVOKER, nur Namen (keine Inhalte), nur authenticated. Keine Tabelle wird angelegt oder geändert.
create or replace function public.kc_pcm_tabellen() returns table (tabelle text)
language sql stable security invoker set search_path = '' as $$
  select t.table_name::text from information_schema.tables t
   where t.table_schema = 'public' and t.table_type in ('BASE TABLE', 'VIEW')
     and t.table_name !~* '(nachricht|message|msg|chat|anlage|attachment|mitteilung|postfach|inbox|conversation|unterhaltung)'
   order by 1
$$;
revoke all on function public.kc_pcm_tabellen() from public, anon;
grant execute on function public.kc_pcm_tabellen() to authenticated;
comment on function public.kc_pcm_tabellen() is 'KC-PCM-DB-TABELLENLISTE: Namen der Tabellen, die die eigene Anmeldung sehen darf (PC-Manager → Datenbank). Keine Inhalte. Ohne Nachrichten-, Chat- und Anlagen-Tabellen (Regel 19).';
-- Rückweg: supabase/migrations/20261215_kc_pcm_tabellen.sql erneut ausführen (Liste ohne Sperrliste).
