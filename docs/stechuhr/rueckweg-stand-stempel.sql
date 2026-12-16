-- KC-STAND-STEMPEL Rückweg: stellt den Stand VOR 20261208_kc_stand_stempel.sql wieder her
-- (Fassung aus Supabase gelesen am 08.12.2026, inhaltlich identisch). Buchungen bleiben unberührt.
begin;
create or replace function public.kc_dp_stempel_kasse_melden(p_org_id text, p_ereignisse jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  e jsonb;
  v_person text;
  v_member text;
  v_key text;
  v_event text;
  v_art text;
  v_dienst text;
  v_spontan boolean;
  v_zeit timestamptz;
  v_recorded timestamptz;
  v_void timestamptz;
  old_row public.kc_dp_stempel%rowtype;
  accepted jsonb := '[]'::jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not exists (
    select 1 from public.kc_dp_memberships m where m.user_id=auth.uid()
      and m.org_id=p_org_id and m.active is true and m.role in ('admin','planner')
  ) then raise exception 'Planer-Anmeldung erforderlich' using errcode='42501'; end if;
  if p_org_id is null or jsonb_typeof(p_ereignisse) <> 'array'
     or jsonb_array_length(p_ereignisse) > 100 then raise exception 'Ungültiger Auftrag'; end if;
  for e in select value from jsonb_array_elements(p_ereignisse) loop
    if coalesce(e->>'id','') = '' or length(e->>'id') > 80
       or coalesce(e->>'kind','') not in ('in','out') then raise exception 'Ungültige Zeitbuchung'; end if;
    v_member := upper(trim(e->>'credential'));
    select person_id into strict v_person from public.kc_core_personen
      where org_id = p_org_id and mitgliedsnummer = v_member;
    v_event := case when e->>'eventId' = 'WM-2026' then 'KC-WM-2026' else e->>'eventId' end;
    if coalesce(v_event,'') = '' then raise exception 'Veranstaltung fehlt'; end if;
    v_art := e->>'kind';
    v_zeit := (e->>'effectiveAt')::timestamptz;
    v_recorded := (e->>'recordedAt')::timestamptz;
    v_void := nullif(e->>'voidedAt','')::timestamptz;
    if v_zeit is null or v_recorded is null then raise exception 'Uhrzeit fehlt'; end if;
    v_key := p_org_id || ':' || (e->>'id');
    perform pg_advisory_xact_lock(hashtextextended(v_key,0));
    select * into old_row from public.kc_dp_stempel where kasse_event_id = v_key for update;
    if found then
      if old_row.org_id <> p_org_id or old_row.person_id <> v_person
         or old_row.event_id is distinct from v_event or old_row.art <> v_art
         or old_row.zeit <> v_zeit or old_row.erfasst_am <> v_recorded then
        raise exception 'Ereigniskennung bereits mit anderen Werten belegt';
      end if;
      -- A stale replay can never restore a cancelled booking.
      if v_void is not null and old_row.storniert_am is null then
        update public.kc_dp_stempel set storniert_am = v_void, storniert_von = 'KC_MANAGER'
          where id = old_row.id;
      end if;
    else
      select case when count(*)=1 then min(source_shift_id) end, count(*)=0
        into v_dienst,v_spontan from public.kc_dp_plan_published
        where org_id=p_org_id and event_id=v_event and person_id=v_person
          and status='published' and work_date=timezone('Europe/Berlin',v_zeit)::date;
      insert into public.kc_dp_stempel
        (org_id,event_id,person_id,member_no,art,zeit,erfasst_am,quelle,geraet,grund,
         erstellt_von,kasse_event_id,storniert_am,storniert_von,dienst_ref,spontan)
      values
        (p_org_id,v_event,v_person,v_member,v_art,v_zeit,v_recorded,'kasse',
         left(e->>'registerId',64),
         left(coalesce(nullif(e->>'shiftReason',''),e->>'correctionReason'),120),
         'KC_MANAGER',v_key,v_void,case when v_void is not null then 'KC_MANAGER' end,v_dienst,v_spontan);
    end if;
    accepted := accepted || jsonb_build_array(e->>'id');
  end loop;
  return jsonb_build_object('ok',true,'contract','KC_DP_STEMPEL_KASSE_V1','accepted',accepted);
end
$function$;

create or replace function public.kc_dp_stempel_kasse_stand(p_org_id text)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not exists (
    select 1 from public.kc_dp_memberships m where m.user_id=auth.uid()
      and m.org_id=p_org_id and m.active is true and m.role in ('admin','planner')
  ) then raise exception 'Planer-Anmeldung erforderlich' using errcode='42501'; end if;
  return jsonb_build_object('ok',true,'contract','KC_DP_STEMPEL_KASSE_V1','events',coalesce((
    select jsonb_agg(to_jsonb(latest) order by member_no,event_id)
    from (
      select distinct on (member_no,event_id) member_no,event_id,id,art,zeit,erfasst_am,quelle
      from public.kc_dp_stempel
      where org_id=p_org_id and storniert_am is null and member_no is not null
        and zeit >= now()-interval '36 hours' and zeit <= now()+interval '5 minutes'
      order by member_no,event_id,zeit desc,erfasst_am desc,id desc
    ) latest
  ),'[]'::jsonb));
end
$function$;

drop function if exists public.kc_stand_stempel_melden(uuid, text, jsonb);
drop function if exists public.kc_stand_stempel_stand(uuid, text);
drop function if exists kc_internal.kc_dp_stempel__buchen(text, jsonb);
drop function if exists kc_internal.kc_dp_stempel__stand(text);
update public.kc_security_reviewed_exceptions set active = false where object_name in ('kc_stand_stempel_melden','kc_stand_stempel_stand');
commit;
