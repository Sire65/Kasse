/* KC-KASSE-SICHERUNG-RUNDLAUF (18.12.2026, Prüfung Punkte 7 und 8): Die Vollsicherung der Kasse lässt sich wirklich zurückspielen.
   Vorher: die Sicherung bettet alle Artikelbilder ein (rund 40 MB); beim Zurückspielen liefen sie in den kleinen Browser-Speicher,
   der Vorgang brach ohne Meldung ab – BEVOR die Verkäufe geschrieben waren: 0 Bons, 0 Abschlüsse.
   Geprüft in Kasse und Schulungskasse (ohne echten Server, Netzsperre), über den echten Weg „Datei wählen → Wiederherstellen“:
   - Gerät A: Verkäufe + Abschluss, Sicherung erzeugen; Gerät B (frisch): Datei einlesen, wiederherstellen
   - Verkäufe, Abschluss, Kassenkennung und nächste Bonnummer sind da – auch nach einem Neustart
   - Artikel sind da, Bilder zeigen auf die Programmdateien; der Browser-Speicher bleibt klein
   - scheitert ein Teil (Speicher voll), kommt eine sichtbare Meldung, und die Verkäufe sind trotzdem da */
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
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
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
    speicherKB: Math.round(Object.keys(localStorage).reduce((sum, key) => sum + key.length + (localStorage.getItem(key) || '').length, 0) / 1024),
  }));
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const a = await kasse(seite, 'KASSE-01');
      const quelle = await a.p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const verkauf = async (id, k) => { state.cart = []; for (let i = 0; i < k; i++) addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); state.given = +grossTotal().toFixed(2); await completeSale('cash', { silent: true }); };
        await verkauf('grot', 2); await verkauf('gruenkohl', 1); createClosing({}); await verkauf('grot', 1);
        const backup = await baueVollsicherung();
        return { text: JSON.stringify(backup), bons: backup.transactions.length, abschluesse: backup.closings.length, nextBon: state.master.nextBon, artikel: PRODUCTS.length, soll: closingSnapshot().expectedCash };
      });
      const datei = path.join(tmp, `${seite.replace('/', '_')}.kcbak`); fs.writeFileSync(datei, quelle.text);
      pr(`${seite}: Sicherung erzeugt (3 Verkäufe, 1 Abschluss, ${(quelle.text.length / 1048576).toFixed(1)} MB)`, quelle.bons === 3 && quelle.abschluesse === 1);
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
    }
  } finally { await b.close(); s.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
