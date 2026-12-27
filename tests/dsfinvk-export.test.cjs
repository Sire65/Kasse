/* KC-PCM-DSFINVK: Finanzamt-Export nach DSFinV-K 2.4 – Rechen-Kern, ZIP, Einbindung (ohne Browser).
   Beispieldaten: tests/fixtures/dsfinvk-beispiel.js (erfunden). Aufruf: node tests/dsfinvk-export.test.cjs */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const W = path.join(__dirname, '..');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const F = require('./fixtures/dsfinvk-beispiel.js');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const basis = () => ({ vorgabe: V, bons: F.BONS, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: F.JETZT, quelle: 'Test' });

// CSV lesen (Semikolon, Anführungszeichen verdoppelt, Dezimalkomma)
function csv(text) {
  const zeilen = text.split('\r\n'); if (zeilen[zeilen.length - 1] === '') zeilen.pop();
  const teile = (z) => { const out = []; let i = 0; while (i <= z.length) { if (z[i] === '"') { let s = ''; i++; while (i < z.length) { if (z[i] === '"' && z[i + 1] === '"') { s += '"'; i += 2; } else if (z[i] === '"') { i++; break; } else s += z[i++]; } out.push(s); i++; } else { const e = z.indexOf(';', i); const bis = e < 0 ? z.length : e; out.push(z.slice(i, bis)); i = bis + 1; } } return out; };
  const kopf = teile(zeilen[0]);
  return { kopf, zeilen: zeilen.slice(1).map((z) => { const t = teile(z); const o = { _n: t.length }; kopf.forEach((k, i) => { o[k] = t[i]; }); return o; }) };
}
const zahl = (s) => Number(String(s).replace(',', '.'));
const summe = (liste, feld) => Math.round(liste.reduce((s, z) => s + zahl(z[feld]), 0) * 100) / 100;

const r = K.baue(basis()), D = Object.fromEntries(r.dateien.map((d) => [d.name, d.text])), b = r.bericht;
const T = Object.fromEntries(Object.keys(D).filter((n) => n.endsWith('.csv')).map((n) => [n, csv(D[n])]));
const code = (c) => b.befunde.find((x) => x.code === c);

console.log('— Amtliche Vorgabe —');
const tab = K.tabellen(V.indexXml);
pr('index.xml der DSFinV-K 2.4 unverändert eingebettet (20 Tabellen, DTD dabei)', tab.length === 20 && V.version === '2.4' && V.dtd.includes('<!ELEMENT DataSet') && V.indexXml.includes('<!DOCTYPE DataSet SYSTEM "gdpdu-01-09-2004.dtd">'), String(tab.length));
pr('Bonkopf: Spalten wie amtlich', tab.find((t) => t.datei === 'transactions.csv').spalten.map((s) => s.name).join() === 'Z_KASSE_ID,Z_ERSTELLUNG,Z_NR,BON_ID,BON_NR,BON_TYP,BON_NAME,TERMINAL_ID,BON_STORNO,BON_START,BON_ENDE,BEDIENER_ID,BEDIENER_NAME,UMS_BRUTTO,KUNDE_NAME,KUNDE_ID,KUNDE_TYP,KUNDE_STRASSE,KUNDE_PLZ,KUNDE_ORT,KUNDE_LAND,KUNDE_USTID,BON_NOTIZ');
pr('Bonpos_USt: Beträge mit 5 Nachkommastellen, Stamm_Abschluss mit 2', tab.find((t) => t.datei === 'lines_vat.csv').spalten.find((s) => s.name === 'POS_NETTO').stellen === 5 && tab.find((t) => t.datei === 'cashpointclosing.csv').spalten.find((s) => s.name === 'Z_SE_ZAHLUNGEN').stellen === 2);

console.log('— Dateien —');
pr('20 CSV-Dateien + index.xml + DTD + Prüfbericht', r.dateien.length === 23 && Object.keys(T).length === 20 && !!D['index.xml'] && D['gdpdu-01-09-2004.dtd'] === V.dtd && !!D['KC_Pruefbericht.txt'], String(r.dateien.length));
pr('Jede CSV: Kopfzeile = amtliche Spalten, jede Zeile gleich viele Felder, Zeilenende CRLF', tab.every((t) => T[t.datei].kopf.join() === t.spalten.map((s) => s.name).join() && T[t.datei].zeilen.every((z) => z._n === t.spalten.length) && D[t.datei].endsWith('\r\n') && !/[^\r]\n/.test(D[t.datei])));
pr('index.xml: nur Datenlieferant ergänzt, Tabellen unverändert', D['index.xml'].includes('<Name>Musterverein e. V.</Name>') && D['index.xml'].includes('<Location>12345 Musterstadt</Location>') && D['index.xml'].replace('<Name>Musterverein e. V.</Name>', '<Name />').replace('<Location>12345 Musterstadt</Location>', '<Location />') === V.indexXml);
pr('Text mit Semikolon und Anführungszeichen bleibt ein Feld', T['lines.csv'].zeilen.some((z) => z.ARTIKELTEXT === 'Sauerkraut; "Eintopf"'));
pr('Dezimalkomma, kein Punkt in Zahlenfeldern', /;16,50;/.test(D['transactions.csv']) && !/;\d+\.\d+;/.test(D['lines_vat.csv']));
pr('Zeitstempel ISO 8601 (UTC, ohne Millisekunden)', T['transactions.csv'].zeilen.every((z) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(z.BON_START) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(z.BON_ENDE) && /Z$/.test(z.Z_ERSTELLUNG)));
const r2 = K.baue(basis());
pr('Gleiche Eingabe -> gleiche Ausgabe (Byte für Byte)', JSON.stringify(r2.dateien) === JSON.stringify(r.dateien));

console.log('— Abschlüsse und Zuordnung —');
const ab = T['cashpointclosing.csv'].zeilen;
pr('3 Tagesabschlüsse, Z_NR fortlaufend je Kasse', ab.length === 3 && ab.map((z) => `${z.Z_KASSE_ID}:${z.Z_NR}`).join() === 'KASSE-01:1,KASSE-02:1,KASSE-01:2', ab.map((z) => `${z.Z_KASSE_ID}:${z.Z_NR}`).join());
pr('Stammdaten im Abschluss: Name, Anschrift, Steuernummer, Version 2.4, Buchungstag', ab[0].NAME === 'Musterverein e. V.' && ab[0].STRASSE === 'Marktplatz 1' && ab[0].PLZ === '12345' && ab[0].ORT === 'Musterstadt' && ab[0].STNR === '123/4567/8901' && ab[0].TAXONOMIE_VERSION === '2.4' && ab[0].Z_BUCHUNGSTAG === '2026-12-05');
const kopf = T['transactions.csv'].zeilen, ids = kopf.map((z) => z.BON_ID);
pr('16 Vorgänge: 13 Bons Kasse 1 (05.12.) inkl. Trinkgeld und Entnahme, 1 Bon 06.12., 1 Bon Kasse 2', kopf.length === 16 && new Set(ids).size === 16, String(kopf.length));
pr('Übungsbon, doppelt gelieferter Bon und Entnahme über 0 € fehlen', !ids.includes('bT') && ids.filter((i) => i === 'b01').length === 1 && !ids.includes('w0'));
pr('Bon nach dem letzten Abschluss: NICHT exportiert, als Fehler gemeldet', !ids.includes('b30') && code('BELEG-OHNE-ABSCHLUSS')?.anzahl === 1 && code('BELEG-OHNE-ABSCHLUSS').stufe === 'fehler');
pr('Erste/letzte BON_ID im Abschluss', ab[0].Z_START_ID === 'b01' && ab[0].Z_ENDE_ID === 'w1' && ab[2].Z_START_ID === 'b20' && ab[2].Z_ENDE_ID === 'b20', `${ab[0].Z_START_ID}..${ab[0].Z_ENDE_ID}`);
pr('Zeitraum-Filter: nur 06.12. -> 1 Abschluss, Z_NR bleibt 2', (() => { const x = K.baue({ ...basis(), von: '2026-12-06', bis: '2026-12-06' }); const c = csv(x.dateien.find((d) => d.name === 'cashpointclosing.csv').text).zeilen; return c.length === 1 && c[0].Z_NR === '2' && c[0].Z_KASSE_ID === 'KASSE-01'; })());
pr('Kein Abschluss im Zeitraum -> keine Dateien, Status „leer“', (() => { const x = K.baue({ ...basis(), von: '2027-01-01', bis: '2027-01-31' }); return x.dateien.length === 0 && x.bericht.status === 'leer' && x.bericht.befunde[0].code === 'KEIN-ABSCHLUSS'; })());

console.log('— Summen je Bon —');
const pos = T['lines.csv'].zeilen, posUst = T['lines_vat.csv'].zeilen, bonUst = T['transactions_vat.csv'].zeilen, zahlung = T['datapayment.csv'].zeilen;
pr('UMS_BRUTTO = Summe der Positionen = Summe je Steuerschlüssel (jeder Bon)', kopf.every((k) => { const u = zahl(k.UMS_BRUTTO); return u === summe(posUst.filter((p) => p.BON_ID === k.BON_ID), 'POS_BRUTTO') && u === summe(bonUst.filter((p) => p.BON_ID === k.BON_ID), 'BON_BRUTTO'); }));
pr('Netto + Steuer = Brutto (jede Position)', posUst.every((p) => Math.abs(zahl(p.POS_NETTO) + zahl(p.POS_UST) - zahl(p.POS_BRUTTO)) < 0.00002));
pr('Jede Position hat genau eine Steuerzeile, jeder Bon genau eine Zahlung und eine TSE-Zeile', pos.length === posUst.length && zahlung.length === kopf.length && T['transactions_tse.csv'].zeilen.length === kopf.length);
const p = (bon, zeile) => ({ ...pos.find((z) => z.BON_ID === bon && z.POS_ZEILE === String(zeile)), ...posUst.find((z) => z.BON_ID === bon && z.POS_ZEILE === String(zeile)) });
const z = (bon) => zahlung.find((x) => x.BON_ID === bon), k = (bon) => kopf.find((x) => x.BON_ID === bon);
pr('Verkauf: Getränk 19 % (Schlüssel 1), Pfand eigene Position, Speise 7 % (Schlüssel 2)', p('b01', 1).GV_TYP === 'Umsatz' && p('b01', 1).UST_SCHLUESSEL === '1' && p('b01', 1).POS_BRUTTO === '7,00000' && p('b01', 1).POS_NETTO === '5,88235' && p('b01', 2).GV_TYP === 'Pfand' && p('b01', 2).POS_BRUTTO === '4,00000' && p('b01', 3).UST_SCHLUESSEL === '2' && p('b01', 3).POS_UST === '0,35981');
pr('Barzahlung = Bonbetrag (nicht „gegeben“)', z('b01').ZAHLART_TYP === 'Bar' && z('b01').BASISWAEH_BETRAG === '16,50' && k('b01').UMS_BRUTTO === '16,50' && k('b01').BON_NR === '1' && k('b01').BON_TYP === 'Beleg' && k('b01').BON_STORNO === '0');
// 1.3.0 (KC-MWST-PAKET): Rabatt über Ware mit 19 % und 7 % wird anteilig aufgeteilt (wie auf dem Bon), nicht mehr „nicht ermittelbar“.
pr('Rabatt über 19 % und 7 %: anteilig aufgeteilt (19 % / 7 %), Summe unverändert', p('b02', 4).GV_TYP === 'Rabatt' && p('b02', 5).GV_TYP === 'Rabatt' && p('b02', 4).UST_SCHLUESSEL === '1' && p('b02', 5).UST_SCHLUESSEL === '2' && p('b02', 4).POS_BRUTTO === '-0,43000' && p('b02', 5).POS_BRUTTO === '-0,67000');
pr('Positionsrabatt: Schlüssel des rabattierten Artikels', p('b03', 3).GV_TYP === 'Rabatt' && p('b03', 3).UST_SCHLUESSEL === '1' && p('b03', 3).POS_UST === '-0,25546');
pr('Pfandrückgabe: PfandRueckzahlung, Auszahlung bar negativ', p('b04', 1).GV_TYP === 'PfandRueckzahlung' && z('b04').ZAHLART_TYP === 'Bar' && z('b04').BASISWAEH_BETRAG === '-4,00');
pr('Auf Kundenkonto: Forderungsentstehung, Umsatz 0, Zahlart Keine, Kunde genannt', p('b05', 2).GV_TYP === 'Forderungsentstehung' && p('b05', 2).POS_BRUTTO === '-11,00000' && k('b05').UMS_BRUTTO === '0,00' && z('b05').ZAHLART_TYP === 'Keine' && k('b05').KUNDE_NAME === 'Stadtmarketing');
pr('Gutschein eingelöst: MehrzweckgutscheinEinloesung mit Gutscheinnummer, Rest bar', p('b06', 2).GV_TYP === 'MehrzweckgutscheinEinloesung' && p('b06', 2).GUTSCHEIN_NR === 'G1' && p('b06', 2).UST_SCHLUESSEL === '5' && z('b06').BASISWAEH_BETRAG === '0,50');
pr('Personalverbrauch: AVSachbezug, Zahlart Keine, nicht im Kassenabschluss', k('b07').BON_TYP === 'AVSachbezug' && z('b07').ZAHLART_TYP === 'Keine' && z('b07').BASISWAEH_BETRAG === '0,00');
const ref = T['references.csv'].zeilen;
pr('Storno: negative Gegenbuchung mit Verweis auf den Ursprungsbon', k('b08').UMS_BRUTTO === '-16,50' && k('b08').BON_STORNO === '0' && p('b08', 1).MENGE === '-2,000' && ref.length === 1 && ref[0].BON_ID === 'b08' && ref[0].REF_TYP === 'Transaktion' && ref[0].REF_BON_ID === 'b01' && ref[0].REF_Z_NR === '1' && ref[0].REF_Z_KASSE_ID === 'KASSE-01');
pr('Artikel nicht im Artikelstamm: Schlüssel 7 statt eines geratenen Satzes', p('b09', 1).UST_SCHLUESSEL === '7' && p('b09', 1).POS_UST === '0,00000');
pr('Pfandspende: Rückgabe und Spende im selben Bon, keine Zahlung', p('b10', 1).GV_TYP === 'PfandRueckzahlung' && p('b10', 2).GV_TYP === 'Einzahlung' && k('b10').UMS_BRUTTO === '0,00' && z('b10').ZAHLART_TYP === 'Keine');
pr('Schlanker Bon: fehlender Betrag als eigene Position (Schlüssel 7), Bonsumme bleibt', p('b11', 2).ART_NR === 'NICHT-AUFGESCHLUESSELT' && p('b11', 2).POS_BRUTTO === '4,00000' && p('b11', 2).UST_SCHLUESSEL === '7' && k('b11').UMS_BRUTTO === '11,00');
pr('Unbekannte Zahlart: „Unbar“ mit Namen, als Fehler gemeldet', z('b12').ZAHLART_TYP === 'Unbar' && z('b12').ZAHLART_NAME === 'sumup' && code('ZAHLART-UNBEKANNT')?.stufe === 'fehler');
pr('Trinkgeld: eigener Vorgang TrinkgeldAN (gehört den Mitgliedern, Schlüssel 5 nicht steuerbar), bar', k('t1').BON_NAME === 'Trinkgeld' && p('t1', 1).GV_TYP === 'TrinkgeldAN' && p('t1', 1).UST_SCHLUESSEL === '5' && z('t1').BASISWAEH_BETRAG === '0,10');
pr('Entnahme: eigener Vorgang Auszahlung, bar negativ', p('w1', 1).GV_TYP === 'Auszahlung' && p('w1', 1).ARTIKELTEXT === 'Entnahme: Einkauf Brötchen' && z('w1').BASISWAEH_BETRAG === '-20,00');

console.log('— Kassenabschluss-Dateien —');
const gv = T['businesscases.csv'].zeilen, zArt = T['payment.csv'].zeilen;
for (const a of ab) {
  const meine = (liste) => liste.filter((x) => x.Z_KASSE_ID === a.Z_KASSE_ID && x.Z_NR === a.Z_NR);
  const belegIds = new Set(meine(kopf).filter((x) => x.BON_TYP === 'Beleg').map((x) => x.BON_ID));
  const posSumme = summe(meine(posUst).filter((x) => belegIds.has(x.BON_ID)), 'POS_BRUTTO'), zahlSumme = summe(meine(zahlung).filter((x) => belegIds.has(x.BON_ID)), 'BASISWAEH_BETRAG');
  const bar = summe(meine(zahlung).filter((x) => belegIds.has(x.BON_ID) && x.ZAHLART_TYP === 'Bar'), 'BASISWAEH_BETRAG');
  pr(`${a.Z_KASSE_ID} Z_NR ${a.Z_NR}: Geschäftsvorfälle = Positionen, Zahlarten = Zahlungen, Bar stimmt`, summe(meine(gv), 'Z_UMS_BRUTTO') === posSumme && summe(meine(zArt), 'Z_ZAHLART_BETRAG') === zahlSumme && zahl(a.Z_SE_ZAHLUNGEN) === zahlSumme && zahl(a.Z_SE_BARZAHLUNGEN) === bar && zahl(meine(T['cash_per_currency.csv'].zeilen)[0].ZAHLART_BETRAG_WAEH) === bar, `${posSumme} / ${zahlSumme} / ${bar}`);
}
pr('Kasse 1 am 05.12.: Bar 10,90 €, Zahlungen 16,40 €', ab[0].Z_SE_BARZAHLUNGEN === '10,90' && ab[0].Z_SE_ZAHLUNGEN === '16,40');
const kassen = T['cashregister.csv'].zeilen, ust = T['vat.csv'].zeilen;
pr('KEINE_UST_ZUORDNUNG = 1 nur, wo Schlüssel 7 vorkommt', kassen.map((x) => x.KEINE_UST_ZUORDNUNG).join() === '1,0,0' && kassen[0].KASSE_BASISWAEH_CODE === 'EUR' && kassen[0].KASSE_SERIENNR === 'KASSE-01', kassen.map((x) => x.KEINE_UST_ZUORDNUNG).join());
pr('Stamm_USt: Schlüssel 1 = 19 %, 2 = 7 %, 5 und 7 = 0 %', ['1:19,00', '2:7,00', '5:0,00', '7:0,00'].every((s) => ust.some((x) => `${x.UST_SCHLUESSEL}:${x.UST_SATZ}` === s)));
pr('Ohne TSE: tse.csv leer, jede Transaktion nennt den Grund – keine erfundene Signatur', T['tse.csv'].zeilen.length === 0 && T['transactions_tse.csv'].zeilen.every((x) => x.TSE_TA_SIG === '' && x.TSE_TA_SIGZ === '' && /Keine TSE-Signatur/.test(x.TSE_TA_FEHLER)));

console.log('— Prüfbericht —');
pr('Status „unvollständig“, nie „in Ordnung“ bei Fehlern', b.status === 'unvollstaendig' && b.fehler === 5 && b.warnungen === 5 /* r166: dazu KASSENSTAND-UNBEKANNT, die Beispielbons tragen keinen Programmstand */, `${b.status} ${b.fehler}/${b.warnungen}`);
pr('TSE fehlt: Fehler mit Anzahl der Vorgänge', code('TSE-FEHLT')?.stufe === 'fehler' && code('TSE-FEHLT').anzahl === 16);
pr('Steuersatz aus heutigem Artikelstamm: Warnung · nicht bestimmbar: Fehler', code('STEUERSATZ-AUS-STAMMDATEN')?.stufe === 'warnung' && code('STEUERSATZ-UNBEKANNT')?.stufe === 'fehler' && code('STEUERSATZ-UNBEKANNT').anzahl === 2);   // 1.3.0: der Rabatt über zwei Sätze ist jetzt bestimmbar · 1.4.1: Trinkgeld (Schlüssel 5) ist bestimmt
pr('Bon-Anzahl gegen Tagesabschluss: Kasse 2 weicht ab (2 gemeldet, 1 vorhanden)', code('ABSCHLUSS-ANZAHL')?.stufe === 'fehler' && /Kasse 2 05\.12\.2026 \(Abschluss 2, Export 1\)/.test(code('ABSCHLUSS-ANZAHL').text) && b.abschluesse[0].stimmt === true);
pr('Abschluss ohne Bon-Anzahl: „nicht prüfbar“, nie „stimmt“', (() => { const x = K.baue({ ...basis(), abschluesse: F.ABSCHLUESSE.map((c) => { const y = { ...c }; delete y.transactionCount; return y; }) }); return x.bericht.abschluesse.every((a) => a.stimmt === null) && x.bericht.befunde.some((q) => q.code === 'ABSCHLUSS-UNGEPRUEFT' && q.anzahl === 3) && !x.bericht.befunde.some((q) => q.code === 'ABSCHLUSS-ANZAHL'); })());
pr('Gekürzte Bons, Bon ohne Einzelbetrag, Einlagen nur als Summe: Warnungen', code('BON-GEKUERZT')?.anzahl === 1 && code('BON-OHNE-EINZELBETRAG')?.anzahl === 1 && code('NUR-ALS-SUMME')?.anzahl === 1);
pr('Fehlende Unternehmensangaben: Fehler nennt die Felder', (() => { const x = K.baue({ ...basis(), unternehmen: { name: 'Musterverein e. V.' } }); const q = x.bericht.befunde.find((y) => y.code === 'UNTERNEHMEN-UNVOLLSTAENDIG'); return q?.stufe === 'fehler' && /Straße, PLZ, Ort, Steuernummer/.test(q.text) && !code('UNTERNEHMEN-UNVOLLSTAENDIG'); })());
pr('Prüfbericht liegt als Text im Export (Ergebnis, Befunde, Abschlüsse)', /ERGEBNIS: UNVOLLSTÄNDIG/.test(D['KC_Pruefbericht.txt']) && /\[TSE-FEHLT\] \(16\)/.test(D['KC_Pruefbericht.txt']) && /Kasse 2 · Z_NR 1 · 05\.12\.2026 .* ABWEICHUNG/.test(D['KC_Pruefbericht.txt']) && /Steuernummer: 123\/4567\/8901/.test(D['KC_Pruefbericht.txt']));
pr('Gekürzter Speicher des PC-Managers (ohne Prüfsumme): alle Bons als gekürzt gemeldet', (() => { const x = K.baue({ ...basis(), bons: F.BONS.map((q) => { const y = { ...q }; delete y.recordHash; return y; }) }); return x.bericht.befunde.find((y) => y.code === 'BON-GEKUERZT')?.anzahl === 14; })());

console.log('— ZIP —');
const zip = Buffer.from(K.zip(r.dateien, new Date(2026, 11, 18, 12, 0, 0)));
const eocd = zip.length - 22, anzahl = zip.readUInt16LE(eocd + 10); let off = zip.readUInt32LE(eocd + 16); const namen = []; let zipOk = zip.readUInt32LE(eocd) === 0x06054b50;
for (let i = 0; i < anzahl; i++) {
  const nl = zip.readUInt16LE(off + 28), name = zip.slice(off + 46, off + 46 + nl).toString('utf8'), groesse = zip.readUInt32LE(off + 24), crc = zip.readUInt32LE(off + 16), lokal = zip.readUInt32LE(off + 42);
  const daten = zip.slice(lokal + 30 + zip.readUInt16LE(lokal + 26), lokal + 30 + zip.readUInt16LE(lokal + 26) + groesse);
  if (zip.readUInt32LE(lokal) !== 0x04034b50 || zlib.crc32(daten) !== crc || daten.toString('utf8') !== D[name]) zipOk = false;
  namen.push(name); off += 46 + nl;
}
pr('ZIP: 23 Dateien, Prüfsummen und Inhalte stimmen', zipOk && anzahl === 23 && namen[0] === 'index.xml' && namen.includes('cashpointclosing.csv') && namen.includes('KC_Pruefbericht.txt'), String(anzahl));

console.log('— TSE angeschlossen (Signaturen von der Kasse) —');
{
  const ids = csv(D['transactions.csv']).zeilen.map((z) => z.BON_ID);
  const sig = (id, i) => ({ kcArt: 'tse', id: 'tse:' + id, transactionId: id, signatur: 'SIG-' + id, signaturzaehler: 100 + i, transaktionsnummer: 50 + i, tseSeriennummer: 'SERIE-A', vorgangsart: 'Kassenbeleg-V1', startzeit: '2026-12-05T10:00:00.000Z', endzeit: '2026-12-05T10:00:05.000Z', vorgangsdaten: 'Beleg^1.00' });
  const stamm = { kcArt: 'tse-stamm', tseSeriennummer: 'SERIE-A', signaturAlgorithmus: 'ecdsa-plain-SHA384', zeitformat: 'unixTime', vorgangsdatenKodierung: 'UTF-8', publicKey: 'PUBKEY==', zertifikat: 'ZERT==' };
  const bonIds = [...new Set(F.BONS.map((q) => q.transactionId))].filter((i) => ids.includes(i));
  pr('BON_ID der Verkaufsbons ist die transactionId (Zuordnung der Signatur)', bonIds.length >= 10, String(bonIds.length));
  const x = K.baue({ ...basis(), tse: { signaturen: bonIds.map(sig), stamm: [stamm] } }), X = Object.fromEntries(x.dateien.map((d) => [d.name, d.text]));
  const tt = csv(X['transactions_tse.csv']).zeilen, t1 = tt.find((z) => z.BON_ID === bonIds[0]), ts = csv(X['tse.csv']).zeilen, f = x.bericht.befunde.find((q) => q.code === 'TSE-FEHLT');
  pr('Signierter Bon: Signatur, Zähler, Transaktionsnummer, Zeiten, Vorgangsdaten stehen in transactions_tse.csv', t1.TSE_TA_SIG === 'SIG-' + bonIds[0] && t1.TSE_TA_SIGZ === '100' && t1.TSE_TANR === '50' && bonIds[0] === t1.BON_ID && t1.TSE_ID === '1' && t1.TSE_TA_VORGANGSART === 'Kassenbeleg-V1' && t1.TSE_TA_START === '2026-12-05T10:00:00.000Z' && t1.TSE_VORGANGSDATEN === 'Beleg^1.00' && t1.TSE_TA_FEHLER === '', JSON.stringify(t1));
  pr('tse.csv: je Abschluss eine Zeile mit Seriennummer, Algorithmus, Schlüssel, Zertifikat', ts.length >= 1 && ts.every((z) => z.TSE_ID === '1' && z.TSE_SERIAL === 'SERIE-A' && z.TSE_SIG_ALGO === 'ecdsa-plain-SHA384' && z.TSE_PUBLIC_KEY === 'PUBKEY==' && z.TSE_ZERTIFIKAT_I === 'ZERT==' && z.TSE_PD_ENCODING === 'UTF-8'), JSON.stringify(ts[0]));
  // r196 (PRUEFUNG_ACHT T4): Signaturen der Testumgebung sind keine Signaturen.
  const y = K.baue({ ...basis(), tse: { signaturen: bonIds.map((q) => ({ ...sig(q, bonIds.indexOf(q)), umgebung: 'TEST' })), stamm: [stamm] } }), yb = (c) => y.bericht.befunde.find((q) => q.code === c), yt = csv(y.dateien.find((d) => d.name === 'transactions_tse.csv').text).zeilen;
  pr('Test-Signaturen zählen nicht: Vorgänge unsigniert, eigener Fehler im Bericht', !y.bericht.zahlen.signiert && yb('TSE-TEST')?.stufe === 'fehler' && yb('TSE-TEST').anzahl === bonIds.length && yb('TSE-FEHLT')?.anzahl === ids.length && yt.every((z) => !z.TSE_TA_SIG));
  pr('TSE-FEHLT zählt nur noch die Vorgänge ohne Signatur', x.bericht.zahlen.signiert === bonIds.length && f?.anzahl === ids.length - bonIds.length && /sind signiert/.test(f.text), `${f?.anzahl} von ${ids.length}`);
  pr('Unsignierter Vorgang bleibt leer und begründet – keine Platzhalter-Signatur', tt.filter((z) => !bonIds.includes(z.BON_ID)).every((z) => z.TSE_TA_SIG === '' && z.TSE_ID === '' && /Keine TSE-Signatur/.test(z.TSE_TA_FEHLER)));
  const voll = K.baue({ ...basis(), tse: { signaturen: ids.map(sig), stamm: [stamm] } });
  pr('Alle Vorgänge signiert + Stammdaten da: kein TSE-Befund mehr', !voll.bericht.befunde.some((q) => /^TSE-/.test(q.code)) && voll.bericht.zahlen.signiert === ids.length);
  const ohne = K.baue({ ...basis(), tse: { signaturen: ids.map(sig), stamm: [{ tseSeriennummer: 'SERIE-A', zeitformat: 'unixTime' }] } }), q = ohne.bericht.befunde.find((y) => y.code === 'TSE-STAMMDATEN-FEHLEN');
  pr('Fehlende TSE-Stammdaten: Fehler nennt die Felder, nichts wird erfunden', q?.stufe === 'fehler' && /Signaturalgorithmus/.test(q.text) && /öffentlicher Schlüssel/.test(q.text) && /Zertifikat/.test(q.text) && !/Zeitformat/.test(q.text) && csv(ohne.dateien.find((d) => d.name === 'tse.csv').text).zeilen.every((z) => z.TSE_PUBLIC_KEY === '' && z.TSE_SERIAL === 'SERIE-A') && ohne.bericht.status === 'unvollstaendig');
  pr('Unbrauchbare Signatur-Datensätze (ohne Signatur/Seriennummer) zählen nicht als signiert', K.baue({ ...basis(), tse: { signaturen: [{ transactionId: bonIds[0], tseSeriennummer: 'X' }, { transactionId: bonIds[1], signatur: 'S' }] } }).bericht.zahlen.signiert === 0);
  pr('Ohne TSE wie bisher: tse.csv leer, TSE-FEHLT für alle Vorgänge', csv(D['tse.csv']).zeilen.length === 0 && b.befunde.find((y) => y.code === 'TSE-FEHLT')?.anzahl === ids.length && b.zahlen.signiert === 0);
}

console.log('— Steuersatz am Bon (Kasse ab r122) —');
{
  // Alle Zeilen tragen 7 %, obwohl der Artikelstamm 19 % sagt: der Bon gilt, der Stamm wird nicht gefragt.
  const mitSatz = (q) => ({ ...q, items: (q.items || []).map((i) => (i.discountLine || i.voucherCredit ? i : { ...i, taxRate: 7 })) });
  const x = K.baue({ ...basis(), bons: F.BONS.map(mitSatz) }), L = csv(x.dateien.find((d) => d.name === 'lines.csv').text).zeilen, L0 = csv(D['lines.csv']).zeilen;
  const vat = csv(x.dateien.find((d) => d.name === 'lines_vat.csv').text).zeilen, vat0 = csv(D['lines_vat.csv']).zeilen;
  const zaehl = (z, s) => z.filter((v) => v.UST_SCHLUESSEL === s).length, w = (y) => y.bericht.befunde.find((q) => q.code === 'STEUERSATZ-AUS-STAMMDATEN')?.anzahl || 0;
  pr('Steuersatz am Bon schlägt den Artikelstamm (mehr Schlüssel 2, weniger Schlüssel 1)', L.filter((z) => z.GV_TYP !== 'Rabatt').length === L0.filter((z) => z.GV_TYP !== 'Rabatt').length && zaehl(vat, '2') > zaehl(vat0, '2') && zaehl(vat, '1') < zaehl(vat0, '1'), `7 %: ${zaehl(vat0, '2')} -> ${zaehl(vat, '2')}, 19 %: ${zaehl(vat0, '1')} -> ${zaehl(vat, '1')}`);
  pr('Warnung „Steuersatz aus heutigem Artikelstamm“ zählt diese Zeilen nicht mehr', w(x) < w({ bericht: b }), `${w({ bericht: b })} -> ${w(x)}`);
  const u = (y) => y.bericht.befunde.find((q) => q.code === 'STEUERSATZ-UNBEKANNT')?.anzahl || 0;
  pr('Artikel, der im Stamm fehlt, ist mit Satz am Bon nicht mehr „unbekannt“', u(x) <= u({ bericht: b }), `${u({ bericht: b })} -> ${u(x)}`);
  const pk = K.baue({ ...basis(), bons: [{ ...F.BONS[0], items: [{ id: 'paket-x', name: 'Paket', qty: 1, price: 5, lineTotal: 5, components: [{ id: 'a', taxRate: 19 }, { id: 'b', taxRate: 7 }] }, { id: 'paket-y', name: 'Paket 2', qty: 1, price: 5, lineTotal: 5, components: [{ id: 'a', taxRate: 7 }, { id: 'b', taxRate: 7 }] }], due: 10, total: 10, given: 10, change: 0 }] });
  const pv = csv(pk.dateien.find((d) => d.name === 'lines_vat.csv').text).zeilen.map((v) => v.UST_SCHLUESSEL);
  const pf = K.baue({ ...basis(), artikel: [], bons: [{ ...F.BONS[0], depositRule: 'automatic', items: [{ id: 'x19', name: 'Glühwein', qty: 1, price: 3.5, lineTotal: 5.5, taxRate: 19, deposits: [{ id: 'glass', price: 2, taxRate: 19 }] }, { id: 'x7', name: 'Eintopf', qty: 1, price: 5, lineTotal: 7, taxRate: 7, deposits: [{ id: 'teller', price: 2, taxRate: 7 }] }], due: 12.5, total: 12.5, given: 12.5, change: 0 }] });
  const pl = csv(pf.dateien.find((d) => d.name === 'lines.csv').text).zeilen, plv = csv(pf.dateien.find((d) => d.name === 'lines_vat.csv').text).zeilen;
  const pfandZeilen = pl.filter((z) => z.GV_TYP === 'Pfand').map((z) => plv.find((v) => v.BON_ID === z.BON_ID && v.POS_ZEILE === z.POS_ZEILE)?.UST_SCHLUESSEL);
  pr('Pfand folgt der Ware: Glaspfand Schlüssel 1 (19 %), Geschirrpfand Schlüssel 2 (7 %) – ohne Artikelstamm', pfandZeilen.length === 2 && pfandZeilen.includes('1') && pfandZeilen.includes('2') && !pf.bericht.befunde.some((q) => q.code === 'STEUERSATZ-AUS-STAMMDATEN'), pfandZeilen.join(','));
  pr('Paket mit gemischten Sätzen bleibt „nicht ermittelbar“ (7), mit gleichen Sätzen der Satz', pv.includes('7') && pv.includes('2'), pv.join(','));
}

console.log('— Einbindung —');
const M = require('../pc-manager/kc-dsfinvk-export.js');
const html = lies('pc-manager/index.html');
pr('PC-Manager: Menüpunkt, Ansicht, Kern, Vorgabe und Modul eingebunden', html.includes('data-view="dsfinvk">Finanzamt-Export (DSFinV-K)</button>') && html.includes('data-view-panel="dsfinvk"') && html.includes('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js') && html.includes('../cores/dsfinvk-export-core/dsfinvk-export-core.js?build=' + K.VERSION) && html.includes('kc-dsfinvk-export.js?build=' + M.VERSION) && html.includes('kc-dsfinvk-export.css'));
pr('Vorgabe/Kern stehen vor dem Modul', html.indexOf('dsfinvk-vorgabe-2-4.js') < html.indexOf('dsfinvk-export-core.js?build') && html.indexOf('dsfinvk-export-core.js?build') < html.indexOf('<script src="kc-dsfinvk-export.js'));
const mDaten = { sales: [{ transactionId: 'b01', bon: '000001', items: [], total: 16.5 }, { transactionId: 'nurManager', items: [] }], closings: F.ABSCHLUESSE, articles: F.ARTIKEL, settings: { clubName: 'Musterverein e. V.', clubStreet: 'Marktplatz 1', clubZip: '12345', clubCity: 'Musterstadt', taxNumber: '123/4567/8901', eventName: 'Weihnachtsmarkt' }, trinkgeld: [], entnahmen: [] };
const mitDienst = M.eingabe(mDaten, { bons: F.BONS, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN }, F.VON, F.BIS), ohneDienst = M.eingabe(mDaten, null, F.VON, F.BIS);
pr('Datenquelle: vollständiger Bon des Dienstes geht vor, fehlende kommen aus dem PC-Manager', mitDienst.bons.find((x) => x.transactionId === 'b01').recordHash === 'h-b01' && mitDienst.bons.some((x) => x.transactionId === 'nurManager') && /vollständige Bons/.test(mitDienst.quelle));
pr('Dienst nicht erreichbar: Speicher des PC-Managers, sichtbar als „gekürzt“ benannt', ohneDienst.bons === mDaten.sales && /gekürzte Bons/.test(ohneDienst.quelle));
pr('Unternehmensangaben kommen aus den Einstellungen', JSON.stringify(mitDienst.unternehmen) === JSON.stringify({ name: 'Musterverein e. V.', strasse: 'Marktplatz 1', plz: '12345', ort: 'Musterstadt', land: 'DEU', steuernummer: '123/4567/8901', ustId: '', standort: 'Weihnachtsmarkt' }));
pr('Modul liest nur (kein Schreiben in den Dienst, kein localStorage)', !/method:\s*['"]POST/.test(lies('pc-manager/kc-dsfinvk-export.js')) && !/localStorage/.test(lies('pc-manager/kc-dsfinvk-export.js').replace(/\/\/.*$/gm, '')));

console.log('— Steuernummer in PC-Manager und Kasse —');
for (const o of ['pc-manager', 'schulung/pc-manager']) {
  const h = lies(o + '/index.html'), a = lies(o + '/app.js');
  pr(`${o}: Felder Steuernummer, USt-IdNr., Straße, PLZ, Ort in den Einstellungen`, ['sTaxNumber', 'sVatId', 'sClubStreet', 'sClubZip', 'sClubCity'].every((id) => h.includes(`id="${id}"`)) && /<label>Steuernummer<input id="sTaxNumber" maxlength="20"/.test(h));
  pr(`${o}: wird geladen, gespeichert (Länge laut DSFinV-K) und geht mit den Einstellungen an die Kasse`, a.includes('["sTaxNumber","taxNumber",20]') && a.includes('for(const [id,k] of KC_FISKAL_FELDER)if(el(id))el(id).value=settings[k]||"";') && a.includes('KC_FISKAL_FELDER.filter(([id])=>el(id)).map(([id,k,max])=>[k,cleanText(el(id).value,max)])') && /format:"KC_POS_CONFIG"[^;]*settings:(window\.KCKassenEinstellungen\()?\{\.\.\.settings,/.test(a));
}
for (const o of ['pos', 'schulung/pos']) {
  const h = lies(o + '/index.html'), a = lies(o + '/app.js');
  const feld = h.indexOf('id="taxNumberSetting"'), hinweis = h.lastIndexOf('nur nach Servicefreigabe-Anmeldung sichtbar', feld), fiskal = h.indexOf('id="fiscalModeSelect"');
  pr(`${o}: Feld „Steuernummer“ in den verdeckten Stammdaten (Servicefreigabe), vor dem Fiskalmodus`, feld > 0 && hinweis > 0 && feld - hinweis < 800 && feld < fiskal && /<span>Steuernummer<\/span><input id="taxNumberSetting" maxlength="20"/.test(h));
  pr(`${o}: Vorgabe leer, laden, speichern, Übernahme aus der PC-Manager-Konfiguration`, a.includes('taxNumber:"",fiscalMode:"off"') && a.includes('if(el("taxNumberSetting"))el("taxNumberSetting").value=state.master.taxNumber||"";') && a.includes('taxNumber:el("taxNumberSetting")?safeText(el("taxNumberSetting").value,20):(state.master.taxNumber||""),') && a.includes('taxNumber:safeText(sourceSettings.taxNumber??state.master.taxNumber??"",20),'));
}
pr('Kasse: der Bon-Datensatz bleibt unverändert (Steuernummer steht nicht am Bon)', !/taxNumber/.test(lies('pos/app.js').slice(lies('pos/app.js').indexOf('async function completeSale'), lies('pos/app.js').indexOf('rec.recordHash=await sha256Hex(canonicalTransaction(rec));rows.push(rec);\n'))));

console.log(f ? `\n${f} FEHLER` : '\nAlles in Ordnung.');
process.exit(f ? 1 : 0);
