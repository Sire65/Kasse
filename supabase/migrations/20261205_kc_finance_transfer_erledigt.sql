-- KC-FINANCE-UEBERGABE-ERLEDIGT (05.12.2026)
-- Der PC-Manager kann offene Geldübergaben von Vortagen als erledigt abhaken (Status 'manager_closed').
-- Es wird nichts gelöscht: der Eintrag bleibt für Tagesstatistik und Nachweis, mit Zeitpunkt und Person.
-- Nur zusätzliche, leere Spalten - vorhandene Daten und Abfragen bleiben unverändert.
alter table public.kc_finance_cash_transfers
  add column if not exists manager_closed_at timestamptz,
  add column if not exists manager_closed_by text;

comment on column public.kc_finance_cash_transfers.manager_closed_at is
  'KC-FINANCE-UEBERGABE-ERLEDIGT: Zeitpunkt, zu dem der PC-Manager die offene Uebergabe eines Vortags als erledigt abgehakt hat.';
comment on column public.kc_finance_cash_transfers.manager_closed_by is
  'KC-FINANCE-UEBERGABE-ERLEDIGT: auth.users.id der Person, die abgehakt hat.';

-- Rückweg: alter table public.kc_finance_cash_transfers drop column if exists manager_closed_at, drop column if exists manager_closed_by;
-- (vorher Einträge mit status = 'manager_closed' auf 'manager_received' zurücksetzen)
