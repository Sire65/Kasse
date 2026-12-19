# Zweite Prüfung, Paket „MwSt“ (r129, 19.12.2026) – KC-PRUEFUNG-ZWEI

Fortsetzung von `PRUEFUNG_ZWEI_D.md`. Test: `node tests/mwst-paket.test.cjs` (Kern, Kassenbon, PC-Manager).

## Ein Rechenweg für die Mehrwertsteuer (KC-MWST-KERN)
Neuer Kern `cores/mwst-core/mwst-core.js` (1.0.0). Er rechnet in ganzen Cent und wird von Kassenbon, X-Bericht, PC-Manager-Auswertung
und Finanzamt-Export gemeinsam benutzt.

- Je Satz: Brutto, Netto = gerundet(Brutto·100/(100+Satz)), Steuer = Brutto − Netto.
- Kombi mit Bestandteilen zu verschiedenen Sätzen wird nach den Preisen der Bestandteile aufgeteilt (größter Rest, kein Cent geht verloren).
- Pfand zählt zum Satz der Ware (bzw. zum hinterlegten Pfandsatz); Rückgabe-Artikel mit eigenem Satz.
- Rabatt wird anteilig auf die Ware verteilt, auf die er sich bezieht (sonst auf alle Ware).
- Gutschein-Einlösung ist Zahlung, kein Umsatz.
- Bleibt eine Differenz zur Bon-Summe, steht sie sichtbar als „ohne Steuersatz-Angabe“ – nie still auf einen Satz gebucht.

## Kassenbon
| Einstellung (Kasse → Einstellungen, PC-Manager → Bon) | Bon |
|---|---|
| **MwSt-Block und Buchstabe** (Standard) | Hinter jedem Betrag A (19 %), B (7 %), C (0 %); unten der Block „Steuer % / Netto / Steuer / Brutto“ mit Gesamt-Zeile |
| nur Block | ohne Buchstaben, Block unten |
| ohne | keine MwSt-Angaben |

Auf dem Tablet (Rückgeld-Ansicht) bleibt der Bon kurz: Positionen, Summe, Zahlart, Rückgeld. Der Knopf **„Details ▾ (MwSt, Bediener)“**
klappt MwSt-Block und Bediener auf. Beim Drucken ist immer alles sichtbar. Personal- und Helferbons zeigen keine MwSt.

## Behobene Fehler
| Befund | Jetzt |
|---|---|
| Speichern der Kasseneinstellungen hat die Bon-Vorlage (`receipt`) jedes Mal auf `false` gesetzt | Vorlage bleibt erhalten, nur geänderte Felder werden übernommen |
| PC-Manager: Artikel mit 0 % (Pfand-Rückgabe) sprangen beim Bearbeiten auf 19 % | 0 % bleibt; Auswahl aus einstellbaren Sätzen (normal/ermäßigt/0, plus vorhandener eigener Satz) |
| Standard-Artikel der Kasse hatten keinen Steuersatz | Sätze hinterlegt; gespeicherte Artikel ohne Satz bekommen ihn einmalig aus dem Standard, vorhandene Sätze werden nie geändert |
| Finanzamt-Export: Rabatt und gemischte Kombi wurden als „Steuersatz unbekannt“ geführt | Rabatt anteilig je Steuerschlüssel, Kombi in „(Anteil x %)“-Positionen geteilt, gemischtes Pfand je Satz |

## Neu im PC-Manager
- Steuersätze einstellbar (Bon-Bereich). Ändert sich ein Satz, bietet ein Knopf an, die Artikel mit dem alten Satz umzustellen.
- Abgleich Pfand-Rückgabe ↔ Pfand-Verkauf mit „Vorschlag übernehmen“ (nur nach Bestätigung).
  Offene Steuerfrage für Steuerberater: Rückgabe mit 0 % oder zum Satz der Ware?
- Auswertung „🧮 Umsatz nach Steuersatz“ unter Berichte (Filter Kasse, Tag, Zahlart). Ebenso im X-Bericht der Kasse und im Abschluss (`mwst`).

## Noch offen
Paket 5: Tagesgrenze (UTC) in der Auswertung, Auswertung mit/ohne Pfand, Pfand-Erkennung per Kennzeichen statt Name ·
Rechen-TÜV über alle Fälle · Alkohol-Hinweis · eigene Steuersätze außer 19/7/0 im Finanzamt-Export ·
übrige Punkte aus `PRUEFUNG_ZWEI_D.md`.
