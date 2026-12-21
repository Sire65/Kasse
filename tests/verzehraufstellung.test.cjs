/* KC-PCM-VERZEHRAUFSTELLUNG: Rechenweg und Druckseite der Verzehraufstellung für Kundenkonten (ohne Browser).
   Testfall: Weihnachtsmarkt 2026, Konto ACC-STADTMARKETING -> 271,00 EUR (Kasse 1: 243,50 EUR, Kasse 2: 27,50 EUR).
   Aufruf: node tests/verzehraufstellung.test.cjs */
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const kern = require('../cores/sales-import-core/sales-import-core.js');
const F = require('./fixtures/verzehraufstellung-wm2026.js');
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

for (const ordner of ['pc-manager', 'schulung/pc-manager']) {
  console.log(`— ${ordner} —`);
  const V = require(path.join(W, ordner, 'kc-verzehraufstellung.js'));
  // Der PC-Manager speichert Verkäufe verdichtet (KCSalesImportCore) - genau so wird gerechnet.
  const gespeichert = kern.parseStorage(kern.stringifyStorage(F.VERKAEUFE));
  const basis = { sales: gespeichert, closings: F.ABSCHLUESSE, accounts: F.KONTEN, kontoEreignisse: [], kontoId: 'ACC-STADTMARKETING', ...F.ZEITRAUM };
  const d = V.berechne(basis);
  const kasse = (id) => d.pruefung.kassen.find((k) => k.registerId === id) || {};

  pr('Testfall WM 2026: Gesamtbetrag 271,00 €', d.summe === 271, String(d.summe));
  pr('Kasse 1: 243,50 €', kasse('KASSE-01').aufstellung === 243.5, String(kasse('KASSE-01').aufstellung));
  pr('Kasse 2: 27,50 €', kasse('KASSE-02').aufstellung === 27.5, String(kasse('KASSE-02').aufstellung));
  pr('Prüfung: Summe = Kontoumsatz der Tagesabschlüsse', d.pruefung.status === 'ok' && d.pruefung.abschluss === 271 && d.pruefung.differenz === 0, JSON.stringify(d.pruefung));
  pr('Übung, Barverkauf, Personal und Buchung vor dem Zeitraum zählen nicht; Storno hebt sich auf', d.anzahlVorgaenge === 10 && !d.tage.some((t) => t.tag === '2026-12-07' || t.tag === '2026-12-09' || t.tag < '2026-12-04'), `${d.anzahlVorgaenge} · ${d.tage.map((t) => t.tag)}`);
  pr('Titelzeitraum = erster bis letzter Buchungstag', V.titel(d) === 'Verzehraufstellung vom 04.12.2026 bis 12.12.2026', V.titel(d));
  pr('Tagessummen', JSON.stringify(d.tage.map((t) => t.summe)) === '[27.5,7,14,217,5.5]', JSON.stringify(d.tage.map((t) => t.summe)));

  const zehnter = d.tage.find((t) => t.tag === '2026-12-10').zeilen.map((z) => `${z.menge}x${z.name}=${z.betrag}`);
  pr('Gleiche Artikel eines Tages zusammengefasst (2 Bons -> 1 Zeile)', zehnter.includes('20xGrünkohl + Mettwurst=140') && zehnter.includes('10xGlühwein rot=35'), zehnter.join(' | '));
  pr('Glaspfand als eigene Zeile', zehnter.includes('10xGlaspfand=20'), zehnter.join(' | '));
  pr('Glasrückgabe als eigene Zeile (negativ)', zehnter.includes('3xGlasrückgabe=-6'), zehnter.join(' | '));
  pr('Reihenfolge: erst Ware, dann Pfand, dann Rückgabe', zehnter.findIndex((z) => z.includes('Glaspfand')) > zehnter.findIndex((z) => z.includes('Mettwurst=6')) && zehnter[zehnter.length - 1].includes('Glasrückgabe'), zehnter.join(' | '));
  pr('Zuordnung über Tagesabschluss sichtbar benannt (keine Kontobuchung vorhanden)', d.zuordnung.abschluss === 10 && d.nichtZugeordnet.anzahl === 0, JSON.stringify(d.zuordnung));

  // Druckseite
  const opt = { absender: { name: 'Köcheclub Werne' }, empfaenger: { name: 'Stadtmarketing Werne', strasse: 'Konrad-Adenauer-Platz 1', plz: '59368', ort: 'Werne' }, veranstaltung: 'Weihnachtsmarkt Werne 2026', logoUrl: 'assets/kc-kochmuetze-weiss.png', belegdatum: '2026-12-15' };
  const kopf = V.seiteHtml(d, { ...opt, variante: 'kopfbogen' }), neutral = V.seiteHtml(d, { ...opt, variante: 'neutral' });
  const text = (h) => h.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const [name, html] of [['Kopfbogen', kopf], ['neutral', neutral]]) {
    const t = text(html);
    pr(`${name}: Titel, Empfängeradresse, Spalten`, t.includes('Verzehraufstellung vom 04.12.2026 bis 12.12.2026') && t.includes('Stadtmarketing Werne Konrad-Adenauer-Platz 1 59368 Werne') && t.includes('Datum Menge × Artikel Betrag'));
    pr(`${name}: Gesamtbetrag und Bitte um Ausgleich`, t.includes('Gesamtbetrag 271,00 €') && t.includes('Offener Betrag: 271,00 € . Wir bitten um Ausgleich an unseren Kassenwart.'), t.slice(-330));
    pr(`${name}: Zeilen „Menge × Artikel“ und Tagessumme`, t.includes('Do., 10.12.2026 20 × Grünkohl + Mettwurst 140,00 €') && t.includes('10 × Glaspfand 20,00 €') && t.includes('3 × Glasrückgabe −6,00 €') && t.includes('Summe Do., 10.12.2026 217,00 €'));
    pr(`${name}: kein Wort „Rechnung“`, !/rechnung/i.test(html));
    pr(`${name}: keine Bon-Nummern`, !/\bbon\b/i.test(t) && !F.VERKAEUFE.some((x) => html.includes(x.bon) || html.includes(x.transactionId)));
    pr(`${name}: kein Pfand-Hinweis`, !/erstatt|Pfand zurück|Gläser noch offen|bei Rückgabe/i.test(t));
    pr(`${name}: A4`, /@page\s*{\s*size:\s*A4/.test(html));
  }
  pr('Kopfbogen: Weinrot #7a1f2b, Beige, Kochmützen-Logo', kopf.includes('#7a1f2b') && kopf.includes('#ecdfcb') && kopf.includes('<img src="assets/kc-kochmuetze-weiss.png"'));
  pr('Neutral: ohne Logo und ohne Weinrot', !neutral.includes('<img') && !neutral.includes('#7a1f2b') && !neutral.includes('#ecdfcb'));

  // Abweichung muss sichtbar werden
  const falsch = V.berechne({ ...basis, closings: F.ABSCHLUESSE.map((c) => (c.closingId === 'CL-KASSE-01-2026-12-10' ? F.abschluss('KASSE-01', '2026-12-10', 210) : c)) });
  const pt = V.pruefText(falsch);
  pr('Abweichung zum Tagesabschluss wird gemeldet (264,00 statt 271,00)', falsch.pruefung.status === 'abweichung' && falsch.pruefung.differenz === 7 && pt.art === 'abweichung' && pt.text.includes('Abweichung') && pt.text.includes('7,00 €'), pt.text);
  const fehlt = V.berechne({ ...basis, closings: F.ABSCHLUESSE.filter((c) => c.registerId !== 'KASSE-02') });
  pr('Fehlender Tagesabschluss heißt „nicht prüfbar“ – nie „stimmt“', fehlt.pruefung.status === 'unbekannt' && V.pruefText(fehlt).art === 'unbekannt' && V.pruefText(fehlt).text.includes('Kasse 2'), V.pruefText(fehlt).text);
  const ohne = V.berechne({ ...basis, closings: [] });
  pr('Ganz ohne Abschlüsse: nicht prüfbar, Summe bleibt 271,00 €', ohne.pruefung.status === 'unbekannt' && ohne.pruefung.abschluss === null && ohne.summe === 271 && ohne.zuordnung.einzigesKonto === 10);
  const leer = V.berechne({ ...basis, von: '2027-01-01', bis: '2027-01-31' });
  pr('Zeitraum ohne Buchungen: leer, nicht „stimmt“', leer.pruefung.status === 'leer' && leer.summe === 0 && V.pruefText(leer).art === 'unbekannt');

  // Zwei Konten: Zuordnung über die Kontobuchungen der Kasse (kcPostAccount)
  const zweiKonten = [...F.KONTEN, { id: 'ACC-FEUERWEHR', name: 'Feuerwehr Werne' }];
  const fremd = F.bon('KASSE-01', '2026-12-10', '18:30', [F.gkm(2)]);
  const ereignis = (t, id, name) => ({ eventId: 'E-' + t.transactionId, accountId: id, accountName: name, transactionId: t.transactionId, bon: t.bon, amount: t.total, status: 'open', training: false });
  const ereignisse = [...F.KONTO.map((t) => ereignis(t, 'ACC-STADTMARKETING', 'Stadtmarketing Werne')), ereignis(fremd, 'ACC-FEUERWEHR', 'Feuerwehr Werne')];
  const abschl2 = F.ABSCHLUESSE.map((c) => (c.closingId === 'CL-KASSE-01-2026-12-10' ? { ...c, accountSales: 231, accountBreakdown: [{ name: 'Stadtmarketing Werne', amount: 217 }, { name: 'Feuerwehr Werne', amount: 14 }] } : c));
  const mitE = V.berechne({ ...basis, sales: [...F.KONTO, fremd], accounts: zweiKonten, closings: abschl2, kontoEreignisse: ereignisse });
  pr('Zwei Konten, mit Kontobuchungen: Stadtmarketing 271,00 €, geprüft', mitE.summe === 271 && mitE.pruefung.status === 'ok' && mitE.zuordnung.kontobuchung === 8, `${mitE.summe} ${JSON.stringify(mitE.zuordnung)}`);
  const st = F.STOERUNG[4], stRueck = F.STOERUNG[5];
  const mitStorno = V.berechne({ ...basis, sales: kern.parseStorage(kern.stringifyStorage([...F.KONTO, fremd, st, stRueck])), accounts: zweiKonten, closings: abschl2, kontoEreignisse: [...ereignisse, { ...ereignis(st, 'ACC-STADTMARKETING', 'Stadtmarketing Werne'), status: 'void', voidReversalTransactionId: stRueck.transactionId }] });
  pr('Stornierte Kontobuchung: Storno folgt dem Konto, Summe bleibt 271,00 €', mitStorno.summe === 271 && mitStorno.pruefung.status === 'ok' && mitStorno.nichtZugeordnet.anzahl === 0 && mitStorno.zuordnung.kontobuchung === 10, `${mitStorno.summe} ${JSON.stringify(mitStorno.zuordnung)} ${mitStorno.nichtZugeordnet.anzahl}`);
  const feuer = V.berechne({ ...basis, sales: [...F.KONTO, fremd], accounts: zweiKonten, closings: abschl2, kontoEreignisse: ereignisse, kontoId: 'ACC-FEUERWEHR' });
  pr('Zwei Konten: Feuerwehr 14,00 €, geprüft', feuer.summe === 14 && feuer.pruefung.status === 'ok', String(feuer.summe));
  const ohneE = V.berechne({ ...basis, sales: [...F.KONTO, fremd], accounts: zweiKonten, closings: abschl2, kontoEreignisse: [] });
  pr('Zwei Konten an einer Kasse ohne Kontobuchungen: nichts wird geraten, sichtbare Warnung', ohneE.nichtZugeordnet.anzahl === 7 && ohneE.summe === 27.5 && ohneE.pruefung.status === 'abweichung' && ohneE.warnungen.some((w) => w.includes('keinem Konto eindeutig')), `${ohneE.summe} ${ohneE.warnungen[0]}`);
  const amVorgang = V.berechne({ ...basis, sales: [...F.KONTO.map((t) => ({ ...t, accountId: 'ACC-STADTMARKETING' })), { ...fremd, accountId: 'ACC-FEUERWEHR' }], accounts: zweiKonten, closings: abschl2 });
  pr('Konto am Vorgang hat Vorrang', amVorgang.summe === 271 && amVorgang.zuordnung.vorgang === 8);

  // Schlanker Bon ohne Einzelbeträge: Summe stimmt, Rest steht sichtbar da
  const schlank = { kcSchlank: true, transactionId: 'S1', bon: '77', time: '2026-12-05T17:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', type: 'sale', method: 'account-charge', due: 11, total: 11, items: [{ id: 'grot', name: 'Glühwein rot', category: 'Getränke', qty: 2, price: 3.5 }] };
  const s = V.berechne({ sales: [schlank], closings: [F.abschluss('KASSE-01', '2026-12-05', 11)], accounts: F.KONTEN, kontoId: 'ACC-STADTMARKETING', von: '2026-12-05', bis: '2026-12-05' });
  pr('Schlanker Bon: 11,00 € vollständig, Rest als „Weitere Beträge“ + Warnung', s.summe === 11 && s.pruefung.status === 'ok' && s.tage[0].zeilen.some((z) => z.name.startsWith('Weitere Beträge') && z.betrag === 4) && s.warnungen.length === 1, JSON.stringify(s.tage[0].zeilen));
  pr('Ein einzelner Buchungstag: Titel ohne „bis“', V.titel(s) === 'Verzehraufstellung vom 05.12.2026');
  pr('Buchungstag in deutscher Ortszeit', V.tagVon('2026-12-05T23:30:00.000Z') === '2026-12-06' && V.tagVon('2026-12-05T17:00:00.000Z') === '2026-12-05');
  pr('Beträge deutsch geschrieben', V.eur(1234.5) === '1.234,50 €' && V.eur(-6) === '−6,00 €' && V.eur(0.1 + 0.2) === '0,30 €');
}

// Einbindung
const spiegel = (a) => fs.readFileSync(path.join(W, 'pc-manager', a), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pc-manager', a), 'utf8');
pr('Schulungs-PC-Manager hat dasselbe Modul', spiegel('kc-verzehraufstellung.js') && spiegel('kc-verzehraufstellung.css'));
for (const ordner of ['pc-manager', 'schulung/pc-manager']) {
  const html = fs.readFileSync(path.join(W, ordner, 'index.html'), 'utf8'), app = fs.readFileSync(path.join(W, ordner, 'app.js'), 'utf8');
  pr(`${ordner}: Knopf „Verzehraufstellung“ in den Auswertungen`, /<button id="kcVerzehraufstellungBtn"[^>]*>Verzehraufstellung<\/button>/.test(html));
  pr(`${ordner}: Modul und Gestaltung eingebunden (nach dem Verkaufs-Kern)`, html.includes('kc-verzehraufstellung.css?build=1.0.0') && html.indexOf('kc-verzehraufstellung.js?build=1.0.1') > html.indexOf('sales-import-core.js'));
  pr(`${ordner}: Adressfelder am Kundenkonto (Vorgabe Stadtmarketing, überschreibt nichts)`, app.includes('addressStreet:"Konrad-Adenauer-Platz 1",addressZip:"59368",addressCity:"Werne"') && app.includes('if(a[k]===undefined)a[k]=v[k]'));
}
const modul = fs.readFileSync(path.join(W, 'pc-manager/kc-verzehraufstellung.js'), 'utf8');
pr('Modul liest nur – einzige Schreibstelle ist die Adresse am Konto', !/localStorage\.setItem|localStorage\.removeItem|fetch\(|XMLHttpRequest|queueSync/.test(modul) && modul.split('saveAll()').length === 2 && /function adresseSpeichern\(\) \{[\s\S]*?saveAll\(\)/.test(modul));
pr('Feature-ID und Beschreibung vorhanden', modul.includes('KC-PCM-VERZEHRAUFSTELLUNG') && fs.existsSync(path.join(W, 'VERZEHRAUFSTELLUNG.md')));

console.log(f ? `\n${f} FEHLER` : '\nPASS verzehraufstellung: 271,00 € (Kasse 1: 243,50 € · Kasse 2: 27,50 €), Prüfung gegen Tagesabschlüsse, Druckseite');
process.exit(f ? 1 : 0);
