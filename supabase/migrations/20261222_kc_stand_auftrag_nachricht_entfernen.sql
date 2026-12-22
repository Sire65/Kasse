-- KC-F-N10 (22.12.2026, Prüfung fünf): Der Text persönlicher Mitglieder-Nachrichten blieb im erledigten Fernauftrag
-- (kc_stand_auftrag.koerper, Pfad /remote-command/queue, Befehl „nachricht:…“) noch 14 Tage in der Cloud liegen.
-- Jetzt wird er entfernt, sobald der Auftrag erledigt ist (der Mini-PC hat ihn eingereiht). Es wird nichts gelesen,
-- gezählt oder ausgegeben, nur ersetzt. Keine neue Tabelle (RLS unverändert, Regel 20).
create or replace function public.kc_stand_auftrag__nachricht_entfernen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.erledigt_am is not null and new.pfad = '/remote-command/queue' and jsonb_typeof(new.koerper) = 'object'
     and coalesce(new.koerper ->> 'command', '') like 'nachricht:%' then
    new.koerper := jsonb_build_object('registerId', new.koerper -> 'registerId', 'command', 'nachricht:[entfernt]');
  end if;
  return new;
end $$;
revoke all on function public.kc_stand_auftrag__nachricht_entfernen() from public, anon, authenticated;

drop trigger if exists kc_stand_auftrag_nachricht_entfernen on public.kc_stand_auftrag;
create trigger kc_stand_auftrag_nachricht_entfernen before update of erledigt_am on public.kc_stand_auftrag
  for each row execute function public.kc_stand_auftrag__nachricht_entfernen();

-- Schon erledigte Aufträge einmalig bereinigen (setzt erledigt_am auf sich selbst, damit der Auslöser greift).
update public.kc_stand_auftrag set erledigt_am = erledigt_am
  where erledigt_am is not null and pfad = '/remote-command/queue' and coalesce(koerper ->> 'command', '') like 'nachricht:%';
