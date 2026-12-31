/* r135 KC-DSFINVK-SCHULUNG: Finanzamt-Export auch im Schulungs-Manager – zum Üben. Die Schulung fragt den Manager-Dienst nie
   (der liefert echte Verkäufe), nimmt nur ihren eigenen Speicher und markiert alles als SCHULUNG (Dateiname, Hinweisdatei im
   ZIP, Hinweis über der Prüfung). Der echte PC-Manager bleibt unverändert. Aufruf: node tests/dsfinvk-schulung.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..'), lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
for (const d of ['dsfinvk-export-core.js', 'dsfinvk-vorgabe-2-4.js']) pr(`Schulung: Kern ${d} gleich wie im PC-Manager`, lies('cores/dsfinvk-export-core/' + d) === lies('schulung/cores/dsfinvk-export-core/' + d));
for (const d of ['kc-dsfinvk-export.js', 'kc-dsfinvk-export.css']) pr(`Schulung: ${d} gleich wie im PC-Manager`, lies('pc-manager/' + d) === lies('schulung/pc-manager/' + d));
let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browserteil übersprungen'); }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  if (pw) {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const seite of ['schulung/pc-manager', 'pc-manager']) {
        const schulung = seite.startsWith('schulung');
        const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, acceptDownloads: true });
        const dienst = [];
        await c.route('**/*', (q) => { const u = q.request().url(); if (u.includes(':47392')) { dienst.push(u); return q.abort(); } return u.startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort(); });
        await c.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
        await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000);
        const vorPruefung = dienst.length;
        const r = await p.evaluate(async () => {
          managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
          document.querySelector('.nav[data-view="dsfinvk"]').click();
          el('kcDsfVon').value = '2026-11-01'; el('kcDsfBis').value = '2026-12-31';
          const e = await KCDsfinvkExport.pruefen();
          return { ansicht: document.querySelector('.view.active')?.dataset.viewPanel, version: KCDsfinvkExport.VERSION, name: KCDsfinvkExport.dateiname({ unternehmen: { name: 'KC' }, von: '2026-12-01', bis: '2026-12-02' }),
            hinweis: !!document.querySelector('#kcDsfBericht .kc-dsf-schulung'), dateien: e ? e.dateien.length : -1, quelle: e?.bericht?.quelle || '' };
        });
        pr(`${seite}: Ansicht „Finanzamt-Export“ öffnet, Modul 1.2.3`, r.ansicht === 'dsfinvk' && r.version === '1.2.3', JSON.stringify(r));
        if (schulung) {
          // Die regelmäßigen Abfragen im Hintergrund laufen weiter und können in die Prüfung fallen - der Export selbst darf keinen neuen Weg abfragen.
          const weg = (u) => new URL(u).pathname, hintergrund = new Set(dienst.slice(0, vorPruefung).map(weg)), neu = dienst.slice(vorPruefung).map(weg);
          pr(`${seite}: fragt den Manager-Dienst nie (keine echten Verkäufe)`, neu.every((w) => hintergrund.has(w)) && !dienst.some((u) => /verkaeufe-abholen/.test(u)), dienst.join(' '));
          pr(`${seite}: Dateiname beginnt mit SCHULUNG_`, /^SCHULUNG_DSFinV-K_KC_/.test(r.name), r.name);
          pr(`${seite}: Hinweis „SCHULUNG – nicht für das Finanzamt“ über der Prüfung`, r.hinweis);
          if (r.dateien > 0) {
            const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { window.confirm = () => true; KCDsfinvkExport.speichern(); })]);
            const pfad = await dl.path(), zip = fs.readFileSync(pfad).toString('latin1');
            pr(`${seite}: ZIP enthält SCHULUNG_NICHT_FUER_DAS_FINANZAMT.txt, Name SCHULUNG_…`, zip.includes('SCHULUNG_NICHT_FUER_DAS_FINANZAMT.txt') && /^SCHULUNG_/.test(dl.suggestedFilename()), dl.suggestedFilename());
          } else console.log('  (Schulungsdaten ohne Tagesabschluss im Zeitraum – ZIP-Teil nicht geprüft)');
        } else {
          pr(`${seite}: echter Export unverändert (fragt den Dienst, kein SCHULUNG im Namen, kein Hinweis)`, dienst.some((u) => /verkaeufe-abholen/.test(u)) && /^DSFinV-K_KC_/.test(r.name) && !r.hinweis, JSON.stringify(r));
        }
        pr(`${seite}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR/.test(x)).length, js.join(' | ').slice(0, 200));
        await c.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
