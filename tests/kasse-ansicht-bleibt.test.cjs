'use strict';
// KC-KASSE-ANSICHT-BLEIBT (16.12.2026): Auf einem frisch eingerichteten Gerät fiel die Kasse nach dem ersten Verkauf
// ins alte Layout zurück – die Lämpchen-Reihe verschwand bis zum Neuladen. Die gewählte Ansicht muss nach jedem
// Verkauf stehen bleiben: Normal bleibt Normal (mit Lämpchen), Schmal bleibt Schmal.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  for (const kasse of ['pos', 'schulung/pos']) {
    // Frisches Gerät: leerer Speicher, nichts voreingestellt.
    const c = await b.newContext({ viewport: { width: 1340, height: 800 }, serviceWorkers: 'block' });
    const s = await c.newPage(); const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
    await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
    await s.goto(`${basis}/${kasse}/index.html`); await s.waitForTimeout(2500);
    await s.addStyleTag({ content: '#fullscreenGate,#kcStartupSummary,#kcPinLockOverlay{display:none!important}' });
    await s.evaluate(() => { document.querySelectorAll('[data-kc-sperrend]').forEach((e) => { e.style.display = 'none'; }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    const lage = () => s.evaluate(() => ({ neu: document.body.classList.contains('kc-layout-neu'), lampen: document.querySelectorAll('#kcLedBlock .kc-led-gruppe').length, speicher: state.master.neuesLayout, gemerkt: JSON.parse(localStorage.getItem('kc_master_v040') || '{}').neuesLayout, bon: state.cart.length }));
    // Ein Verkauf wie am Stand mit dem Scanner: Artikel-Code, dann der Bezahl-Code (bar abschließen).
    const tippen = async (text) => { for (const z of text) await s.keyboard.press(z); await s.keyboard.press('Enter'); await s.waitForTimeout(400); };
    const verkauf = async () => {
      await s.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
      await tippen('01001');
      const drin = (await lage()).bon;
      await tippen('CMD-CHECKOUT');
      await s.waitForTimeout(1500);
      return drin;
    };
    const start = await lage();
    p(`${kasse}: Start in Ansicht „Normal“ mit Lämpchen-Reihe`, start.neu && start.lampen >= 3, JSON.stringify(start));
    p(`${kasse}: Ansicht steht auch im Arbeitsspeicher der Kasse (nicht nur gespeichert)`, start.speicher === true && start.gemerkt === true, JSON.stringify(start));
    const drin = await verkauf();
    const nach = await lage();
    p(`${kasse}: Artikel war im Bon und der Verkauf ist abgeschlossen`, drin >= 1 && (await lage()).bon === 0, String(drin));
    p(`${kasse}: nach dem Verkauf weiter Ansicht „Normal“, Lämpchen-Reihe noch da`, nach.neu && nach.lampen === start.lampen, JSON.stringify(nach));
    // Umschalten auf „Schmal“ (altes Layout, ohne Lämpchen) – auch das bleibt nach einem Verkauf.
    await s.evaluate(() => { KCAnsicht.setze('schmal'); });
    await s.waitForTimeout(500);
    const schmal = await lage();
    p(`${kasse}: „Schmal“ gewählt: altes Layout, im Arbeitsspeicher vermerkt`, !schmal.neu && schmal.speicher === false && schmal.gemerkt === false, JSON.stringify(schmal));
    await verkauf();
    const schmalNach = await lage();
    p(`${kasse}: nach dem Verkauf weiter „Schmal“`, !schmalNach.neu && schmalNach.lampen === 0, JSON.stringify(schmalNach));
    // Zurück auf „Normal“: Lämpchen wieder da und bleiben.
    await s.evaluate(() => { KCAnsicht.setze('normal'); });
    await s.waitForTimeout(500);
    await verkauf();
    const wieder = await lage();
    p(`${kasse}: zurück auf „Normal“ und Verkauf: Lämpchen-Reihe da`, wieder.neu && wieder.lampen === start.lampen, JSON.stringify(wieder));
    p(`${kasse}: keine JS-Fehler`, jsf.length === 0, jsf.join(' | '));
    await c.close();
  }
  await b.close(); srv.close();
  console.log(fehler ? `kasse-ansicht-bleibt: ${fehler} von ${n} FEHLGESCHLAGEN` : `PASS kasse-ansicht-bleibt (${n} Prüfungen)`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
