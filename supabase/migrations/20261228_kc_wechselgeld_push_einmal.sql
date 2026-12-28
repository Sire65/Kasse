-- KC-WECHSELGELD-PUSH-EINMAL (r198): „Geld angekommen“ je Übergabe, Kasse und Empfänger nur EINMAL melden.
-- Bisher sperrte der Communicator gleiche Meldungen nur 300 Sekunden; jeder weitere PC/Browser schickte sie danach neu.
-- Mit dedupeSeconds = 0 nutzt kc-communication-router die feste correlationId (cash-confirmed-<Übergabe>-<Kasse>)
-- als dauerhaften, eindeutigen Schlüssel. Ein fehlgeschlagener Versand wird weiterhin wiederholt.
-- Rückweg: denselben Befehl mit '300'::jsonb ausführen.
update public.kc_communication_event_rules
   set conditions = jsonb_set(coalesce(conditions, '{}'::jsonb), '{dedupeSeconds}', '0'::jsonb),
       updated_at = now()
 where source_program = 'kc-money-butler'
   and event_key = 'cash_transfer_confirmed';
