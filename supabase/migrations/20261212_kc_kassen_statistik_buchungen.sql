-- KICC-F-118 KASSE-STATISTIK-AUSLASTUNG (12.12.2026, Wunsch Hansi nach dem Markttag 11.12.: Spitzen 90 s um 12 Uhr und 105 s um 17 Uhr,
-- im Hauptbetrieb 18–19 Uhr dagegen unter 2,2 s – Auslastung oder Technik?): Buchungen je Kasse und 5-Minuten-Fenster.
--   * Nur die ANZAHL (vom Mini-PC gezählt, manager-companion/kassen-statistik.js) – keine Beträge, Bons, Artikel oder Namen.
--   * null = unbekannt (Fenster vor dem Mini-PC-Update oder älterer Mini-PC) – nie 0. Darum kein Standardwert.
--   * kc_stand_statistik_melden übernimmt das Feld buchungen (fehlt es, bleibt null), kc_stand_statistik (Fernmodus) liefert es mit.
--   * RLS, Tabellenrechte (nur service_role), Prüfregister und Signaturen bleiben unverändert (nur create or replace derselben Funktionen).
-- Reihenfolge: erst diese Migration, dann Mini-PC (Freigabe am Stand), Club-App 4.51.0 (liest die Spalte mit Rückfall auch ohne sie).
alter table public.kc_kassen_statistik_fenster add column if not exists buchungen integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'kc_kassen_statistik_fenster_buchungen_check') then
    alter table public.kc_kassen_statistik_fenster add constraint kc_kassen_statistik_fenster_buchungen_check check (buchungen is null or buchungen >= 0);
  end if;
end $$;
comment on column public.kc_kassen_statistik_fenster.buchungen is 'KICC-F-118: Anzahl Buchungen (Bons) der Kasse im 5-Minuten-Fenster nach Bon-Zeit; null = unbekannt. Nur die Zahl.';

-- Melden (Mini-PC, Stand-Geheimnis) – wie 20261205_kc_kassen_statistik.sql, dazu buchungen.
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
        antwort_anzahl, sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, abgeschlossen, geaendert_am, buchungen)
      values (v.id, left(k->>'kasse', 40), (k->>'start')::timestamptz, (k->>'tag')::date, coalesce((k->>'lebenszeichen')::integer, 0),
        (k->>'antwortTypischMs')::integer, (k->>'antwortMaxMs')::integer, coalesce((k->>'antwortAnzahl')::integer, 0),
        least(300, greatest(0, coalesce((k->>'sekVerbunden')::integer, 0))), least(300, greatest(0, coalesce((k->>'sekStandby')::integer, 0))),
        least(300, greatest(0, coalesce((k->>'sekWeg')::integer, 0))), coalesce((k->>'abbrueche')::integer, 0), coalesce((k->>'standbyWechsel')::integer, 0),
        (k->>'akkuMin')::integer, coalesce((k->>'abgeschlossen')::integer, 0) = 1, now(),
        case when jsonb_typeof(k->'buchungen') = 'number' then greatest(0, (k->>'buchungen')::integer) end)
      on conflict (stand_id, kasse, fenster_start) do update set tag = excluded.tag, lebenszeichen = excluded.lebenszeichen,
        antwort_ms_typisch = excluded.antwort_ms_typisch, antwort_ms_max = excluded.antwort_ms_max, antwort_anzahl = excluded.antwort_anzahl,
        sek_verbunden = excluded.sek_verbunden, sek_standby = excluded.sek_standby, sek_weg = excluded.sek_weg, abbrueche = excluded.abbrueche,
        standby_wechsel = excluded.standby_wechsel, akku_min = excluded.akku_min, abgeschlossen = excluded.abgeschlossen, geaendert_am = now(),
        buchungen = excluded.buchungen;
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

-- Lesen zu Hause (Fernmodus, nur Admins des eigenen Vereins) – wie 20261205_kc_kassen_statistik_fernmodus.sql, dazu buchungen.
create or replace function public.kc_stand_statistik(p_stand uuid, p_seit timestamptz default null, p_limit integer default 5000) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org text := public.kc_stand__admin_org(); v_s public.kc_stand;
  v_lim integer := least(greatest(coalesce(p_limit, 5000), 1), 5000);
  v_ab timestamptz := coalesce(p_seit, '-infinity'::timestamptz);
  v_fgrenze timestamptz; v_tgrenze timestamptz; v_fmax timestamptz; v_tmax timestamptz; v_bis timestamptz; v_neueste timestamptz;
  v_fenster jsonb; v_tage jsonb;
begin
  if v_org is null then raise exception 'nur_fuer_admins' using errcode = '42501'; end if;
  select * into v_s from public.kc_stand where id = p_stand and org_id = v_org;
  if v_s.id is null then raise exception 'stand_unbekannt' using errcode = '22023'; end if;

  -- Seitengrenze: Zeitstempel der v_lim-ten Zeile (gibt es sie nicht, ist die Liste vollständig).
  select f.geaendert_am into v_fgrenze from public.kc_kassen_statistik_fenster f
    where f.stand_id = p_stand and f.geaendert_am > v_ab order by f.geaendert_am offset v_lim - 1 limit 1;
  select t.geaendert_am into v_tgrenze from public.kc_kassen_statistik_tag t
    where t.stand_id = p_stand and t.geaendert_am > v_ab order by t.geaendert_am offset v_lim - 1 limit 1;

  select coalesce(jsonb_agg(jsonb_build_object('kasse', f.kasse, 'start', f.fenster_start, 'tag', f.tag, 'lebenszeichen', f.lebenszeichen,
      'antwortTypischMs', f.antwort_ms_typisch, 'antwortMaxMs', f.antwort_ms_max, 'antwortAnzahl', f.antwort_anzahl,
      'sekVerbunden', f.sek_verbunden, 'sekStandby', f.sek_standby, 'sekWeg', f.sek_weg, 'abbrueche', f.abbrueche,
      'standbyWechsel', f.standby_wechsel, 'akkuMin', f.akku_min, 'abgeschlossen', case when f.abgeschlossen then 1 else 0 end,
      'geaendertUm', f.geaendert_am, 'buchungen', f.buchungen) order by f.geaendert_am, f.kasse, f.fenster_start), '[]'::jsonb), max(f.geaendert_am)
    into v_fenster, v_fmax
    from public.kc_kassen_statistik_fenster f
   where f.stand_id = p_stand and f.geaendert_am > v_ab and (v_fgrenze is null or f.geaendert_am <= v_fgrenze);

  select coalesce(jsonb_agg(jsonb_build_object('kasse', t.kasse, 'tag', t.tag, 'fenster', t.fenster, 'lebenszeichen', t.lebenszeichen,
      'antwortTypischMs', t.antwort_ms_typisch, 'antwortMaxMs', t.antwort_ms_max, 'antwortAnzahl', t.antwort_anzahl,
      'sekVerbunden', t.sek_verbunden, 'sekStandby', t.sek_standby, 'sekWeg', t.sek_weg, 'abbrueche', t.abbrueche,
      'standbyWechsel', t.standby_wechsel, 'akkuMin', t.akku_min, 'erstesFenster', t.erstes_fenster, 'letztesFenster', t.letztes_fenster,
      'geaendertUm', t.geaendert_am) order by t.geaendert_am, t.kasse, t.tag), '[]'::jsonb), max(t.geaendert_am)
    into v_tage, v_tmax
    from public.kc_kassen_statistik_tag t
   where t.stand_id = p_stand and t.geaendert_am > v_ab and (v_tgrenze is null or t.geaendert_am <= v_tgrenze);

  -- bis wie am Mini-PC: neuester gelieferter Zeitstempel, bei voller Liste höchstens deren letzter.
  v_bis := greatest(p_seit, v_fmax, v_tmax);
  if v_fgrenze is not null then v_bis := least(v_bis, v_fgrenze); end if;
  if v_tgrenze is not null then v_bis := least(v_bis, v_tgrenze); end if;

  -- Wann hat der Stand zuletzt Statistik hochgeladen? (unabhängig von seit; null = noch nie)
  select greatest((select max(f.geaendert_am) from public.kc_kassen_statistik_fenster f where f.stand_id = p_stand),
                  (select max(t.geaendert_am) from public.kc_kassen_statistik_tag t where t.stand_id = p_stand)) into v_neueste;

  return jsonb_build_object('abgefragtUm', now(), 'fensterMinuten', 5, 'fenster', v_fenster, 'tage', v_tage, 'bis', v_bis,
    'vollstaendig', v_fgrenze is null and v_tgrenze is null,
    'zuletztHochgeladen', v_neueste,
    'sekundenAlt', case when v_neueste is null then null else floor(extract(epoch from now() - v_neueste))::int end,
    'zuletztGemeldet', v_s.zuletzt_gemeldet,
    'sekundenSeitMeldung', case when v_s.zuletzt_gemeldet is null then null else floor(extract(epoch from now() - v_s.zuletzt_gemeldet))::int end);
end $$;
revoke all on function public.kc_stand_statistik(uuid, timestamptz, integer) from public, anon;
grant execute on function public.kc_stand_statistik(uuid, timestamptz, integer) to authenticated;

-- Rückweg:
--   Funktionen aus 20261205_kc_kassen_statistik.sql und 20261205_kc_kassen_statistik_fernmodus.sql erneut einspielen (ohne buchungen),
--   alter table public.kc_kassen_statistik_fenster drop column if exists buchungen;
