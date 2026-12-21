# KC-SEC-ZENTRAL-HERKUNFT – Zentrale Datenhaltung antwortet nur dem PC-Manager

Stand: 17.12.2026 · Fund aus dem alten Entwurf „Kassenzugang-Übergang“ (PR 19, geschlossen)

## Lücke

Der Manager-Dienst beantwortete `/zentral/*` (Zustand, **Personenliste**, Zeiten/Pseudonyme senden, Einrichten) für jede
Webseite, die im Browser des Stand-PCs offen war: die Herkunft wurde ungeprüft als erlaubt zurückgegeben. Von anderen
Geräten im Stand-Netz war der Weg nie erreichbar (der Dienst hört dafür nur auf 127.0.0.1).

## Jetzt

`manager-companion/herkunft.js` entscheidet: erlaubt sind nur Aufrufe ohne Browser-Herkunft, Seiten von diesem PC
(`http(s)://127.0.0.1`, `localhost`, `[::1]`, beliebiger Port – so wird der PC-Manager geöffnet) und `null` (PC-Manager
per Doppelklick als Datei). Jede andere Herkunft: **403 `nur_am_pc_selbst`**, ohne CORS-Freigabe, ohne dass die Cloud
gefragt wird.

Nichts am PC-Manager, an den Kassen oder an der Cloud ändert sich. Zu Hause (Fernmodus) wird `/zentral/*` wie bisher
gar nicht an einen Dienst geschickt.

## Rest-Risiko geschlossen (r143, PRUEFUNG_FUENF H2)

Bis r142 blieb `null` erlaubt (Doppelklick-Start), und Schreiben brauchte keinen eigenen Kopf. Eine gezielt gebaute Seite
konnte sich über einen Sandbox-Rahmen als `null` ausgeben, die Personenliste lesen und Arbeitszeiten/Pseudonyme mit dem
Zugang des PCs in die Cloud schreiben.

Seit r143 steht `/zentral/*` unter demselben Tor wie der übrige Kanal 47392 (`KassenHerkunft.tor`, Paket F1):
- nur Seiten dieses PCs (`127.0.0.1`, `localhost`, `[::1]`, beliebiger Port) oder Aufrufe ohne Browser-Herkunft;
- `null` gilt als fremd (403 `fremde_herkunft`). Der PC-Manager wird immer über `http://127.0.0.1:<port>` geöffnet
  (`run-manager-service.js`); ein Doppelklick-Start der Datei bekommt keine zentralen Daten mehr;
- Schreiben (`/zentral/zeiten`, `/zentral/pseudonyme`, `/zentral/einrichten`) nur mit `X-KC-Aktion: 1` und JSON.
  `pc-manager/kc-zentral.js` 0.1.1 schickt den Kopf mit.

## Definition of Done

- [x] fremde Herkunft 403 auf allen fünf Wegen und der Vorabfrage; PC-Manager-Herkünfte weiter 200/204
- [x] andere Wege des Dienstes unverändert
- [x] Test `tests/zentral-herkunft.test.cjs` (37 Prüfungen) in CI, dazu `tests/pruefung-fuenf.test.cjs` (H2)
- [ ] am Stand-PC: „Zentrale Datenhaltung“ im PC-Manager einmal öffnen (nach Aktualisierung des Mini-PC-Dienstes)
