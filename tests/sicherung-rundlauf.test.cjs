/* KC-KASSE-SICHERUNG-RUNDLAUF (18.12.2026, Prüfung Punkte 7 und 8): Die Vollsicherung der Kasse lässt sich wirklich zurückspielen.
   Vorher: die Sicherung bettet alle Artikelbilder ein (rund 40 MB); beim Zurückspielen liefen sie in den kleinen Browser-Speicher,
   der Vorgang brach ohne Meldung ab – BEVOR die Verkäufe geschrieben waren: 0 Bons, 0 Abschlüsse.
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre), über den echten Weg „Datei wählen → Wiederherstellen“:
   - Gerät A: Verkäufe + Abschluss, Sicherung erzeugen; Gerät B (frisch): Datei einlesen, wiederherstellen
   - Verkäufe, Abschluss, Kassenkennung und nächste Bonnummer sind da – auch nach einem Neustart
   - Artikel sind da, Bilder zeigen auf die Programmdateien; der Browser-Speicher bleibt klein
   - scheitert ein Teil (Speicher voll), kommt eine sichtbare Meldung, und die Verkäufe sind trotzdem da */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8967); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-sicherung-'));
  const kasse = async (seite, registerId) => {
    const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.addInitScript((id) => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: id, registerName: id, pinLockEnabled: false })); }, registerId);
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(600);
    return { c, p, js };
  };
  const stelleWiederHer = async (k, datei) => {
    await k.p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); state.role = 'superadmin'; });
    await k.p.setInputFiles('#backupImportFile', datei);
    await k.p.waitForFunction(() => !document.getElementById('applyBackupImport').disabled, null, { timeout: 60000 });
    await k.p.evaluate(() => { state.role = 'superadmin'; document.getElementById('applyBackupImport').click(); });
    await k.p.waitForTimeout(300);
    await k.p.evaluate(() => document.getElementById('confirmAction').click());
    await k.p.waitForTimeout(2500);
    return k.p.evaluate(() => ({ titel: document.getElementById('messageTitle')?.textContent || '', text: document.getElementById('messageText')?.textContent || '', offen: document.getElementById('messageDialog')?.open }));
  };
  const stand = (k) => k.p.evaluate(() => ({
    bons: readTransactions().length, bonNummern: readTransactions().map((t) => t.bon).join(','), abschluesse: JSON.parse(localStorage.getItem(CLOSING_KEY) || '[]').length,
    registerId: state.master.registerId, nextBon: state.master.nextBon, artikel: PRODUCTS.length,
    bilderAusProgramm: PRODUCTS.filter((x) => /^assets\//.test(x.image)).length, eingebettet: PRODUCTS.filter((x) => x.embeddedImage || /^data:/.test(x.image)).length,
    soll: closingSnapshot().expectedCash, wechselgeld: JSON.parse(localStorage.getItem('kc_cash_movements') || '[]').length, trinkgeld: JSON.parse(localStorage.getItem('kc_tip_records') || '[]').length,
    spenden: JSON.parse(localStorage.getItem('kc_donation_records') || '[]').length, gutscheine: JSON.parse(localStorage.getItem('kc_vouchers_v1') || '[]').length, zaehler: Number(localStorage.getItem('kc_voucher_zaehler_v1') || 0),
    konto: JSON.parse(localStorage.getItem('kc_account_events_v029') || '[]').length, altlast: localStorage.getItem('kc_cash_used_transfers'),
    speicherKB: Math.round(Object.keys(localStorage).reduce((sum, key) => sum + key.length + (localStorage.getItem(key) || '').length, 0) / 1024),
  }));
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const a = await kasse(seite, 'KASSE-01');
      const quelle = await a.p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const verkauf = async (id, k) => { state.cart = []; for (let i = 0; i < k; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); };
        await verkauf('grot', 2); await verkauf('gruenkohl', 1); createClosing({}); await verkauf('grot', 1);
        // Punkt 8: Geld, das nicht in den Bons steht - Wechselgeld, Trinkgeld, Spende, Gutschein, Kontobuchung (nach dem Abschluss, zählt also zum Soll)
        const jetzt = new Date().toISOString(), reg = state.master.registerId;
        localStorage.setItem('kc_cash_movements', JSON.stringify([{ id: 'm1', type: 'opening', amount: 150, registerId: reg, time: jetzt, importedAt: jetzt, effectiveDate: jetzt.slice(0, 10) }]));
        localStorage.setItem('kc_tip_records', JSON.stringify([{ id: 't1', amount: 2.5, registerId: reg, time: jetzt, payment: 'cash' }]));
        localStorage.setItem('kc_donation_records', JSON.stringify([{ id: 'd1', amount: 1, registerId: reg, time: jetzt }]));
        localStorage.setItem('kc_vouchers_v1', JSON.stringify([{ nummer: 'GS-2026-1-0007-00', betrag: 20, rest: 20 }]));
        localStorage.setItem('kc_voucher_zaehler_v1', '7');
        localStorage.setItem('kc_account_events_v029', JSON.stringify([{ id: 'k1', amount: 12, registerId: reg, time: jetzt }]));
        const backup = await baueVollsicherung();
        return { text: JSON.stringify(backup), version: backup.formatVersion, bons: backup.transactions.length, abschluesse: backup.closings.length, nextBon: state.master.nextBon, artikel: PRODUCTS.length, soll: closingSnapshot().expectedCash };
      });
      const datei = path.join(tmp, `${seite.replace('/', '_')}.kcbak`); fs.writeFileSync(datei, quelle.text);
      pr(`${seite}: Sicherung erzeugt (3 Verkäufe, 1 Abschluss, ${(quelle.text.length / 1048576).toFixed(1)} MB)`, quelle.bons === 3 && quelle.abschluesse === 1);
      pr(`${seite}: Sicherung hat Format 6 mit Geld-Ablagen`, quelle.version === 6 && /"geldAblagen"/.test(quelle.text.slice(-200000)) || quelle.text.includes('"geldAblagen"'), String(quelle.version));
      await a.c.close();
      // frisches Gerät B
      const k = await kasse(seite, 'KASSE-02');
      const vorher = await stand(k);
      const meldung = await stelleWiederHer(k, datei);
      const nach = await stand(k);
      pr(`${seite}: Meldung „Backup wiederhergestellt“`, /wiederhergestellt/i.test(meldung.titel), `${meldung.titel} · ${meldung.text}`.slice(0, 140));
      pr(`${seite}: Verkäufe und Abschluss sind da (vorher: 0 Bons, 0 Abschlüsse)`, vorher.bons === 0 && nach.bons === 3 && nach.abschluesse === 1, JSON.stringify({ bons: nach.bons, abschluesse: nach.abschluesse }));
      pr(`${seite}: Kassenkennung und nächste Bonnummer aus der Sicherung`, nach.registerId === 'KASSE-01' && nach.nextBon === quelle.nextBon, `${nach.registerId} · ${nach.nextBon}`);
      pr(`${seite}: Artikel da, Bilder zeigen auf die Programmdateien, nichts eingebettet im Speicher`, nach.artikel === quelle.artikel && nach.eingebettet === 0 && nach.bilderAusProgramm === nach.artikel, JSON.stringify({ artikel: nach.artikel, ausProgramm: nach.bilderAusProgramm, eingebettet: nach.eingebettet }));
      pr(`${seite}: Wechselgeld, Trinkgeld, Spende, Gutschein und Kontobuchung sind zurück`, nach.wechselgeld === 1 && nach.trinkgeld === 1 && nach.spenden === 1 && nach.gutscheine === 1 && nach.konto === 1, JSON.stringify({ w: nach.wechselgeld, t: nach.trinkgeld, s: nach.spenden, g: nach.gutscheine, k: nach.konto }));
      pr(`${seite}: Bargeld-Soll nach dem Zurückspielen wie vorher (${quelle.soll} €)`, quelle.soll > 5.5 && nach.soll === quelle.soll, `vorher ${quelle.soll} · nachher ${nach.soll}`);
      pr(`${seite}: Gutschein-Zähler geht nicht zurück (keine doppelte Nummer)`, nach.zaehler === 7, String(nach.zaehler));
      pr(`${seite}: Browser-Speicher bleibt klein (${nach.speicherKB} KB)`, nach.speicherKB < 1500);
      await k.p.reload(); await k.p.waitForTimeout(3000);
      const neu = await stand(k);
      pr(`${seite}: nach Neustart weiter alles da`, neu.bons === 3 && neu.abschluesse === 1 && neu.registerId === 'KASSE-01' && neu.artikel === quelle.artikel, JSON.stringify({ bons: neu.bons, abschluesse: neu.abschluesse, artikel: neu.artikel }));
      const fk = k.js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x));
      pr(`${seite}: keine JS-Fehler`, !fk.length, fk.join('|').slice(0, 200));
      await k.c.close();
      // Gerät C: das Schreiben der Artikel scheitert (Speicher voll) -> sichtbare Meldung, Verkäufe trotzdem da
      const v = await kasse(seite, 'KASSE-03');
      await v.p.evaluate(() => { const alt = Storage.prototype.setItem; Storage.prototype.setItem = function (key, wert) { if (key === 'kc_products_v050') throw new DOMException('Speicher voll (Test)', 'QuotaExceededError'); return alt.call(this, key, wert); }; });
      const m2 = await stelleWiederHer(v, datei); const s2 = await stand(v);
      pr(`${seite}: scheitert ein Teil, kommt eine sichtbare Meldung`, m2.offen && /unvollständig|fehlgeschlagen/i.test(m2.titel), `${m2.titel} · ${m2.text}`.slice(0, 160));
      pr(`${seite}: die Verkäufe und der Abschluss sind trotzdem zurück`, s2.bons === 3 && s2.abschluesse === 1, JSON.stringify({ bons: s2.bons, abschluesse: s2.abschluesse }));
      await v.c.close();
      // Gerät D: hat schon eigene Geldbelege. Alte Sicherung (ohne Geld-Ablagen) lässt sie stehen; die neue Sicherung ersetzt sie.
      const d = await kasse(seite, 'KASSE-04');
      await d.p.evaluate(() => { localStorage.setItem('kc_tip_records', JSON.stringify([{ id: 'x1', amount: 1 }, { id: 'x2', amount: 1 }])); localStorage.setItem('kc_cash_used_transfers', JSON.stringify(['alt'])); localStorage.setItem('kc_voucher_zaehler_v1', '31'); });
      const alt = JSON.parse(quelle.text); delete alt.geldAblagen; delete alt.checksum; alt.formatVersion = 5;
      alt.checksum = require('crypto').createHash('sha256').update(JSON.stringify(alt)).digest('hex');
      const altDatei = path.join(tmp, `${seite.replace('/', '_')}-alt.kcbak`); fs.writeFileSync(altDatei, JSON.stringify(alt));
      const m3 = await stelleWiederHer(d, altDatei); const s3 = await stand(d);
      pr(`${seite}: alte Sicherung (Version 5) lässt sich weiter einspielen`, /wiederhergestellt/i.test(m3.titel) && s3.bons === 3, `${m3.titel} · ${m3.text}`.slice(0, 120));
      pr(`${seite}: alte Sicherung lässt vorhandene Geldbelege unberührt`, s3.trinkgeld === 2 && s3.altlast === '["alt"]', JSON.stringify({ t: s3.trinkgeld, a: s3.altlast }));
      const m4 = await stelleWiederHer(d, datei); const s4 = await stand(d);
      pr(`${seite}: neue Sicherung ersetzt die Geldbelege vollständig (auch Leeres)`, /wiederhergestellt/i.test(m4.titel) && s4.trinkgeld === 1 && s4.altlast === null, JSON.stringify({ t: s4.trinkgeld, a: s4.altlast }));
      pr(`${seite}: höherer Gutschein-Zähler des Geräts bleibt`, s4.zaehler === 31, String(s4.zaehler));
      await d.c.close();
    }
  } finally { await b.close(); s.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
