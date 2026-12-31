/* H7 (r205, KC-KASSE-EINZELBUCHUNG): Gutscheinverkauf und Wechselgeld-Einlage als eigene Buchung, Kaufbeleg für den Kunden.
   Aufruf: node tests/r205-einzelbuchung.test.cjs
   Teil 1 prüft den Finanzamt-Export (Kern), Teil 2 die Kasse im Browser: Meldung, Abschluss, Beleg, Übung, ohne Verbindung. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs'), pr = H.pruefer(6);
const V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js'), K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js');
const csv = (r, d) => { const z = (r.dateien.find((x) => x.name === d)?.text || '').split('\r\n').filter(Boolean).map((l) => l.split(';').map((f) => f.replace(/^"|"$/g, ''))); return z.slice(1).map((t) => Object.fromEntries(z[0].map((k, i) => [k, t[i]]))); };
const zahl = (s) => Number(String(s).replace(',', '.')), summe = (l, f) => +l.reduce((s, z) => s + zahl(z[f]), 0).toFixed(2);
const code = (r, c) => r.bericht.befunde.find((b) => b.code === c);
const U = { name: 'Test', strasse: 'Weg 1', plz: '12345', ort: 'Ort', steuernummer: '1' };
const baue = (e) => K.baue({ vorgabe: V, bons: [], artikel: [], unternehmen: U, jetzt: '2026-12-20T20:00:00Z', ...e });

console.log('— Finanzamt-Export —');
{
  const lang = 'KURZCODE-219999900011223344-2026-12-20';
  const gutscheine = [{ kcArt: 'gutschein', id: 'gs:A', code: 'A', amount: 20, time: '2026-12-20T11:00:00Z', registerId: 'KASSE-01' }, { kcArt: 'gutschein', id: 'gs:B', code: 'B', amount: 10, time: '2026-12-20T11:05:00Z', registerId: 'KASSE-01' },
    { kcArt: 'gutschein', id: 'gx:B', code: 'B', amount: -10, time: '2026-12-20T11:06:00Z', registerId: 'KASSE-01' }];
  const einlagen = [{ kcArt: 'einlage', id: `wg:${lang}@KASSE-01`, vorgang: 'anfangsbestand', amount: 100, time: '2026-12-20T09:00:00Z', registerId: 'KASSE-01' }, { kcArt: 'einlage', id: `wg:${lang}1@KASSE-01`, vorgang: 'nachfuellung', amount: 50, time: '2026-12-20T12:00:00Z', registerId: 'KASSE-01' }];
  const ab = { closingId: 'c1', registerId: 'KASSE-01', businessDate: '2026-12-20', createdAt: '2026-12-20T19:00:00Z', periodEnd: '2026-12-20T19:00:00Z', transactionCount: 0, cashIn: 150, voucherSalesCash: 20 };
  const neu = { ...ab, einzelBuchungen: { gutscheine: 3, einlagen: 2 } };
  const r = baue({ abschluesse: [neu], gutscheine: [...gutscheine, gutscheine[0]], einlagen });
  const z = csv(r, 'lines.csv'), t = csv(r, 'transactions.csv');
  pr('Jeder Vorgang steht einmal im Export (doppelt gemeldet zählt einmal)', t.length === 5, t.length);
  pr('Arten: MehrzweckgutscheinKauf, Anfangsbestand, Einzahlung', ['MehrzweckgutscheinKauf', 'Anfangsbestand', 'Einzahlung'].every((g) => z.some((x) => x.GV_TYP === g)), z.map((x) => x.GV_TYP).join());
  pr('Gutscheinnummer steht in der Zeile', z.filter((x) => x.GUTSCHEIN_NR === 'B').length === 2);
  pr('Bar-Summe = Einlagen + Gutscheine des Abschlusses', summe(csv(r, 'payment.csv'), 'Z_ZAHLART_BETRAG') === 170, summe(csv(r, 'payment.csv'), 'Z_ZAHLART_BETRAG'));
  pr('Kein Umsatz, keine Bons', r.bericht.zahlen.umsatz === 0 && r.bericht.abschluesse[0].bons === 0);
  pr('Lange Kennungen: höchstens 40 Zeichen und trotzdem eindeutig', new Set(t.map((x) => x.BON_ID)).size === 5 && t.every((x) => x.BON_ID.length <= 40));
  pr('Kein Befund „nur als Summe“, keine Abweichung', !code(r, 'NUR-ALS-SUMME') && !code(r, 'EINZELBUCHUNG-ABWEICHUNG'));
  pr('Steuerliche Einordnung bleibt sichtbar offen', code(r, 'EINORDNUNG-OFFEN')?.anzahl === 5);
  const alt = baue({ abschluesse: [ab], gutscheine, einlagen });
  pr('Älterer Abschluss bleibt, wie er ist: Befund „nur als Summe“, keine Vorgänge', code(alt, 'NUR-ALS-SUMME')?.anzahl === 1 && alt.bericht.zahlen.belege === 0 && !code(alt, 'BELEG-OHNE-ABSCHLUSS'));
  const fehlt = baue({ abschluesse: [neu], gutscheine, einlagen: einlagen.slice(0, 1) });
  pr('Fehlt ein Vorgang, meldet der Export die Abweichung als Fehler', code(fehlt, 'EINZELBUCHUNG-ABWEICHUNG')?.stufe === 'fehler' && /Wechselgeld/.test(code(fehlt, 'EINZELBUCHUNG-ABWEICHUNG').text));
  const null0 = baue({ abschluesse: [{ ...neu, cashIn: 0, voucherSalesCash: 0, einzelBuchungen: { gutscheine: 2, einlagen: 0 } }] });
  pr('Auch Verkauf und Storno mit Summe 0 fallen auf, wenn sie fehlen', !!code(null0, 'EINZELBUCHUNG-ABWEICHUNG'));
  pr('TSE-Vorgangsdaten: Gutschein mit Betrag, Einlage ohne (Einordnung offen)', K.vorgangsdaten('gutschein', gutscheine[0]) === 'Beleg^0.00_0.00_0.00_0.00_20.00^20.00:Bar' && K.vorgangsdaten('einlage', einlagen[0]) === null, K.vorgangsdaten('gutschein', gutscheine[0]));
}
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Export holt beide Arten vom Manager-Dienst`, /kcArt === 'gutschein'/.test(H.lies(d + '/kc-dsfinvk-export.js')) && /kcArt === 'einlage'/.test(H.lies(d + '/kc-dsfinvk-export.js')));
pr('Rechner lädt das Modul nicht', !H.lies('rechner/index.html').includes('kc-einzelbuchung.js'));

const post = [], netz = { an: true };
const vorher = (ctx) => ctx.route(/\/kc-sync-record-event(\?.*)?$/, (q) => { if (!netz.an) return q.abort(); try { post.push(JSON.parse(q.request().postData())); } catch (e) { /* */ } return q.fulfill({ status: 200, contentType: 'application/json', body: '{"recorded":true}' }); });
const einzel = () => post.map((x) => x.payload).filter((x) => x && (x.kcArt === 'gutschein' || x.kcArt === 'einlage'));
const bis = async (f, ms = 12000) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };

(async () => {
  await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    post.length = 0; netz.an = true;
    const gleich = (n) => bis(() => new Set(einzel().map((x) => x.id)).size >= n);
    const c1 = await p.evaluate(() => { const g = KCGutschein.ausstellen(25, 'gutschein'); const b = KCGutschein.ausstellen(10, 'gutschein'); KCGutschein.stornieren(b.code, 'Test');
      // Einlage auf dem üblichen Weg: geprüfte Bargeldübergabe
      const einlage = (type, total, id) => { const q = { format: 'KC_CASH_TRANSFER', version: 4, transferId: id, time: new Date().toISOString(), effectiveDate: localBusinessDate(), breakdown: { [total]: 1 }, looseTotal: total, rollTotal: 0, total, note: '', registerId: state.master.registerId, type }; q.checksum = checksumObject(q); return applyCashPayload('KCASH1:' + btoa(unescape(encodeURIComponent(JSON.stringify(q)))), 'test'); };
      window.__einlage = einlage; einlage('opening', 100, 'uebergabe-1'); return { a: g.code, b: b.code }; });
    await gleich(4); let e = einzel();
    pr(`${seite}: Verkauf, zweiter Verkauf, Storno und Einlage einzeln gemeldet`, ['gs:' + c1.a, 'gs:' + c1.b, 'gx:' + c1.b, 'wg:uebergabe-1@KASSE-01'].every((id) => e.some((x) => x.id === id)), e.map((x) => `${x.id} ${x.amount}`).join(' | '));
    pr(`${seite}: Beträge mit Vorzeichen, Weg wie Trinkgeld (Art „sale“)`, e.find((x) => x.id === 'gx:' + c1.b)?.amount === -10 && post.filter((x) => x.payload?.kcArt === 'einlage').every((x) => x.type === 'sale'));
    const vor = einzel().length; await p.evaluate(async () => { await KCEinzelbuchung.pruefen(); await KCEinzelbuchung.pruefen(); });
    pr(`${seite}: nichts wird ein zweites Mal gemeldet`, einzel().length === vor, `${vor} → ${einzel().length}`);

    netz.an = false; await p.evaluate(() => { __einlage('topup', 50, 'uebergabe-2'); }); await p.waitForTimeout(900);
    const wartet = await p.evaluate(() => JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]').some((x) => x.payload?.id === 'wg:uebergabe-2@KASSE-01'));
    netz.an = true; await p.waitForTimeout(4000); await p.evaluate(() => KCSyncNachreichen.reicheNach()); await gleich(5);
    pr(`${seite}: ohne Verbindung vorgemerkt, danach nachgereicht`, wartet && einzel().some((x) => x.id === 'wg:uebergabe-2@KASSE-01'));

    const u = await p.evaluate(async () => { state.master.trainingMode = true; const g = KCGutschein.ausstellen(77, 'gutschein'); await new Promise((r) => setTimeout(r, 600)); await KCEinzelbuchung.pruefen(); state.master.trainingMode = false; return { t: g.training, drin: KCEinzelbuchung.alle().some((x) => x.code === g.code) }; });
    pr(`${seite}: Übungs-Gutschein wird nie gemeldet`, u.t === true && !u.drin && !einzel().some((x) => x.amount === 77));

    const s = await p.evaluate(async () => { const x = closingSnapshot(), r = createClosing(); const q = window.KCQrCode.zeichne(document.createElement('canvas'), r.code, 260); return { x: { cashIn: x.cashIn, gs: x.voucherSalesCash, soll: x.expectedCash, umsatz: x.totalSales }, a: r.payload, stimmt: checksumObject(r.payload) === r.payload.checksum, qr: q.ok, n: KCEinzelbuchung.alle().length }; });
    pr(`${seite}: Abschluss nennt 3 Gutschein-Vorgänge und 2 Einlagen`, s.a.einzelBuchungen?.gutscheine === 3 && s.a.einzelBuchungen?.einlagen === 2, JSON.stringify(s.a.einzelBuchungen));
    pr(`${seite}: Soll und Umsatz unverändert (150 + 25 = 175, Umsatz 0)`, s.x.cashIn === 150 && s.x.gs === 25 && s.x.soll === 175 && s.x.umsatz === 0, JSON.stringify(s.x));
    pr(`${seite}: Prüfsumme stimmt, Abschluss-QR-Code bleibt darstellbar`, s.stimmt && s.qr === true);
    const l = einzel(), r = baue({ abschluesse: [s.a], gutscheine: l.filter((x) => x.kcArt === 'gutschein'), einlagen: l.filter((x) => x.kcArt === 'einlage') });
    pr(`${seite}: ganzer Weg – Meldungen der Kasse passen im Export genau zum Abschluss`, r.bericht.zahlen.belege === 5 && !code(r, 'EINZELBUCHUNG-ABWEICHUNG') && !code(r, 'NUR-ALS-SUMME') && !code(r, 'BELEG-OHNE-ABSCHLUSS'), r.bericht.befunde.map((b) => b.code).join());

    // Erster Start nach dem Update: Abgeschlossenes bleibt, nur der offene Tag wird gemeldet
    const erst = await p.evaluate(async () => { localStorage.removeItem('kc_einzelbuchung_gemeldet_v1'); await new Promise((f) => setTimeout(f, 20)); const g = KCGutschein.ausstellen(5, 'gutschein'); return g.code; });
    const n0 = einzel().length; await p.waitForTimeout(1500); const dazu = einzel().slice(n0).map((x) => x.id);
    pr(`${seite}: erster Start meldet nur Vorgänge nach dem letzten Abschluss`, dazu.length >= 1 && dazu.every((x) => x === 'gs:' + erst), dazu.join());

    // Kaufbeleg: über die Bedienung ausstellen, Druckfenster mitlesen
    const b = await p.evaluate(async () => {
      state.master.clubStreet = 'Teststraße 1'; let html = ''; window.open = () => ({ document: { write: (h) => { html += h; }, close() {} }, print() {} });
      const da = new Set(KCGutschein.alle().map((g) => g.code)); KCGutscheinUI.oeffne(); document.getElementById('gsFreiBetrag').value = '12,50'; document.getElementById('gsAusstellen').click();
      await new Promise((f) => setTimeout(f, 200)); const ja = document.querySelector('#confirmDialog[open] #confirmAction'); ja?.click(); await new Promise((f) => setTimeout(f, 500));
      const g = KCGutschein.alle().find((x) => !da.has(x.code)), erstes = html; html = '';
      KCGutscheinUI.zeichneListe(); document.querySelector(`[data-gs-beleg="${g?.code}"]`)?.click(); await new Promise((f) => setTimeout(f, 100));
      return { code: g?.code, erstes, nach: html, knopf: ja?.id || '' };
    });
    const teil = b.erstes.slice(b.erstes.indexOf('<section class="kaufbeleg">'));
    pr(`${seite}: mit dem Gutschein kommt immer der Kaufbeleg`, !!b.code && b.erstes.includes('>GUTSCHEIN<') && teil.startsWith('<section') && [b.code, '12,50', 'Bar', 'Teststraße 1', 'KASSE-01', 'Beleg Gutscheinkauf', 'kein Gutschein'].every((x) => teil.includes(x)), b.code + ' ' + b.knopf);
    pr(`${seite}: Beleg auf eigener Seite, ohne QR-Code, kein TSE-Block ohne TSE`, /@media print\{\.kaufbeleg\{break-before:page/.test(b.erstes) && !/<img/.test(teil) && !/class="tse"/.test(teil));
    pr(`${seite}: Nachdruck ist eine KOPIE und enthält keinen zweiten Gutschein`, b.nach.includes('KOPIE – Nachdruck') && !b.nach.includes('>GUTSCHEIN<') && !/<img/.test(b.nach) && b.nach.includes(b.code));
    pr(`${seite}: Druckseite ist vollständig aufgebaut`, await p.evaluate((h) => { const d = new DOMParser().parseFromString(h, 'text/html'); return d.querySelectorAll('.kaufbeleg').length === 1 && !!d.querySelector('.kc-bon-zurueck') && !d.querySelector('.qr'); }, b.nach));

    // TSE eingeschaltet: Gutschein und Einlage werden angestoßen, der Beleg nennt einen Ausfall
    const t = await p.evaluate(async () => {
      state.master.tseEntwicklungAktiv = true; const g = KCGutschein.ausstellen(8, 'gutschein'); __einlage('topup', 30, 'uebergabe-3'); await new Promise((f) => setTimeout(f, 900));
      const o = [KCTseRelay.status('gs:' + g.code), KCTseRelay.status('wg:uebergabe-3@KASSE-01')].map((x) => x?.status || null), alt = KCTseRelay.status('wg:uebergabe-1@KASSE-01'); state.master.tseEntwicklungAktiv = false; return { o, alt: alt?.status || null };
    });
    pr(`${seite}: mit TSE werden neue Vorgänge angestoßen, alte nicht`, t.o.every(Boolean) && !t.alt, JSON.stringify(t));
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  }, { vorher });

  post.length = 0; netz.an = true;
  await H.mitKasse(['schulung/pos'], async (p) => {
    await p.evaluate(async () => { KCGutschein.ausstellen(33, 'gutschein'); await new Promise((r) => setTimeout(r, 800)); await KCEinzelbuchung.pruefen(); });
    pr('Schulungskasse, wie ausgeliefert: es geht nichts hinaus', einzel().length === 0, einzel().length);
  }, { vorher, uebung: true });
  pr.ende();
})().catch((e) => { console.error(e); process.exit(1); });
