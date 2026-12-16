# Marktstart: Testdaten leeren vor dem Echtbetrieb

Feature-ID: **KC-MARKTSTART-MINIPC** · Werkzeug-Version 1.0.0 · Stand 02.12.2026
Wunsch Hansi: „Für den Echtbetrieb müssen die Datenbanken und Tabellen vorbereitet sein, leer sein, ohne Altlasten.
Aber Vorsicht. Alles muss hinterher noch klappen.“

## Wann

**Am Abend vor dem ersten Markttag, nach der letzten Probe.** Danach wird nichts mehr geleert.
Geübt wird ab dann nur noch im Trainingsmodus (der hat eigene, getrennte Ablagen).

## Wo liegen Testdaten – und was leert sie

| Ort | Werkzeug | wirkt auf |
|---|---|---|
| Browser jedes Tablets | Seite **„Marktstart 2026 vorbereiten“** (`/market-start-reset/`) | nur das Gerät, auf dem sie geöffnet wird – und nur unter derselben Adresse wie die Kasse |
| Browser des PC-Managers | dieselbe Seite, im PC-Manager-Browser | nur dieser Browser |
| Mini-PC (Datenbanken des schwarzen Fensters) | **`KC_Marktstart_MiniPC.cmd`** (neu) | Manager-Dienst und alle Tablet-Kassen-Dienste |
| Cloud (Supabase) | nicht Teil dieser Werkzeuge – nur nach ausdrücklicher Freigabe, mit Sicherung | – |

## Reihenfolge (wichtig)

1. **Schwarzes Fenster läuft.** Falls Vorführdaten geladen sind: in der Kasse („••• MEHR“ → „Vorführdaten“) und im
   PC-Manager (Kassenbetrieb → Vorführdaten) entfernen. Die Marktstart-Seite verweigert das Leeren, solange sie geladen sind.
2. **Kassen-App auf jedem Tablet schließen**, dann auf jedem Tablet die Seite „Marktstart 2026 vorbereiten“ unter der
   Adresse des Mini-PCs öffnen (wie auf dem QR-Zettel, nur mit `/market-start-reset/` statt der Kasse),
   „Prüfen“, `MARKTSTART 2026` eingeben, bereinigen. Dasselbe im PC-Manager.
3. **Schwarzes Fenster schließen.**
4. **`KC_Marktstart_MiniPC.cmd` doppelklicken.** Erst kommt die Vorschau. Zum Leeren `MARKTSTART` eingeben.
5. **Schwarzes Fenster wieder starten.** Kassen öffnen → LEDs grün → Dashboard zeigt 0,00 €.

Warum diese Reihenfolge: Tablets halten Verkäufe, die noch nicht gemeldet sind, in einer Warteschlange. Würde der Mini-PC
zuerst geleert, meldeten die Tablets diese alten Testverkäufe danach erneut.

## Was das Mini-PC-Werkzeug leert – und was bleibt

**Geleert:** empfangene Kassen-Ereignisse (Verkäufe, Stornos, Abschlüsse), Tagesabschlüsse, Geldübergaben, Übergabeprotokolle,
Geldfüllungen in der Warteschlange, ausgegebene Gutscheine, Stempelzeiten, Ausverkauft-Markierungen, nicht abgeholte
Fernbefehle, Live- und Verbindungsprotokolle; in den Kassen-Diensten die bereits zugestellten Einträge.

**Bleibt:** Identität und Zertifikat des Mini-PCs, Kopplungen und Zugangsschlüssel der Tablets (**QR-Zettel bleiben gültig,
kein Neukoppeln**), Datenschlüssel der Kassen, Artikel, Konten, Einstellungen, Dienstplan, Gutschein-Schlüssel und -Nummernvorrat,
Admin-Protokoll.

**Laufnummern** werden nie zurückgesetzt. Das Werkzeug hält je Kasse fest „bis zur aktuellen Nummer ist alles erledigt“ –
der nächste echte Verkauf schließt lückenlos an.

## Sicherungen im Werkzeug

- Sperre, solange das schwarze Fenster läuft (belegte Ports).
- Sperre, solange eine Kasse noch nicht zugestellte Verkäufe hat (dann: Fenster starten, LEDs grün abwarten, schließen, erneut).
- Vor dem Leeren eine vollständige, geprüfte Kopie jeder Datenbank in
  `%LOCALAPPDATA%\KC-MarktKasse\marktstart-sicherung\<Zeitstempel>\` – dort liegt auch `marktstart-protokoll.json`.
- Je Datenbank eine Transaktion (alles oder nichts), danach Nachprüfung und Eintrag im fälschungssicheren Admin-Protokoll.

**Rückweg:** schwarzes Fenster schließen, Dateien aus dem Sicherungsordner zurück nach
`%LOCALAPPDATA%\KC-MarktKasse\manager\` bzw. `…\tablet-kassen\` kopieren, Fenster starten.

## Definition of Done

- [x] Mini-PC-Werkzeug mit Vorschau, Sperren, Sicherung, Transaktion, Nachprüfung, Protokoll
- [x] `tests/marktstart-minipc.test.cjs`: echter Manager-Dienst + zwei echte Kassen-Dienste über HTTPS – koppeln, Probeverkäufe,
      Sperren, leeren, danach neue Verkäufe ohne Neukoppeln, lückenlose Laufnummern, Rückweg aus der Sicherung (23 Prüfungen)
- [x] Browser-Seite um die seither dazugekommenen Ablagen ergänzt (Warteschlangen, Gutscheine, Stempelzeiten, Übergabeprotokolle,
      Ausverkauft) und gegen geladene Vorführdaten gesperrt; `tests/market-start-reset-browser.test.cjs` (10 Prüfungen)
- [x] Regression: Geldweg, Abschluss-Gesamtweg, Programmverbund, Marktbetrieb, Kassen-Start unverändert grün
- [x] Automatische Prüfung im Workflow „Marktstart 2026 Reset Regression“
- [ ] Abnahme am Stand am Vorabend des ersten Markttags (Schritte oben)
