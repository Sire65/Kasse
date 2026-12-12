-- KC-PCM-LED-DETAILS Stufe 3 (12.12.2026): harmlose Neustart-Knöpfe der Geräte-LEDs von zu Hause.
-- Der PC-Manager im Fernmodus darf am Stand „Senden nach Hause neu anstoßen“, „Router neu abfragen“ und
-- „Präsentation neu starten“ auslösen – über den vorhandenen Auftragsweg der Stand-Brücke. Dafür ein weiterer erlaubter
-- Auftragspfad. Der Manager-Dienst am Stand nimmt auf diesem Pfad NUR diese drei Aktionen an (Kassen-Neustarts nur am Stand),
-- protokolliert jeden Versuch (geraete-neustarts.jsonl, „von zu Hause“) und sperrt Wiederholungen 30 s.
-- Keine neue Tabelle, keine neuen Rechte: nur die Liste der Pfade wird um einen Eintrag länger.
create or replace function public.kc_stand__auftrag_pfade() returns text[]
language sql immutable set search_path = '' as $$
  select array['/master-data/push', '/dienstplan/push', '/sold-out-status/setzen', '/remote-command/queue',
    '/kassen/kopplung-widerrufen', '/api/v1/cash-transfer/queue', '/api/v1/finance-transfer/queue',
    '/bargeld/uebergabe', '/bargeld/protokoll', '/fernseher/tv-paket', '/fernseher/tv-programm', '/update/freigeben',
    '/geraete/neustart-harmlos']
$$;
revoke all on function public.kc_stand__auftrag_pfade() from public, anon, authenticated;

-- Rückweg: die Funktion wie in 20261123_kc_stand_update_freigabe.sql ohne '/geraete/neustart-harmlos' neu anlegen.
