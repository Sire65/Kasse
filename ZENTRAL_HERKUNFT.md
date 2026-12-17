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

## Rest-Risiko (bewusst)

`null` bleibt erlaubt, damit ein per Doppelklick geöffneter PC-Manager weiter funktioniert. Eine gezielt gebaute Seite
könnte sich als `null` ausgeben. Schließen lässt sich das, sobald feststeht, dass der PC-Manager überall über
`http://127.0.0.1:8090` geöffnet wird.

## Definition of Done

- [x] fremde Herkunft 403 auf allen fünf Wegen und der Vorabfrage; PC-Manager-Herkünfte weiter 200/204
- [x] andere Wege des Dienstes unverändert
- [x] Test `tests/zentral-herkunft.test.cjs` (35 Prüfungen) in CI
- [ ] am Stand-PC: „Zentrale Datenhaltung“ im PC-Manager einmal öffnen (nach Aktualisierung des Mini-PC-Dienstes)
