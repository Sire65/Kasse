# Money Butler – Tagesstatistik aus der Datenbank (KC-MB-TAGESSTATISTIK)

Stand 30.11.2026 · Money Butler **V0.30.0** · Build `kc-tagesstatistik.js?build=0.30.0`

## Was es ist

Neuer Abschnitt **„6. Tagesstatistik aus der Datenbank“** im Money Butler (`money-butler/`). Er zeigt pro Geschäftstag,
über alle Geräte hinweg:

- **Ausgegeben:** Anfangsbestand und Nachfüllung mit Kasse, Betrag und Stückelung (lose Stücke und Rollen getrennt)
- **Gezählt:** Abend- und Nachzählung mit Stückelung, auch die gemeinsame Zählung der Geldkassette
- **Tagesabschluss:** Soll, Ist und Differenz je Kasse, bei mehreren Kassen mit Gesamtzeile

Der Abschnitt 5 „Statistik über die Zeit“ bleibt unverändert. Er zeigt weiterhin die Stückelungs-Planung aus dem
Manager-Dienst bzw. aus dem Verlauf des Geräts.

## Datenquelle

Die vorhandene Edge Function `kc-finance-bridge` mit der Aktion `market_protocol_list` (Datumsbereich von/bis). Sie liest
`kc_finance_cash_transfers`, `kc_finance_cash_counts` und `kc_finance_closing_reports`. Technische Flussereignisse
(`kind: flow`) werden verworfen. **Es wird nichts geschrieben und nichts auf dem Gerät gespeichert.** Die Daten werden erst
geladen, wenn der Abschnitt aufgeklappt wird.

## Wer es sieht

Nur die Money-Butler-Rollen **Admin** und **Kassenwart** (`admin`, `manager`). Für die Vertretung (`operator`) und ohne
Anmeldung bleibt der Abschnitt verborgen.

**Serverfreigabe (30.11.2026, Version 17 von `kc-finance-bridge`):** `market_protocol_list` ist zusätzlich für die
Money-Butler-Rollen `admin` und `manager` (Kassenwart) **nur lesend** geöffnet. Kern-Admins sehen alles wie bisher. Wer kein
Kern-Admin ist, bekommt keine technischen Flussdaten (`kicc_program_flow_events`). Diese Tabelle wird für ihn gar nicht erst
abgefragt. Alle anderen Aktionen bleiben unverändert und nur für Kern-Admins erlaubt. Die Vertretung bleibt gesperrt.

Ablauf nach Regel 10:
- **Recovery-Punkt:** Der laufende Stand (Version 16) liegt unverändert als eigener Commit in
  `supabase/functions/kc-finance-bridge/index.ts`. Zurück geht es, indem man diesen Stand wieder veröffentlicht.
- **Autorisierung:** Betreiber am 30.11.2026 („Ja Freigabe“).
- **Ausführung:** Version 17 wurde mit `verify_jwt` = an veröffentlicht.
- **Verifikation:** Der veröffentlichte Quelltext entspricht dem Repo. OPTIONS ergibt 204, ein Aufruf ohne Anmeldung 401.
  Test `tests/kc-finance-bridge-tagesstatistik.test.cjs`: Der echte Funktionscode läuft mit nachgestellter Datenbank,
  Rollenmatrix und Flussdaten-Ausschluss werden geprüft. Gegen Version 16 schlägt der Test fehl.

## Regel 11 (UNKNOWN nie als OK)

- Ein Tag ohne Abschluss wird als „kein Abschluss“ markiert, ein gezählter Tag ohne Abschluss als „gezählt, Abschluss fehlt“.
- Ein Abschluss ohne vollständiges Soll/Ist/Differenz zählt nicht als abgeschlossen.
- Lehnt der Server ab oder ist er nicht erreichbar, werden alte Zahlen entfernt und der Grund wird angezeigt.
- Fehlt die Stückelung, steht dort „Stückelung nicht übermittelt“. Es wird nichts erfunden.
- Je Kasse und Tag zählt der neueste Abschluss. Ersetzte Abschlüsse werden als Anzahl genannt.
- Unter der Liste steht die Ladezeit.

## Nicht betroffen

- `schulung/money-butler` bekommt die Funktion bewusst nicht, weil die Schulung keine echten Kassendaten lesen soll.
- `markt-kasse-suite/money-butler` ist ein älterer Paketstand und bleibt unverändert.

## Definition of Done

- [x] Feature-ID KC-MB-TAGESSTATISTIK, Version V0.29.0 → V0.30.0
- [x] Test `tests/money-butler-tagesstatistik.test.cjs` (Logik im Sandkasten und echte Seite im Browser mit nachgestellter
      Server-Antwort, Rollen Admin/Kassenwart/Vertretung, Serverablehnung)
- [x] Alle `tests/money-butler-*.test.cjs` grün. Die Versionsprüfungen in vier älteren Tests sind auf V0.30.0 bzw.
      „ab V0.29.0“ angepasst.
- [x] Zero-Cost: keine neue Abhängigkeit, kein neuer Dienst
- [ ] Echtprobe im Money Butler mit Kassenwart- und Admin-Konto gegen die Produktivdatenbank
- [x] Kassenwart-Freigabe in `kc-finance-bridge` (Version 17, siehe oben)

## Nebenbefund (nicht behoben)

Auf 360 px Breite ist die Money-Butler-Seite schon vor dieser Änderung waagrecht scrollbar. Die Ursache sind die Kopfzeile
(`.header-tools`) und die Eingabeart-Karte (`.entry-mode-card`), nicht der neue Abschnitt.
