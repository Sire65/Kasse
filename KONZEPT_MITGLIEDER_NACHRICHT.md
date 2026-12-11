# Konzept: Nachricht an Mitglieder beim Anmelden an der Kasse (KC-KASSE-MITGLIEDER-NACHRICHT)

Stand 11.12.2026 · Wunsch Hansi: „Baue ein in die Kasse, dass ich Mitgliedern eine Nachricht senden kann, wenn sie sich an der Kasse anmelden.
Nachricht auf Kasse geht schon, aber jetzt noch speziell an Mitglieder einzeln, alle, Gruppen usw. … Nachricht aus PC-Manager und Club App.“

Baut auf der vorhandenen **KC-KASSE-NACHRICHT** (10.12.2026, Nachricht an die Kasse mit „✓ Gelesen“) auf: **derselbe Weg, derselbe Befehl, dasselbe Fenster**,
kein zweiter Mechanismus (Entwicklervertrag Regel 2/3).

## 1. Was der Nutzer sieht

**Absender (PC-Manager → Admin-Center, Club App → Kassen live)** – nur Admin und Kassenwart (Club App), bzw. wer den PC-Manager bedient:

| Wahl | Wirkung |
|---|---|
| 🖥️ **An die Kasse – sofort** | unverändert: erscheint an einer/allen Kassen, sobald dort gerade nicht kassiert wird |
| 👤 **An Mitglieder – beim Anmelden** | wartet, bis sich der Empfänger an **irgendeiner** Kasse anmeldet, dann erscheint sie dort |

Empfänger bei „An Mitglieder“:

| | PC-Manager | Club App |
|---|---|---|
| 👥 Alle, die sich anmelden | ✓ | ✓ |
| Einzelne Personen | ✓ Liste (Pseudonym · Nummer · Klarname) | ✓ Liste mit Suche |
| Gruppen | Vereinsmitglieder, Helfer/Aushilfen, **Heute im Dienst**, **Heute · <Bereich>** (DP2-Plan), **eigene gespeicherte Gruppen** (⭐) | **Clubleitung** (Vorstand), **Ämter** (Kassenwart …), **Heute im Dienst**, eigene **Gruppen-Chats** (nur die Teilnehmerliste, nur wenn man selbst drin ist) |
| Wartet | nur heute / 1 / 3 / 7 / 14 Tage (Standard 7), danach verschwindet sie still | gleich |

**Kasse:** Meldet sich ein Empfänger an (Bedienertaste, Bediener-QR, Mitgliedsausweis oder Einstempeln – alle Wege setzen den Bediener), erscheint
innerhalb von ~3 Sekunden – sobald die Kasse frei ist (leerer Bon, kein Fenster offen) – das bekannte pulsierende Fenster:

> 💬 **Nachricht für Einhorn** · von Kassenwart
> *Text* · [✓ Gelesen]

„Team“ (nach dem Start/Ausstempeln) bekommt nie eine persönliche Nachricht. Eine Nachricht an die Kasse hat Vorrang vor der persönlichen.

**Rückmeldung:** Live-Monitor (PC-Manager) und Kassen live (Club App) zeigen „💬 gesendet · persönlich an 3 Mitglieder“, „👀 angezeigt · für Einhorn“,
„✅ gelesen · für Einhorn“ – **ohne Text**.

## 2. Ablauf und Datenweg

```
PC-Manager ──┐  POST /remote-command/queue (je Kasse)            ┌─ Kasse 1 ─ wartet auf Anmeldung ─ „✓ Gelesen“ ─┐
             ├──────────► Mini-PC (Manager-Dienst, remote_commands)┤                                                  │ Live-Meldung
Club App ────┘  Server kassen_nachricht → kc_stand_auftrag → Stand-Brücke └─ Kasse 2 ◄── „nachricht_gelesen:{id,k}“ ◄─ Mini-PC ◄┘
```

Befehl (Erweiterung des vorhandenen, abwärts lesbar):

```
nachricht:{"id":"n-…","text":"…","um":"…","an":{"nr":["KC-0007"],"ps":["Flitzer"]} | {"alle":true},"von":"Kassenwart","bis":"2026-12-18T…"}
```

- **Gruppen löst der Absender auf** (PC-Manager bzw. Club-Server). Die Kasse kennt keine Gruppen, nur **Mitgliedsnummern** (`nr`, die Klammer zwischen
  Bedienerprofil, Ausweis und Verwaltung) und – nur aus dem PC-Manager, für Personen ohne Nummer (Aushilfen) – **Pseudonyme** (`ps`).
- Persönliche Nachrichten gehen an **alle** Kassen (der Empfänger kann sich überall anmelden). Wird sie an einer Kasse gelesen, verteilt der Mini-PC
  `nachricht_gelesen:{id,k}` an die übrigen Kassen, die dieselbe Nachricht bekommen haben – dort erscheint sie für diese Person nicht noch einmal.
- „Alle“: jeder Bediener genau einmal, bis zum Ablauf. Feste Empfänger: erledigt, sobald alle gelesen haben.
- Die Kasse merkt sich offene Nachrichten (höchstens 30) über einen Neustart hinweg; Abgelaufenes räumt sie still weg.

## 3. Datenschutz und Regeln

- **Keine Klarnamen an der Kasse** (Grundregel der Zeiterfassung): zur Kasse gehen nur Nummern/Pseudonyme; Titel „Nachricht für <Pseudonym>“, Absender nur als
  Rolle („Kassenwart“/„Clubleitung“).
- **Kein Text in Protokollen:** Live-Monitor-Protokoll (`live_event_log`), Club-Audit (`kc_club_audit`) und Kassen live zeigen bei persönlichen Nachrichten nur,
  dass und an wie viele sie ging bzw. für wen sie gelesen wurde. Grund: Kassen live sehen auch freigeschaltete Personen, die nicht Empfänger sind.
- **Hinweis beim Senden:** „Erscheint groß am Kassenbildschirm – bitte nichts Vertrauliches.“ Wer am Stand daneben steht, kann mitlesen; persönliche
  Inhalte gehören in den Club-Chat.
- Gruppen-Chats werden nur über ihre **Teilnehmerliste** genutzt (wie bei Terminanfragen, `zielPersonen`), nie über Inhalte (KICC-Regel 19).
- Club-Server baut den Befehl selbst – nie einen anderen Fernbefehl aus Eingaben; Mengenbremse 30 Nachrichten je 10 Minuten bleibt.
- Unbekannt ist nie OK (Regel 11): ungültiges `an` lehnt die Kasse ab (statt still „an alle“); keiner der Empfänger mit Mitgliedsnummer → Club-Server 409;
  Empfänger ohne Nummer werden gezählt und gemeldet.

## 4. Versionen

| Teil | Datei | Version |
|---|---|---|
| Kasse + Schulung | `pos/kc-kassen-nachricht.js` | 1.0.0 → **1.1.0** |
| Kasse + Schulung | `pos/kc-sync-remote-command.js` (`nachricht_gelesen:`) | 1.3.0 → **1.4.0** |
| Bilderrechner | `rechner/*` neu gebaut (`tools/rechner-bauen.cjs`) | – |
| PC-Manager + Schulung | `pc-manager/kc-admin-center.js` | 1.1.0 → **1.2.0** |
| PC-Manager + Schulung | `pc-manager/kc-live-monitor.js` | 0.7.4 → **0.7.5** |
| PC-Manager | `pc-manager/kc-dienstplan-manager.js` (`letzteSchichten()`) | → 1.1.0 |
| Mini-PC | `manager-companion/index.js` (Protokoll ohne Text, Gelesen verteilen) | – |
| Club App | App + Server `kassen_nachricht` | 4.46.0 → **4.47.0** (Repo KC-Clubapp) |

**Reihenfolge beim Einspielen: Kasse/Mini-PC zuerst, dann Club App.** Eine Kasse 1.0.0 kennt `an` nicht und würde eine persönliche Nachricht sofort wie eine
Nachricht an die Kasse zeigen.

## 5. Tests / Definition of Done

- `tests/mitglieder-nachricht.test.cjs` (neu, im Ablauf „Kassen-Marktbetrieb“): Befehl und Empfänger im PC-Manager, Gruppen (Art, Dienst heute, Bereich,
  eigene), echter Manager-Dienst (Protokoll ohne Text, Gelesen nur an die anderen Kassen), Browser (wartet auf Anmeldung, „Team“ nie, alle = jeder einmal,
  anderswo gelesen, Neustart, Ablauf, Vorrang Kasse, Text nie als HTML).
- `tests/kassen-nachricht.test.cjs` unverändert grün (Nachricht an die Kasse wie bisher).
- Club App `tests/kassen-live.test.mjs` „kassen-mitglieder-nachricht“: Rechte zuerst, nur Mitgliedsnummern, Protokoll ohne Text, Ablauf (Winter/Sommer),
  Oberfläche maskiert.

## 6. Bewusst nicht (erste Stufe)

- Keine Antwort-Funktion an der Kasse (nur „✓ Gelesen“) – Antworten gehören in den Club-Chat.
- Kein Zurückholen einer gesendeten Nachricht (läuft über „Wartet“ ab). Mögliche nächste Stufe: „🗑️ zurückziehen“ als `nachricht_weg:{id}`.
- Keine Anzeige „wer hat noch nicht gelesen“ als eigene Liste – ableitbar aus den Gelesen-Meldungen, eigene Übersicht wäre Stufe 2.
