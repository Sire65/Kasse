/* KC-MANAGER-IMPORT-SICHER (18.12.2026, Prüfung Punkt 9): „Import“ bei Artikeln und Warengruppen ersetzte alles ohne Prüfung
   und ohne Rückfrage – eine leere oder falsche Datei löschte alle 24 Artikel.
   Geprüft in PC-Manager und Schulungs-Manager (ohne echten Server, Netzsperre), über den echten Knopf „Import“:
   - leere Liste, falsche Einträge, doppelte Nummern, fehlender Preis -> abgelehnt, nichts geändert
   - gültige Datei: Rückfrage mit Zahlen; abgelehnt -> nichts geändert
   - angenommen: bisherige Liste wird vorher als Datei gesichert, dann ersetzt
   - der eigene Export lässt sich unverändert wieder einlesen (Rundlauf) */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8970); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-import-'));
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 }, acceptDownloads: true });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; let meldungen = []; let annehmen = true; const downloads = [];
      p.on('pageerror', (e) => js.push(e.message));
      p.on('dialog', (d) => { meldungen.push(`${d.type()}: ${d.message()}`); (d.type() === 'confirm' && !annehmen ? d.dismiss() : d.accept()).catch(() => {}); });
      p.on('download', async (d) => { const ziel = path.join(tmp, `${Date.now()}-${d.suggestedFilename()}`); await d.saveAs(ziel).catch(() => {}); downloads.push({ name: d.suggestedFilename(), ziel }); });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4500);
      const stand = () => p.evaluate(() => ({ artikel: articles.length, gruppen: groups.length, gespeichert: JSON.parse(localStorage.getItem('kcm_articles') || '[]').length, ids: articles.map((a) => a.id).join(',') }));
      const importiere = async (leiste, inhalt, ja = true) => {
        meldungen = []; annehmen = ja; await p.evaluate(() => { const leiste = document.querySelector('.kc-manager-message strong'); if (leiste) leiste.textContent = ''; }); const datei = path.join(tmp, `import-${Date.now()}.json`); fs.writeFileSync(datei, typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt));
        const [wahl] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), p.evaluate((id) => document.querySelector(`#${id} [data-cmd="import"]`).click(), leiste)]);
        await wahl.setFiles(datei); await p.waitForTimeout(1200); const hinweis = await p.evaluate(() => document.querySelector('.kc-manager-message strong')?.textContent || ''); return [...meldungen, hinweis].join(' || ');
      };
      const start = await stand(); const original = await p.evaluate(() => JSON.parse(JSON.stringify(articles))); const gruppenOriginal = await p.evaluate(() => JSON.parse(JSON.stringify(groups)));
      pr(`${seite}: Ausgangslage ${start.artikel} Artikel, ${start.gruppen} Warengruppen`, start.artikel > 5 && start.gruppen > 1);
      let m = await importiere('articleToolbar', []); let st = await stand();
      pr(`${seite}: leere Liste wird abgelehnt, Artikel bleiben`, /nicht möglich/i.test(m) && st.artikel === start.artikel && st.gespeichert === start.artikel, `${st.artikel} · ${m.slice(0, 90)}`);
      m = await importiere('articleToolbar', [{ foo: 1 }, 'x']); st = await stand();
      pr(`${seite}: falsche Einträge werden abgelehnt, Artikel bleiben`, /nicht möglich/i.test(m) && st.ids === start.ids, `${st.artikel} · ${m.slice(0, 90)}`);
      m = await importiere('articleToolbar', [original[0], { ...original[1], id: original[0].id }]); st = await stand();
      pr(`${seite}: doppelte Artikelnummer wird abgelehnt`, /doppelt/i.test(m) && st.ids === start.ids, m.slice(0, 90));
      m = await importiere('articleToolbar', [{ id: 'X-1', name: 'Ohne Preis' }]); st = await stand();
      pr(`${seite}: Artikel ohne Preis wird abgelehnt`, /Preis/i.test(m) && st.ids === start.ids, m.slice(0, 90));
      m = await importiere('articleToolbar', gruppenOriginal); st = await stand();
      pr(`${seite}: Warengruppen-Datei im Artikel-Import wird abgelehnt`, /nicht möglich/i.test(m) && st.ids === start.ids, m.slice(0, 90));
      m = await importiere('articleToolbar', '{kaputt'); st = await stand();
      pr(`${seite}: kaputte Datei wird abgelehnt`, /nicht möglich/i.test(m) && st.ids === start.ids, m.slice(0, 60));
      const kuerzer = original.slice(0, original.length - 2);
      m = await importiere('articleToolbar', kuerzer, false); st = await stand();
      pr(`${seite}: gültige Datei -> Rückfrage nennt neue und bisherige Anzahl und was wegfällt`, /confirm:/.test(m) && m.includes(String(kuerzer.length)) && m.includes(String(start.artikel)) && m.includes(original[original.length - 1].name), m.slice(0, 260));
      pr(`${seite}: Rückfrage abgelehnt -> nichts geändert, keine Datei`, st.ids === start.ids && st.gespeichert === start.artikel && downloads.length === 0, `${st.artikel} · ${downloads.length}`);
      m = await importiere('articleToolbar', kuerzer, true); await p.waitForTimeout(800); st = await stand();
      pr(`${seite}: Rückfrage angenommen -> Liste ersetzt (${st.artikel})`, st.artikel === kuerzer.length && st.gespeichert === kuerzer.length, `${st.artikel} · ${st.gespeichert}`);
      const sicher = downloads.find((d) => /vor_Import/.test(d.name));
      const sicherInhalt = sicher ? JSON.parse(fs.readFileSync(sicher.ziel, 'utf8')) : [];
      pr(`${seite}: bisherige Liste wurde vorher als Datei gesichert (${sicher?.name || '-'})`, !!sicher && sicherInhalt.length === start.artikel);
      m = await importiere('articleToolbar', sicherInhalt, true); st = await stand();
      pr(`${seite}: die gesicherte Datei bringt alle Artikel zurück (Rundlauf)`, st.ids === start.ids, `${st.artikel}`);
      // Warengruppen
      m = await importiere('groupToolbar', []); let g = await stand();
      pr(`${seite}: Warengruppen: leere Liste abgelehnt`, /nicht möglich/i.test(m) && g.gruppen === start.gruppen, m.slice(0, 80));
      m = await importiere('groupToolbar', original); g = await stand();
      pr(`${seite}: Warengruppen: Artikel-Datei wird abgelehnt`, /nicht möglich/i.test(m) && g.gruppen === start.gruppen, m.slice(0, 80));
      m = await importiere('groupToolbar', gruppenOriginal, true); g = await stand();
      pr(`${seite}: Warengruppen: eigener Export lässt sich wieder einlesen`, /confirm:/.test(m) && g.gruppen === start.gruppen, m.slice(0, 80));
      const fk = js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|WebSocket/.test(x));
      pr(`${seite}: keine JS-Fehler`, !fk.length, fk.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
