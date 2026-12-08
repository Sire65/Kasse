-- KC-PCM-BARGELD-TAGESSTAND / KC-PCM-LIVE-LEDS (08.12.2026): Die Cloud nimmt nur Spiegel-Pfade aus dieser Liste an
-- (kc_stand_melden). Die Stand-Brücke spiegelt seit 06.12. /stand-geraete und seit 07.12. /bargeld/tagesstand –
-- beide fehlten hier, darum kamen sie nie an (Fund 08.12.2026: Mini-PC auf Version 20261207-2159, Spiegel leer).
-- Nur zwei Pfade dazu, sonst unverändert. Rückweg: Funktion mit der alten Liste aus 20261113_kc_stand_bruecke.sql.
create or replace function public.kc_stand__spiegel_pfade() returns text[]
language sql immutable set search_path = '' as $$
  select array['/kassen-verbindungen', '/sold-out-status-alle', '/abschluesse/liste', '/gutscheine/liste',
    '/zeiterfassung/liste', '/cash-transfer-confirmations', '/gelduebergaben-bestaetigungen-abholen',
    '/bargeld/uebergaben', '/bargeld/protokolle', '/verbindungsqualitaet', '/kassen/startprotokoll', '/live-event-log',
    '/stand-geraete', '/bargeld/tagesstand']
$$;
revoke all on function public.kc_stand__spiegel_pfade() from public, anon, authenticated;
