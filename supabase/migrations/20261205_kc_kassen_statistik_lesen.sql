-- KASSE-STATISTIK Fernmodus (05.12.2026, Fund Hansi: „kein Werte da“ im PC-Manager zu Hause).
-- Der Reiter „📈 Statistik“ im PC-Manager liest am Stand den Mini-PC-Dienst (GET /kassen-statistik). Zu Hause gibt es
-- diesen Dienst nicht; der Fernmodus (pc-manager/kc-fernmodus.js) leitet den Abruf auf diese Funktion um. Die Daten
-- liegen ohnehin schon in Supabase (kc_stand_statistik_melden, Stand-Brücke) - kein zusätzlicher Spiegel nötig.
--   * Lesen nur angemeldete Admins der Organisation des Stands (kc_stand__admin_org), wie kc_stand_spiegel/_ereignisse.
--   * Antwort in derselben Form wie der Mini-PC-Dienst (camelCase, seit/bis/vollstaendig), damit der PC-Manager
--     nicht unterscheiden muss. Dazu sekundenSeitMeldung: wie lange der Stand sich nicht gemeldet hat (veraltet-Anzeige).
--   * Nur technische Werte - keine Bons, Beträge, Artikel oder Namen.
create or replace function public.kc_stand_statistik(p_stand uuid, p_seit timestamptz default null, p_limit integer default 3000)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org text := public.kc_stand__admin_org(); v_s public.kc_stand;
  v_lim integer := least(greatest(coalesce(p_limit, 3000), 1), 5000);
  v_ab timestamptz := coalesce(p_seit, '-infinity'::timestamptz);
  v_f_letzter timestamptz; v_t_letzter timestamptz; v_f_voll boolean; v_t_voll boolean; v_f_n integer; v_t_n integer;
  v_fenster jsonb; v_tage jsonb; v_bis timestamptz;
begin
  if v_org is null then raise exception 'nur_fuer_admins' using errcode = '42501'; end if;
  select * into v_s from public.kc_stand where id = p_stand and org_id = v_org;
  if v_s.id is null then raise exception 'stand_unbekannt' using errcode = '22023'; end if;

  -- Seitengrenze nie mitten in einem Zeitstempel: alle Zeilen eines Hochladens haben dasselbe geaendert_am.
  select count(*), max(geaendert_am) into v_f_n, v_f_letzter from (select geaendert_am from public.kc_kassen_statistik_fenster
    where stand_id = p_stand and geaendert_am > v_ab order by geaendert_am, kasse, fenster_start limit v_lim) x;
  select count(*), max(geaendert_am) into v_t_n, v_t_letzter from (select geaendert_am from public.kc_kassen_statistik_tag
    where stand_id = p_stand and geaendert_am > v_ab order by geaendert_am, kasse, tag limit v_lim) x;
  v_f_voll := v_f_n >= v_lim; v_t_voll := v_t_n >= v_lim;

  select coalesce(jsonb_agg(jsonb_build_object('kasse', f.kasse, 'start', f.fenster_start, 'tag', f.tag, 'lebenszeichen', f.lebenszeichen,
      'antwortTypischMs', f.antwort_ms_typisch, 'antwortMaxMs', f.antwort_ms_max, 'antwortAnzahl', f.antwort_anzahl,
      'sekVerbunden', f.sek_verbunden, 'sekStandby', f.sek_standby, 'sekWeg', f.sek_weg, 'abbrueche', f.abbrueche,
      'standbyWechsel', f.standby_wechsel, 'akkuMin', f.akku_min, 'abgeschlossen', case when f.abgeschlossen then 1 else 0 end,
      'geaendertUm', f.geaendert_am) order by f.geaendert_am, f.kasse, f.fenster_start), '[]'::jsonb)
    into v_fenster from public.kc_kassen_statistik_fenster f
   where f.stand_id = p_stand and f.geaendert_am > v_ab and (v_f_letzter is null or f.geaendert_am <= v_f_letzter);

  select coalesce(jsonb_agg(jsonb_build_object('kasse', t.kasse, 'tag', t.tag, 'fenster', t.fenster, 'lebenszeichen', t.lebenszeichen,
      'antwortTypischMs', t.antwort_ms_typisch, 'antwortMaxMs', t.antwort_ms_max, 'antwortAnzahl', t.antwort_anzahl,
      'sekVerbunden', t.sek_verbunden, 'sekStandby', t.sek_standby, 'sekWeg', t.sek_weg, 'abbrueche', t.abbrueche,
      'standbyWechsel', t.standby_wechsel, 'akkuMin', t.akku_min, 'erstesFenster', t.erstes_fenster, 'letztesFenster', t.letztes_fenster,
      'geaendertUm', t.geaendert_am) order by t.geaendert_am, t.kasse, t.tag), '[]'::jsonb)
    into v_tage from public.kc_kassen_statistik_tag t
   where t.stand_id = p_stand and t.geaendert_am > v_ab and (v_t_letzter is null or t.geaendert_am <= v_t_letzter);

  -- bis: bis wohin vollständig geliefert wurde; bei einer vollen Liste höchstens deren letzter Zeitstempel.
  v_bis := greatest(v_f_letzter, v_t_letzter);
  if v_f_voll and v_f_letzter < v_bis then v_bis := v_f_letzter; end if;
  if v_t_voll and v_t_letzter < v_bis then v_bis := v_t_letzter; end if;
  if v_bis is null then v_bis := p_seit; end if;

  return jsonb_build_object('fensterMinuten', 5, 'fenster', v_fenster, 'tage', v_tage, 'bis', v_bis,
    'vollstaendig', not v_f_voll and not v_t_voll, 'zuletztGemeldet', v_s.zuletzt_gemeldet,
    'sekundenSeitMeldung', case when v_s.zuletzt_gemeldet is null then null else floor(extract(epoch from now() - v_s.zuletzt_gemeldet))::int end);
end $$;
revoke all on function public.kc_stand_statistik(uuid, timestamptz, integer) from public, anon;
grant execute on function public.kc_stand_statistik(uuid, timestamptz, integer) to authenticated, service_role;

do $$
begin
  if to_regclass('public.kc_security_reviewed_exceptions') is null then return; end if;
  insert into public.kc_security_reviewed_exceptions (object_schema, object_name, object_type, finding_code, decision, reason, reviewed_at, review_after, active)
  select 'public', 'kc_stand_statistik', 'function', 'security_definer_authenticated_execute', 'accepted_required',
         'KASSE-STATISTIK Fernmodus 05.12.2026: PC-Manager zu Hause liest die technische Kassen-Statistik seines Stands; erst kc_stand__admin_org (angemeldet, nicht anonym, aktive Admin-Mitgliedschaft), nur Stände der eigenen Organisation, nur lesen, höchstens 5000 Zeilen je Liste, nur Zahlen.',
         now(), now() + interval '6 months', true
   where not exists (select 1 from public.kc_security_reviewed_exceptions r
                      where r.object_schema = 'public' and r.object_name = 'kc_stand_statistik'
                        and r.finding_code = 'security_definer_authenticated_execute' and r.active);
end $$;

-- Rückweg:
--   drop function if exists public.kc_stand_statistik(uuid, timestamptz, integer);
--   update public.kc_security_reviewed_exceptions set active = false where object_name = 'kc_stand_statistik';
