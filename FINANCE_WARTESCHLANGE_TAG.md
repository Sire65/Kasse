# Wechselgeld kam an den Kassen nicht an → Warteschlange je Geschäftstag

Feature-ID: **KC-FINANCE-WARTESCHLANGE-TAG** · 05.12.2026 · Befund Weihnachtsmarkt

## Befund (05.12.2026)

- Der Kassenwart gab morgens das neue Wechselgeld (Anfangsbestand 1.718,50 € für den 05.12.) im Money Butler ein.
  Es kam um 10:13 Uhr im PC-Manager an, an den Kassen erschien aber keine Meldung.
- Der Manager-Dienst am Mini-PC gab der Kasse immer nur die **älteste** offene Übergabe
  (`ORDER BY created_at ASC LIMIT 1`). Die Kasse nimmt nur Geld für **heute** an. Lag noch eine Übergabe
  vom 04.12. in der Warteschlange, lehnte die Kasse sie bei jedem Takt (20 s) still ab – die Übergabe
  vom 05.12. kam nie an die Reihe.
- Zusätzlich schickte ein PC-Manager auf einem anderen PC um 6:33 Uhr alle Übergaben vom 04.12.
  erneut an den Stand: Der Merker „schon an die Kasse gegeben“ liegt nur im Browser-Speicher des PCs,
  der weitergegeben hat.

## Behebung

1. **Manager-Dienst** (`markt-kasse-suite/backend-source/manager-companion/index.js`): beide Warteschlangen
   (`finance_bridge_transfers` – Kassenwart zu Hause, `cash_transfer_queue` – Direktübergabe) liefern jetzt die
   älteste offene Übergabe **für heute** (Kalendertag Deutschland; Pakete ohne Datum wie bisher).
   Übergaben für andere Tage bleiben unverändert liegen – nichts wird gelöscht oder als zugestellt markiert.
2. **PC-Manager** (`pc-manager/kc-money-butler-cloud-intake.js`, gleich in `schulung/`): Übergaben für
   vergangene Tage werden nicht mehr an die Kassen geschickt. Heutige und künftige gehen wie bisher weiter.
   `build` 1.5.0 → 1.5.1.

Unverändert: Bestätigung „Übernehmen/Später“ an der Kasse, Duplikatschutz über die Übergabe-ID, QR-/Kurzcode-Weg.

## Wirksam am Stand

Der Manager-Dienst läuft auf dem Mini-PC am Stand. Während der Marktsperre (04.–14.12.) kommt die Korrektur erst
nach **„⬆️ Update für heute freigeben“** im PC-Manager (Kassenbetrieb → Verbindung prüfen) und einem Neustart
des Kassen-PCs dorthin. Bis dahin: Wechselgeld an jeder Kasse per QR-Code einlesen (MEHR → Bargeldübergabe).

## Tests

- `tests/finance-warteschlange-tag.test.cjs` (neu, in `kassen-marktbetrieb.yml`)
- weiter grün: `geldweg-manager-kasse`, `money-butler-finance-spaeter`, `money-butler-finance-retry`,
  `money-butler-cloud-jsonb`, `money-butler-complete-paths`, `money-butler-kassette-nachzaehlung`,
  `uebergabe-kasse`, `tagesabschluss-system`, `abschluss-gesamtweg`, `marktbetrieb`
