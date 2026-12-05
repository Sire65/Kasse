-- KASSE-STATISTIK Stufe 2 (05.12.2026, Weihnachtsmarkt, Festlegung Hansi): technische Verbindungsstatistik der Kassen
-- für den Reiter „📈 Statistik“ in Kassen live (Club-App).
-- Der Mini-PC fasst je Kasse 5-Minuten-Fenster zusammen (manager-companion/kassen-statistik.js) und lädt über die
-- Stand-Brücke nur neue/geänderte Zeilen hoch. Nur technische Werte: Lebenszeichen, Antwortzeit (typisch/max),
-- Sekunden verbunden/Standby/weg, Abbrüche, Standby-Wechsel, Akku-Minimum. Keine Bons, Beträge, Artikel oder Namen.
--   * Schreiben nur der Mini-PC selbst (Stand-ID + 256-Bit-Geheimnis, kc_stand__pruefe), nur für den eigenen Stand.
--   * Lesen nur der Club-Server (service_role) nach Prüfung „Kassen live“ – keine Rechte für anon/authenticated, RLS an.
--   * Aufbewahrung: Fenster 90 Tage (räumt kc_stand_statistik_melden für den eigenen Stand mit auf), Tagessummen ganze Saison.
create table if not exists public.kc_kassen_statistik_fenster (
  stand_id uuid not null references public.kc_stand(id) on delete cascade,
  kasse text not null check (length(kasse) between 1 and 40),
  fenster_start timestamptz not null,
  tag date not null,
  lebenszeichen integer not null default 0,
  antwort_ms_typisch integer,
  antwort_ms_max integer,
  antwort_anzahl integer not null default 0,
  sek_verbunden integer not null default 0 check (sek_verbunden between 0 and 300),
  sek_standby integer not null default 0 check (sek_standby between 0 and 300),
  sek_weg integer not null default 0 check (sek_weg between 0 and 300),
  abbrueche integer not null default 0,
  standby_wechsel integer not null default 0,
  akku_min integer check (akku_min is null or akku_min between 0 and 100),
  abgeschlossen boolean not null default false,
  geaendert_am timestamptz not null default now(),
  primary key (stand_id, kasse, fenster_start)
);
create index if not exists kc_kassen_statistik_fenster_tag on public.kc_kassen_statistik_fenster (stand_id, tag);

create table if not exists public.kc_kassen_statistik_tag (
  stand_id uuid not null references public.kc_stand(id) on delete cascade,
  kasse text not null check (length(kasse) between 1 and 40),
  tag date not null,
  fenster integer not null default 0,
  lebenszeichen integer not null default 0,
  antwort_ms_typisch integer,
  antwort_ms_max integer,
  antwort_anzahl integer not null default 0,
  sek_verbunden integer not null default 0,
  sek_standby integer not null default 0,
  sek_weg integer not null default 0,
  abbrueche integer not null default 0,
  standby_wechsel integer not null default 0,
  akku_min integer check (akku_min is null or akku_min between 0 and 100),
  erstes_fenster timestamptz,
  letztes_fenster timestamptz,
  geaendert_am timestamptz not null default now(),
  primary key (stand_id, kasse, tag)
);

alter table public.kc_kassen_statistik_fenster enable row level security;
alter table public.kc_kassen_statistik_tag enable row level security;
revoke all on public.kc_kassen_statistik_fenster, public.kc_kassen_statistik_tag from public, anon, authenticated;
grant select, insert, update, delete on public.kc_kassen_statistik_fenster, public.kc_kassen_statistik_tag to service_role;

-- Der Mini-PC meldet neue/geänderte Fenster und Tagessummen (je höchstens 3000 Zeilen pro Aufruf).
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
        antwort_anzahl, sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, abgeschlossen, geaendert_am)
      values (v.id, left(k->>'kasse', 40), (k->>'start')::timestamptz, (k->>'tag')::date, coalesce((k->>'lebenszeichen')::integer, 0),
        (k->>'antwortTypischMs')::integer, (k->>'antwortMaxMs')::integer, coalesce((k->>'antwortAnzahl')::integer, 0),
        least(300, greatest(0, coalesce((k->>'sekVerbunden')::integer, 0))), least(300, greatest(0, coalesce((k->>'sekStandby')::integer, 0))),
        least(300, greatest(0, coalesce((k->>'sekWeg')::integer, 0))), coalesce((k->>'abbrueche')::integer, 0), coalesce((k->>'standbyWechsel')::integer, 0),
        (k->>'akkuMin')::integer, coalesce((k->>'abgeschlossen')::integer, 0) = 1, now())
      on conflict (stand_id, kasse, fenster_start) do update set tag = excluded.tag, lebenszeichen = excluded.lebenszeichen,
        antwort_ms_typisch = excluded.antwort_ms_typisch, antwort_ms_max = excluded.antwort_ms_max, antwort_anzahl = excluded.antwort_anzahl,
        sek_verbunden = excluded.sek_verbunden, sek_standby = excluded.sek_standby, sek_weg = excluded.sek_weg, abbrueche = excluded.abbrueche,
        standby_wechsel = excluded.standby_wechsel, akku_min = excluded.akku_min, abgeschlossen = excluded.abgeschlossen, geaendert_am = now();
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

do $$
begin
  if to_regclass('public.kc_security_reviewed_exceptions') is null then return; end if;
  insert into public.kc_security_reviewed_exceptions (object_schema, object_name, object_type, finding_code, decision, reason, reviewed_at, review_after, active)
  select 'public', v.name, 'function', v.code, 'accepted_required', 'KASSE-STATISTIK 05.12.2026: ' || v.grund, now(), now() + interval '6 months', true
    from (values
      ('kc_stand_statistik_melden', 'security_definer_anon_execute', 'Mini-PC am Stand meldet technische Kassen-Statistik ohne Anmeldung; erst kc_stand__pruefe (Stand-ID + 256-Bit-Geheimnis, SHA-256-Vergleich, nur aktive Stände), schreibt nur den eigenen Stand, höchstens 3000 Zeilen je Liste, nur Zahlen; liefert nur die Anzahl.'),
      ('kc_stand_statistik_melden', 'security_definer_authenticated_execute', 'wie anon: erst kc_stand__pruefe (Stand-ID + 256-Bit-Geheimnis).')
    ) as v(name, code, grund)
   where not exists (select 1 from public.kc_security_reviewed_exceptions r
                      where r.object_schema = 'public' and r.object_name = v.name and r.finding_code = v.code and r.active);
end $$;

-- Rückweg:
--   drop function if exists public.kc_stand_statistik_melden(uuid, text, jsonb, jsonb);
--   drop table if exists public.kc_kassen_statistik_fenster;
--   drop table if exists public.kc_kassen_statistik_tag;
--   update public.kc_security_reviewed_exceptions set active = false where object_name = 'kc_stand_statistik_melden';
