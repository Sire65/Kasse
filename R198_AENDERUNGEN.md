# r198 – „Geld angekommen“ nur einmal melden

Stand: 28.12.2026 · Feature-ID: KC-WECHSELGELD-PUSH-EINMAL

## Anlass

Beim Öffnen des PC-Managers zu Hause kamen alle Wechselgeld-Bestätigungen der letzten Wochen erneut als Push-Meldung.

## Ursache

- Der PC-Manager merkte sich „schon gemeldet“ nur im jeweiligen Browser. Ist dieser Merkzettel leer (anderer PC, frischer Browser),
  schickte er alle vorhandenen Bestätigungen noch einmal.
- Der Communicator sperrte gleiche Meldungen nur 5 Minuten.
- Dauerte der Versand länger als 15 Sekunden, konnte der nächste Takt dieselbe Meldung parallel schicken.

Betroffen war nur die Meldung. Die Buchung an der Kasse hat einen eigenen Schutz über die Übergabe-ID und ist unverändert.

## Änderung

- Bestätigungen, die vor mehr als 24 Stunden beim Kassen-PC eingegangen sind, werden nur als erledigt gemerkt, nicht gemeldet.
- Es läuft immer nur ein Versand gleichzeitig.
- Migration `supabase/migrations/20261228_kc_wechselgeld_push_einmal.sql`: Der Communicator erkennt dieselbe Übergabe dauerhaft
  über ihre feste Kennung, egal von welchem PC sie kommt.

## Grenzen

- Der dauerhafte Schutz gilt für Meldungen ab dem 28.12.2026. Früher verschickte kennt der Communicator nur unter alten Schlüsseln;
  ein PC-Manager vor r198 kann die alten Bestätigungen deshalb noch ein einziges Mal melden.
- War länger als 24 Stunden kein PC-Manager offen, entfällt die Push-Meldung. Die Bestätigung selbst bleibt im PC-Manager sichtbar.

## Definition of Done

- [x] Test `tests/money-butler-push-dedup.test.cjs`: frischer Browser, verspäteter Eingang, gleichzeitige Takte, Wiederholung nach Fehler
- [x] Schulungs-PC-Manager gleich
- [x] Migration eingespielt (28.12.2026)
- [x] Zu Hause geöffnet: keine alten Meldungen mehr (28.12.2026)
