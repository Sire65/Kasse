# Verkaufstafel im PC-Manager (KC-MANAGER-VERKAUFSTAFEL)

Stand 08.12.2026 · Modul `pc-manager/kc-verkaufstafel.js` Build 1.0.0 · `kc-verkaufstafel.css` Build 1.0.0

## Anlass und Festlegung (Hansi, 08.12.2026)

Gewünscht war eine Übersicht: Stück je Artikel nach Tagen und gesamt, Speisen und Getränke getrennt, dazu wie viel Pfand
rausging und wie viel zurückkam.

- Anzeige **im PC-Manager als eigener Reiter im Dashboard** („📋 Verkaufstafel“), also kein weiterer Monitor. Der Knopf
  **Vollbild** macht die Tafel am Stand-PC bildschirmfüllend.
- **„Pfand behalten“** zählt als **Glas zurück**.
- **Halbe Portionen** zählen als 0,5 (3 ganze + 1 halbe = 3,5).
- **Pfand nach Glas und Feuerzange getrennt**, jeweils ausgegeben, zurück und noch draußen.

## Was gezählt wird

| Zeile | Woher |
|---|---|
| Artikel je Warengruppe | Bonzeilen mit Menge; Warengruppe aus dem Bon (sonst aus den Stammdaten). Abschnitte: Speisen, Getränke, dann alle übrigen Warengruppen. |
| ½ Portion | Bonzeile mit `portionFactor` 0,5 zählt 0,5 |
| Storno | Gegenbuchung mit Minus-Menge zieht Ware **und** Pfand ab |
| Reklamation | Ware zieht ab, Pfand nicht (wie im Tagesabschluss) |
| Personal/Helfer | Ware zählt (sie ist weg); weggelassenes Pfand nur als Zeile „Leihpfand Personal/Helfer“ |
| Pfand ausgegeben | automatisches Pfand am Getränk (`deposits`) + Pfand-Tasten mit Plus-Preis |
| Pfand zurück | Pfand-Tasten mit Minus-Preis; „Glas + Feuerzange Rückgabe“ zählt bei beiden. „Pfand behalten“ ist eine solche Rückgabe |
| noch draußen | ausgegeben minus zurück, je Tag und gesamt |

Nicht gezählt: Trainingsbons, Trinkgeld- und Entnahme-Belege, Rabatt- und Reklamationsausgleichszeilen, Gutschein-Zahlzeilen,
Bons vor „Verkäufe zählen ab“ (dieselbe Einstellung wie beim Verkäufe-Abholen), doppelt gemeldete Bons (gleiche Kennung).

Markttag = Kalendertag nach Berliner Zeit (wie die Kassen-Statistik).

## Datenquelle

Der Manager-Dienst am Mini-PC, `GET /verkaeufe-abholen` – derselbe Weg wie `kc-verkaeufe-abholen.js`, **nur lesend**. Beim Öffnen
des Reiters alles ab „Verkäufe zählen ab“, danach jede Minute nur Neues (`seit=`, 5 Min. Überlappung). Abgefragt wird nur,
solange der Reiter offen ist. Gespeichert wird nichts.

Bewusst **nicht** aus der gespeicherten Umsatzliste des PC-Managers (`kcm_sales`): deren Speicherform enthält weder das automatische
Pfand an der Getränkezeile noch die halbe Portion. Kasse, Mini-PC, Datenbank und Edge Functions bleiben unverändert.

**Zu Hause (Fernmodus):** Die Verkäufe werden nicht in die Cloud geladen. Die Tafel zeigt dort den Hinweis „Diese Funktion gibt es
nur direkt am Stand-PC.“ Möglich als eigene Stufe: nur die fertigen Summen über die Stand-Brücke hochladen.

## Regel 11

- Erster Abruf scheitert: nur der Grund („Mini-PC-Dienst nicht erreichbar …“), keine Tabelle mit Nullen.
- Später scheitert ein Abruf oder ist der letzte Erfolg älter als 3 Min.: Zahlen bleiben, oben steht **VERALTET**.
- Große Bons kommen vom Tablet in schlanker Form an (ohne Pfand- und ½-Angabe). Ihre Anzahl steht als Hinweis über der Tabelle.
- Bons ohne lesbare Uhrzeit werden nicht zugeordnet und als Anzahl genannt.

## Nicht betroffen

- Die vorhandenen Dashboard-Reiter bleiben unverändert. Die Tafel hängt sich nur als vierter Reiter an.
- Die Schulung (`schulung/pc-manager`) bekommt die Tafel bewusst nicht (keine echten Kassendaten in der Schulung).

## Test

`node tests/manager-verkaufstafel.test.cjs`
1. Rechnung mit Bons von Hand (½, Storno, Reklamation, Personal, Pfand-Wege, Glas + Feuerzange, Pfand behalten, Mitternacht,
   Training, Doppelte, schlanke Bons, Stammdaten-Warengruppe).
2. Browser: Die echte Kasse bucht (inkl. Pfand behalten und Storno), ein abgefangener Test-Dienst liefert genau diese Bons an den
   echten PC-Manager. Danach werden Reiter, Zahlen, Wechsel der Reiter, VERALTET, „nur Neues“ und „ohne Dienst nur Hinweis“ geprüft.

## Definition of Done

- [x] Feature-ID KC-MANAGER-VERKAUFSTAFEL, Build 1.0.0
- [x] Test grün, keine JS-Fehler in Kasse und PC-Manager
- [x] Paketliste (`node tools/stand-paket.js`) neu erzeugt
- [ ] Einspielen nach Feierabend; wegen der Marktsperre im PC-Manager „⬆️ Update für heute freigeben“
