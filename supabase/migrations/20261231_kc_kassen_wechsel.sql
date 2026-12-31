-- KC-PCM-WECHSEL-ANALYSE (31.12.2026, Wunsch Hansi: Grafik, Tabelle und Gründe für langsame Wechsel der Warengruppe): die einzelnen
-- Wechsel vom Mini-PC (manager-companion/kassen-statistik.js, Tabelle kassen_wechsel) für den PC-Manager zu Hause.
--   * Nur Neues: eine Tabelle, zwei Funktionen. Keine vorhandene Tabelle oder Funktion wird geändert.
--   * Nur Technik (Millisekunden, Kacheln, Länge der Warteschlange) und der Name der Warengruppe (Freigabe Hansi 31.12.2026).
--     Keine Bons, Beträge, Artikel oder Personen.
--   * RLS an, Tabelle nur über die zwei geprüften Funktionen erreichbar. 90 Tage Aufbewahrung.
--   * Reihenfolge egal: ohne diese Migration versucht es der Mini-PC stündlich wieder, der PC-Manager nennt den Grund.
create table if not exists public.kc_kassen_wechsel (
  stand_id uuid not null references public.kc_stand(id) on delete cascade,
  kasse text not null,
  kennung bigint not null,
  zeit timestamptz not null,
  tag date not null,
  gruppe text,
  artikel integer,
  warten_ms integer not null check (warten_ms >= 0),
  rechnen_ms integer not null check (rechnen_ms >= 0),
  zeichnen_ms integer not null check (zeichnen_ms >= 0),
  bilder_ms integer check (bilder_ms >= 0),
  unvollstaendig boolean not null default false,
  vorher text check (vorher in ('bon', 'wach', 'start')),
  warteschlange integer check (warteschlange >= 0),
  geaendert_am timestamptz not null default now(),
  primary key (stand_id, kasse, kennung)
);
create index if not exists kc_kassen_wechsel_geaendert on public.kc_kassen_wechsel (stand_id, geaendert_am);
create index if not exists kc_kassen_wechsel_zeit on public.kc_kassen_wechsel (stand_id, zeit);
comment on table public.kc_kassen_wechsel is 'KC-PCM-WECHSEL-ANALYSE: einzelne Wechsel der Warengruppe an den Kassen (nur Technik), 90 Tage.';
alter table public.kc_kassen_wechsel enable row level security;
revoke all on public.kc_kassen_wechsel from public, anon, authenticated;
grant select, insert, update, delete on public.kc_kassen_wechsel to service_role;

-- Melden (Mini-PC, Stand-Geheimnis). Fehlende Werte bleiben null = unbekannt (greatest(0, null) wäre 0). Doppelt gemeldete Wechsel werden übergangen.
create or replace function public.kc_stand_wechsel_melden(p_stand uuid, p_geheimnis text, p_wechsel jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.kc_stand; n integer; w jsonb := coalesce(p_wechsel, '[]'::jsonb);
begin
  v := public.kc_stand__pruefe(p_stand, p_geheimnis);
  if jsonb_typeof(w) <> 'array' or jsonb_array_length(w) > 3000 then raise exception 'wechsel_ungueltig' using errcode = '22023'; end if;
  insert into public.kc_kassen_wechsel (stand_id, kasse, kennung, zeit, tag, gruppe, artikel, warten_ms, rechnen_ms, zeichnen_ms, bilder_ms, unvollstaendig, vorher, warteschlange)
  select v.id, left(k->>'kasse', 40), (k->>'kennung')::bigint, (k->>'zeit')::timestamptz, (k->>'tag')::date, left(k->>'gruppe', 40), (k->>'artikel')::integer,
      (k->>'wartenMs')::integer, (k->>'rechnenMs')::integer, (k->>'zeichnenMs')::integer,
      (k->>'bilderMs')::integer, coalesce((k->>'unvollstaendig')::integer, 0) = 1,
      case when k->>'vorher' in ('bon', 'wach', 'start') then k->>'vorher' end, (k->>'warteschlange')::integer
    from jsonb_array_elements(w) k
  on conflict (stand_id, kasse, kennung) do nothing;
  get diagnostics n = row_count;
  delete from public.kc_kassen_wechsel where stand_id = v.id and zeit < now() - interval '90 days';
  return jsonb_build_object('wechsel', n);
end $$;
revoke all on function public.kc_stand_wechsel_melden(uuid, text, jsonb) from public;
grant execute on function public.kc_stand_wechsel_melden(uuid, text, jsonb) to anon, authenticated, service_role;

-- Lesen (PC-Manager zu Hause, nur Admins des eigenen Vereins) – Blättern wie kc_stand_statistik.
create or replace function public.kc_stand_wechsel(p_stand uuid, p_seit timestamptz default null, p_limit integer default 5000) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org text := public.kc_stand__admin_org(); v_s public.kc_stand;
  v_lim integer := least(greatest(coalesce(p_limit, 5000), 1), 5000);
  v_ab timestamptz := coalesce(p_seit, '-infinity'::timestamptz);
  v_grenze timestamptz; v_max timestamptz; v_liste jsonb;
begin
  if v_org is null then raise exception 'nur_fuer_admins' using errcode = '42501'; end if;
  select * into v_s from public.kc_stand where id = p_stand and org_id = v_org;
  if v_s.id is null then raise exception 'stand_unbekannt' using errcode = '22023'; end if;
  select w.geaendert_am into v_grenze from public.kc_kassen_wechsel w
    where w.stand_id = p_stand and w.geaendert_am > v_ab order by w.geaendert_am offset v_lim - 1 limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('kasse', w.kasse, 'kennung', w.kennung, 'zeit', w.zeit, 'tag', w.tag, 'gruppe', w.gruppe, 'artikel', w.artikel,
      'wartenMs', w.warten_ms, 'rechnenMs', w.rechnen_ms, 'zeichnenMs', w.zeichnen_ms, 'bilderMs', w.bilder_ms,
      'unvollstaendig', case when w.unvollstaendig then 1 else 0 end, 'vorher', w.vorher, 'warteschlange', w.warteschlange) order by w.geaendert_am, w.kasse, w.kennung), '[]'::jsonb),
      max(w.geaendert_am)
    into v_liste, v_max
    from public.kc_kassen_wechsel w
   where w.stand_id = p_stand and w.geaendert_am > v_ab and (v_grenze is null or w.geaendert_am <= v_grenze);
  return jsonb_build_object('abgefragtUm', now(), 'wechsel', v_liste, 'bis', coalesce(v_max, p_seit), 'vollstaendig', v_grenze is null);
end $$;
revoke all on function public.kc_stand_wechsel(uuid, timestamptz, integer) from public, anon;
grant execute on function public.kc_stand_wechsel(uuid, timestamptz, integer) to authenticated;

do $$
begin
  if to_regclass('public.kc_security_reviewed_exceptions') is null then return; end if;
  insert into public.kc_security_reviewed_exceptions (object_schema, object_name, object_type, finding_code, decision, reason, reviewed_at, review_after, active)
  select 'public', v.name, 'function', v.code, 'accepted_required', 'KC-PCM-WECHSEL-ANALYSE 31.12.2026: ' || v.grund, now(), now() + interval '6 months', true
    from (values
      ('kc_stand_wechsel_melden', 'security_definer_anon_execute', 'Mini-PC am Stand meldet die Dauer der Warengruppen-Wechsel ohne Anmeldung; erst kc_stand__pruefe (Stand-ID + 256-Bit-Geheimnis, nur aktive Stände), schreibt nur den eigenen Stand, höchstens 3000 Zeilen, nur Technik; liefert nur die Anzahl.'),
      ('kc_stand_wechsel_melden', 'security_definer_authenticated_execute', 'wie anon: erst kc_stand__pruefe (Stand-ID + 256-Bit-Geheimnis).'),
      ('kc_stand_wechsel', 'security_definer_authenticated_execute', 'PC-Manager zu Hause liest die Dauer der Warengruppen-Wechsel des eigenen Stands; erst kc_stand__admin_org (aktives Admin-Mitglied), nur Stände des eigenen Vereins, nur lesen, höchstens 5000 Zeilen. Kein anon.')
    ) as v(name, code, grund)
   where not exists (select 1 from public.kc_security_reviewed_exceptions r
                      where r.object_schema = 'public' and r.object_name = v.name and r.finding_code = v.code and r.active);
end $$;

-- Rückweg:
--   drop function if exists public.kc_stand_wechsel(uuid, timestamptz, integer);
--   drop function if exists public.kc_stand_wechsel_melden(uuid, text, jsonb);
--   drop table if exists public.kc_kassen_wechsel;
--   update public.kc_security_reviewed_exceptions set active = false where object_name in ('kc_stand_wechsel', 'kc_stand_wechsel_melden');
