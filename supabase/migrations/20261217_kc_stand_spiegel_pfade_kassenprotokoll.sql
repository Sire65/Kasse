-- KC-KASSENPROTOKOLL (17.12.2026): Die Cloud nimmt nur Spiegel-Pfade aus dieser Liste an (kc_stand_melden).
-- Neu: '/kassenprotokoll/liste' – kleine Kopie des Kassenprotokolls für den PC-Manager zu Hause (letzte 7 Tage,
-- höchstens 1500 Einträge, höchstens alle 15 Minuten, nur bei Änderung). Es liegt immer nur diese eine Kopie in
-- kc_stand_spiegel (wird überschrieben) – keine neue Tabelle, kein Anwachsen. Zugriff unverändert: RLS an, lesen nur
-- über kc_stand_spiegel (angemeldeter Admin des eigenen Stands), schreiben nur die Stand-Brücke mit Geheimnis.
-- Nur ein Pfad dazu, sonst unverändert. Rückweg: Funktion mit der Liste aus 20261208_kc_stand_spiegel_pfade_bargeld.sql.
create or replace function public.kc_stand__spiegel_pfade() returns text[]
language sql immutable set search_path = '' as $$
  select array['/kassen-verbindungen', '/sold-out-status-alle', '/abschluesse/liste', '/gutscheine/liste',
    '/zeiterfassung/liste', '/cash-transfer-confirmations', '/gelduebergaben-bestaetigungen-abholen',
    '/bargeld/uebergaben', '/bargeld/protokolle', '/verbindungsqualitaet', '/kassen/startprotokoll', '/live-event-log',
    '/stand-geraete', '/bargeld/tagesstand', '/kassenprotokoll/liste']
$$;
revoke all on function public.kc_stand__spiegel_pfade() from public, anon, authenticated;
