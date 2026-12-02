-- KC-MB-MAIL-TEXTE (01.12.2026, Fund Hansi): Mail „KC Money Butler – Geldübergabe für Kasse KASSETTE“ zeigte „Betrag: 400“, leeres Datum und
-- leeren Zeitpunkt und „\n“ als Text. Ursache: Vorlage money_butler_cash_transfer_v1 enthielt das Zeichenpaar Backslash+n statt Zeilenumbrüchen und
-- erwartete die Platzhalter date/timestamp, die der Money Butler nie geschickt hat. Neu: Vorlage v2 mit echten Zeilenumbrüchen und den fertigen Texten,
-- die der Money Butler ab V0.31.0 mitschickt (kc-communicator-bridge.js, mailTexte). v1 bleibt unverändert als Rückweg.
-- Eingespielt am 01.12.2026 nach dem Live-Gang von V0.31.0 (display_name ist Pflichtspalte – nachgetragen).
-- Rückweg: update public.kc_communication_event_rules set template_id = 'money_butler_cash_transfer_v1'
--          where source_program = 'kc-money-butler' and event_key = 'cash_transfer_ready';
insert into public.kc_communication_templates (id, display_name, enabled, channel_variants)
select 'money_butler_cash_transfer_v2', 'Money Butler – Geldübergabe (lesbar, v2)', true, jsonb_build_object('email', jsonb_build_object(
  'subject', 'KC Money Butler – {{vorgangText}} {{betragText}} für {{zielText}}',
  'text', E'KC Money Butler – Geldübergabe\n\n'
       || E'Vorgang:      {{vorgangText}}\n'
       || E'Betrag:       {{betragText}}\n'
       || E'Ziel:         {{zielText}}\n'
       || E'Gültig für:   {{datumText}}\n'
       || E'Gesendet:     {{zeitText}}\n'
       || E'Stückelung:   {{stueckelungText}}\n'
       || E'Notiz:        {{notizText}}\n'
       || E'Bestätigung:  {{bestaetigungText}}\n\n'
       || E'Die Übergabe liegt als Datei bei und ist im PC-Manager zur Übernahme bereit.\n\n'
       || E'Automatische Systemmeldung über KC Communication.\nKöcheclub Werne'))
where not exists (select 1 from public.kc_communication_templates where id = 'money_butler_cash_transfer_v2');

update public.kc_communication_event_rules set template_id = 'money_butler_cash_transfer_v2'
where source_program = 'kc-money-butler' and event_key = 'cash_transfer_ready' and template_id = 'money_butler_cash_transfer_v1';
