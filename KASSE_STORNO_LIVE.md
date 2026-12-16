# KC-KASSE-STORNO-LIVE – Storno sofort im Live-Verlauf

**Stand:** 16.12.2026 · Kasse und Schulungskasse · `pos/app.js` Build 0.31.3.6-r109-storno-live

## Befund
Ein Storno (Gegenbon über „Gebuchten Bon stornieren“) ging nur über den zuverlässigen Buchungsweg
(`kcSicherMelden`) an den Mini-PC. Im Live-Verlauf (PC-Manager am Stand, Fernmodus zu Hause,
`kc_stand_ereignis`) tauchte er nicht auf. Verkäufe dagegen schon. Zu Hause sah man Stornos deshalb
erst mit dem Tagesabschluss.

## Lösung
`reverseCompletedTransaction` schickt nach dem Speichern und nach `kcSicherMelden` zusätzlich ein
Live-Ereignis `sale` mit `type: "reversal"`, negativem Betrag (`due`) und `originalBon`. Das ist nur
zur Anzeige, wird nicht abgewartet, und Fehler werden nur protokolliert. Schulungs-Stornos werden
nicht gemeldet.
Der Live-Monitor zeigt negative Beträge bereits als „Storno/Auszahlung“.
Gezählt und abgerechnet wird unverändert über den zuverlässigen Weg (`received_events`), deshalb
wird nichts doppelt gezählt.

## Test
`tests/kasse-storno-live.test.cjs` (im Ablauf „Kassen-Marktbetrieb“).

## Definition of Done
- Ein Storno erscheint sofort im Live-Verlauf mit negativem Betrag und Ursprungsbon.
- Die Buchung selbst und der zuverlässige Meldeweg sind unverändert.
- Keine Meldung aus der Schulungskasse.
