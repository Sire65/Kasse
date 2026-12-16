# Alte Geldübergaben im PC-Manager als „Erledigt“ abhaken

Feature-ID: **KC-FINANCE-UEBERGABE-ERLEDIGT** · 05.12.2026

## Warum

Eine Übergabe gilt erst als fertig, wenn die Kasse den Empfang zurückmeldet. Das geschieht nur über das Fenster
„Neue Kassenfüllung → Übernehmen“. Wird das Geld per QR-Code gebucht oder kommt die Übergabe nie an, steht sie
für immer als „wartet“ im PC-Manager (Kassenbetrieb → Money Butler → „Von zuhause eingegangene Geldübergaben“).

## Was der Knopf tut

- Knopf **„Erledigt“** nur bei **offenen** Übergaben (nicht von der Kasse bestätigt) **von Vortagen**.
  Heutige, künftige und bestätigte Übergaben bekommen keinen Knopf; die Server-Funktion lehnt sie auch ab.
- Sicherheitsabfrage mit Betrag, Kasse, Datum und Hinweis.
- Status wird `manager_closed`, mit `manager_closed_at` und `manager_closed_by`. **Es wird nichts gelöscht.**

## Folgen im Ablauf (geprüft)

| Stelle | Folge |
|---|---|
| Liste im PC-Manager | Eintrag verschwindet (Liste zeigt nur offene und bestätigte) |
| Weitergabe an die Kassen (`kc-money-butler-cloud-intake.js`) | fragt nur `pending_manager`/`manager_received` ab → wird nicht mehr geschickt |
| Soll an der Kasse | **unverändert** – das Soll kommt aus der Kasse selbst; „Erledigt“ bucht weder ein noch aus |
| Money Butler Tagesstatistik | zählt alle Übergaben unabhängig vom Status → Betrag bleibt erhalten |
| Money Butler „übernommen“-Hinweis | betrifft nur die gerade gesendete Übergabe (heute) – Knopf gibt es dort nicht |
| KICC-/Verwaltungs-Protokoll (`market_protocol_list`) | Eintrag bleibt, Status `manager_closed` sichtbar |
| Echtzeit-Trigger `kc_rt_geld_uebergabe` | meldet Statuswechsel wie bisher, Listen laden neu |
| Warteschlange am Mini-PC | unberührt; alte Einträge blockieren seit KC-FINANCE-WARTESCHLANGE-TAG nicht mehr |
| Späte Empfangsbestätigung einer Kasse | setzt nur `manager_received` → `handed_to_register`; abgehakt bleibt abgehakt |

Echtes Löschen wurde bewusst **nicht** gebaut: Tagesstatistik und Nachweis würden das ausgegebene Wechselgeld verlieren.

## Veröffentlichen (Reihenfolge)

1. Datenbank: `supabase/migrations/20261205_kc_finance_transfer_erledigt.sql` (nur zwei neue Spalten)
2. Server-Funktion `kc-finance-bridge` neu veröffentlichen (vorher Fassung im Repo mit der veröffentlichten vergleichen)
3. PR mergen → Stand-Paket wird gebaut → am Stand: Update freigeben, Kassen-PC neu starten

Bis Schritt 2 erledigt ist, zeigt der Knopf „Abhaken ist auf dem Server noch nicht freigeschaltet“ – sonst passiert nichts.

Rückweg: Server-Funktion auf die vorige Fassung (Version 17) zurück; abgehakte Einträge per SQL auf
`manager_received` setzen; Spalten können bleiben.

## Tests

`tests/finance-uebergabe-erledigt.test.cjs` (28 Prüfungen, in `money-butler-transfer-regression.yml`)
