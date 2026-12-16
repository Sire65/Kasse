-- KC-KASSE-HAENGER-MESSUNG (13.12.2026, Wunsch Hansi: „Merkst du, ob die Kassen bei der Bearbeitung am Stand Hänger haben? –
-- Messung einbauen, aber vorsichtig, nix kaputtmachen“): je Kasse und 5-Minuten-Fenster vier Zahlen, vom Tablet selbst gemessen
-- (pos/kc-haenger-messung.js), vom Mini-PC zusammengefasst (manager-companion/kassen-statistik.js):
--   haenger_anzahl / haenger_ms_max  Bildschirm reagierte länger als 1 s nicht (Anzahl, längster in ms)
--   speichern_anzahl / speichern_ms_max  gespeicherte Bons und längste Speicherdauer in ms
--   * Nur Zahlen – keine Bons, Beträge, Artikel oder Namen. null = unbekannt (Kasse/Mini-PC noch ohne Messung) – nie 0.
--   * Nur kc_stand_statistik_melden wird ersetzt (gleiche Signatur, gleiche Rechte). RLS, Tabellenrechte, Prüfregister bleiben.
--   * Reihenfolge egal: ohne diese Migration ignoriert der Server die neuen Felder; ohne Mini-PC-Update bleiben sie null.
alter table public.kc_kassen_statistik_fenster add column if not exists haenger_anzahl integer;
alter table public.kc_kassen_statistik_fenster add column if not exists haenger_ms_max integer;
alter table public.kc_kassen_statistik_fenster add column if not exists speichern_anzahl integer;
alter table public.kc_kassen_statistik_fenster add column if not exists speichern_ms_max integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'kc_kassen_statistik_fenster_tempo_check') then
    alter table public.kc_kassen_statistik_fenster add constraint kc_kassen_statistik_fenster_tempo_check check (
      (haenger_anzahl is null or haenger_anzahl >= 0) and (haenger_ms_max is null or haenger_ms_max >= 0)
      and (speichern_anzahl is null or speichern_anzahl >= 0) and (speichern_ms_max is null or speichern_ms_max >= 0));
  end if;
end $$;
comment on column public.kc_kassen_statistik_fenster.haenger_anzahl is 'KC-KASSE-HAENGER-MESSUNG: Hänger (Bildschirm > 1 s ohne Reaktion) im Fenster; null = unbekannt.';
comment on column public.kc_kassen_statistik_fenster.haenger_ms_max is 'KC-KASSE-HAENGER-MESSUNG: längster Hänger in ms; null = keiner/unbekannt.';
comment on column public.kc_kassen_statistik_fenster.speichern_anzahl is 'KC-KASSE-HAENGER-MESSUNG: auf dem Tablet gespeicherte Bons im Fenster; null = unbekannt.';
comment on column public.kc_kassen_statistik_fenster.speichern_ms_max is 'KC-KASSE-HAENGER-MESSUNG: längste Bon-Speicherung in ms; null = keiner/unbekannt.';

-- Melden (Mini-PC, Stand-Geheimnis) – wie 20261212_kc_kassen_statistik_buchungen.sql, dazu die vier Tempo-Spalten.
create or replace function public.kc_stand_statistik_melden(p_stand uuid, p_geheimnis text, p_fenster jsonb, p_tage jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.kc_stand; nf integer := 0; nt integer := 0; k jsonb;
  f jsonb := coalesce(p_fenster, '[]'::jsonb); t jsonb := coalesce(p_tage, '[]'::jsonb);
begin
  v := public.kc_stand__pruefe(p_stand, p_geheimnis);
  if jsonb_typeof(f) <> 'array' or jsonb_array_length(f) > 3000 or jsonb_typeof(t) <> 'array' or jsonb_array_length(t) > 3000 then
    raise exception 'statistik_ungueltig' using errcode = '22023';
  end if;
  for k in select * from jsonb_array_elements(f) loop
    insert into public.kc_kassen_statistik_fenster as z (stand_id, kasse, fenster_start, tag, lebenszeichen, antwort_ms_typisch, antwort_ms_max,
        antwort_anzahl, sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, abgeschlossen, geaendert_am, buchungen,
        haenger_anzahl, haenger_ms_max, speichern_anzahl, speichern_ms_max)
      values (v.id, left(k->>'kasse', 40), (k->>'start')::timestamptz, (k->>'tag')::date, coalesce((k->>'lebenszeichen')::integer, 0),
        (k->>'antwortTypischMs')::integer, (k->>'antwortMaxMs')::integer, coalesce((k->>'antwortAnzahl')::integer, 0),
        least(300, greatest(0, coalesce((k->>'sekVerbunden')::integer, 0))), least(300, greatest(0, coalesce((k->>'sekStandby')::integer, 0))),
        least(300, greatest(0, coalesce((k->>'sekWeg')::integer, 0))), coalesce((k->>'abbrueche')::integer, 0), coalesce((k->>'standbyWechsel')::integer, 0),
        (k->>'akkuMin')::integer, coalesce((k->>'abgeschlossen')::integer, 0) = 1, now(),
        case when jsonb_typeof(k->'buchungen') = 'number' then greatest(0, (k->>'buchungen')::integer) end,
        case when jsonb_typeof(k->'haengerAnzahl') = 'number' then least(100000, greatest(0, (k->>'haengerAnzahl')::integer)) end,
        case when jsonb_typeof(k->'haengerMaxMs') = 'number' then least(120000, greatest(0, (k->>'haengerMaxMs')::integer)) end,
        case when jsonb_typeof(k->'speichernAnzahl') = 'number' then least(100000, greatest(0, (k->>'speichernAnzahl')::integer)) end,
        case when jsonb_typeof(k->'speichernMaxMs') = 'number' then least(120000, greatest(0, (k->>'speichernMaxMs')::integer)) end)
      on conflict (stand_id, kasse, fenster_start) do update set tag = excluded.tag, lebenszeichen = excluded.lebenszeichen,
        antwort_ms_typisch = excluded.antwort_ms_typisch, antwort_ms_max = excluded.antwort_ms_max, antwort_anzahl = excluded.antwort_anzahl,
        sek_verbunden = excluded.sek_verbunden, sek_standby = excluded.sek_standby, sek_weg = excluded.sek_weg, abbrueche = excluded.abbrueche,
        standby_wechsel = excluded.standby_wechsel, akku_min = excluded.akku_min, abgeschlossen = excluded.abgeschlossen, geaendert_am = now(),
        buchungen = excluded.buchungen,
        -- Tempo: ein Fenster ohne Messwerte (ältere Kasse, Neustart) überschreibt vorhandene Werte nicht mit null
        haenger_anzahl = coalesce(excluded.haenger_anzahl, z.haenger_anzahl), haenger_ms_max = coalesce(excluded.haenger_ms_max, z.haenger_ms_max),
        speichern_anzahl = coalesce(excluded.speichern_anzahl, z.speichern_anzahl), speichern_ms_max = coalesce(excluded.speichern_ms_max, z.speichern_ms_max);
    nf := nf + 1;
  end loop;
  for k in select * from jsonb_array_elements(t) loop
    insert into public.kc_kassen_statistik_tag as z (stand_id, kasse, tag, fenster, lebenszeichen, antwort_ms_typisch, antwort_ms_max, antwort_anzahl,
        sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, erstes_fenster, letztes_fenster, geaendert_am)
      values (v.id, left(k->>'kasse', 40), (k->>'tag')::date, coalesce((k->>'fenster')::integer, 0), coalesce((k->>'lebenszeichen')::integer, 0),
        (k->>'antwortTypischMs')::integer, (k->>'antwortMaxMs')::integer, coalesce((k->>'antwortAnzahl')::integer, 0),
        greatest(0, coalesce((k->>'sekVerbunden')::integer, 0)), greatest(0, coalesce((k->>'sekStandby')::integer, 0)),
        greatest(0, coalesce((k->>'sekWeg')::integer, 0)), coalesce((k->>'abbrueche')::integer, 0), coalesce((k->>'standbyWechsel')::integer, 0),
        (k->>'akkuMin')::integer, (k->>'erstesFenster')::timestamptz, (k->>'letztesFenster')::timestamptz, now())
      on conflict (stand_id, kasse, tag) do update set fenster = excluded.fenster, lebenszeichen = excluded.lebenszeichen,
        antwort_ms_typisch = excluded.antwort_ms_typisch, antwort_ms_max = excluded.antwort_ms_max, antwort_anzahl = excluded.antwort_anzahl,
        sek_verbunden = excluded.sek_verbunden, sek_standby = excluded.sek_standby, sek_weg = excluded.sek_weg, abbrueche = excluded.abbrueche,
        standby_wechsel = excluded.standby_wechsel, akku_min = excluded.akku_min, erstes_fenster = excluded.erstes_fenster,
        letztes_fenster = excluded.letztes_fenster, geaendert_am = now();
    nt := nt + 1;
  end loop;
  delete from public.kc_kassen_statistik_fenster where stand_id = v.id and fenster_start < now() - interval '90 days';
  return jsonb_build_object('fenster', nf, 'tage', nt);
end $$;
revoke all on function public.kc_stand_statistik_melden(uuid, text, jsonb, jsonb) from public;
grant execute on function public.kc_stand_statistik_melden(uuid, text, jsonb, jsonb) to anon, authenticated, service_role;

-- Rückweg:
--   kc_stand_statistik_melden aus 20261212_kc_kassen_statistik_buchungen.sql erneut einspielen,
--   alter table public.kc_kassen_statistik_fenster drop constraint if exists kc_kassen_statistik_fenster_tempo_check,
--     drop column if exists haenger_anzahl, drop column if exists haenger_ms_max, drop column if exists speichern_anzahl, drop column if exists speichern_ms_max;
