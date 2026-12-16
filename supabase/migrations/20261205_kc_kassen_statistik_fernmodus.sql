-- KASSE-STATISTIK Nachtrag Stufe 4 (05.12.2026, Fund + Festlegung Hansi: Weg (b) „Lese-RPC“): der PC-Manager ZU HAUSE (Fernmodus)
-- liest die Kassen-Statistik, die die Stand-Brücke ohnehin hochlädt (kc_stand_statistik_melden), aus Supabase.
-- Kein Mini-PC-Update nötig, kein zweiter Spiegel, volle 90 Tage Fenster + Tagessummen der Saison.
--   * Lesen nur angemeldete Admins des Vereins, nur der eigene Stand – genau wie kc_stand_spiegel / kc_stand_ereignisse
--     (kc_stand__admin_org). Das Stand-Geheimnis bleibt auf dem Mini-PC. Kein anon.
--   * Antwort im selben Format wie GET /kassen-statistik des Mini-PC-Dienstes (camelCase, seit/bis, vollstaendig),
--     dazu das Alter des letzten Hochladens (sekundenAlt) und der letzten Meldung des Stands (sekundenSeitMeldung).
--   * Nur technische Werte: Lebenszeichen, Antwortzeit, Sekunden verbunden/Standby/weg, Abbrüche, Standby-Wechsel, Akku.
--   * Seitengrenze wie am Mini-PC: nie mitten in einem Zeitstempel abschneiden (ein Hochladen = ein geaendert_am).
create index if not exists kc_kassen_statistik_fenster_geaendert on public.kc_kassen_statistik_fenster (stand_id, geaendert_am);
create index if not exists kc_kassen_statistik_tag_geaendert on public.kc_kassen_statistik_tag (stand_id, geaendert_am);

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
      'geaendertUm', f.geaendert_am) order by f.geaendert_am, f.kasse, f.fenster_start), '[]'::jsonb), max(f.geaendert_am)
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

do $$
begin
  if to_regclass('public.kc_security_reviewed_exceptions') is null then return; end if;
  insert into public.kc_security_reviewed_exceptions (object_schema, object_name, object_type, finding_code, decision, reason, reviewed_at, review_after, active)
  select 'public', v.name, 'function', v.code, 'accepted_required', 'KASSE-STATISTIK Fernmodus 05.12.2026: ' || v.grund, now(), now() + interval '6 months', true
    from (values
      ('kc_stand_statistik', 'security_definer_authenticated_execute', 'PC-Manager zu Hause (Fernmodus) liest die technische Kassen-Statistik des eigenen Stands; erst kc_stand__admin_org (angemeldet, nicht anonym, aktives Admin-/Superadmin-Mitglied), nur Stände des eigenen Vereins, nur lesen, höchstens 5000 Zeilen je Liste, nur Zahlen (keine Bons, Beträge, Artikel, Namen). Kein anon.')
    ) as v(name, code, grund)
   where not exists (select 1 from public.kc_security_reviewed_exceptions r
                      where r.object_schema = 'public' and r.object_name = v.name and r.finding_code = v.code and r.active);
end $$;

-- Rückweg:
--   drop function if exists public.kc_stand_statistik(uuid, timestamptz, integer);
--   drop index if exists public.kc_kassen_statistik_fenster_geaendert;
--   drop index if exists public.kc_kassen_statistik_tag_geaendert;
--   update public.kc_security_reviewed_exceptions set active = false where object_name = 'kc_stand_statistik';
