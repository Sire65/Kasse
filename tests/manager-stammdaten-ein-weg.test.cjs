/* KC-MANAGER-STAMMDATEN-EIN-WEG (18.12.2026, Prüfung Punkt 6): Jeder Stammdaten-Versand des PC-Managers schickt das Pfand mit.
   Vorher: der stille Versand (zentrale Gewichtseinstellungen, beim Start und beim Klick auf Abschluss/Einstellungen) und der
   Versand der Zeiterfassung schickten die Artikel roh – ein Artikel mit Pfand nur über die Pfandgruppe kam ohne Pfand an.
   Geprüft im PC-Manager und Schulungs-PC-Manager (Netzsperre, Manager-Dienst nachgestellt):
   - stiller Versand und Zeiterfassungs-Versand senden dieselbe Artikelliste wie der Knopf „Stammdaten senden“ (mit Glaspfand)
   - Artikel mit eigenen Pfandteilen bleiben unverändert
   - mit leeren Stammdaten wird nichts gesendet (der gute Stand im Manager-Dienst bleibt) */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
(async () => {
  const PORT = Number(process.env.P || 8966); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1700, height: 1100 } });
      const gesendet = [];
      await c.route('**/*', (r) => {
        const u = r.request().url();
        if (u === 'http://127.0.0.1:47392/master-data/push') { gesendet.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true,"revision":7}' }); }
        return u.startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort();
      });
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(4500);
      gesendet.length = 0;
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const gruppe = depositGroups.find((g) => Number(g.amount) > 0);
        // Artikel, der sein Pfand NUR über die Pfandgruppe führt (so legt ihn das Formular an), und einer mit eigenen Pfandteilen
        articles.push({ ...articles[0], id: 'test-nur-gruppe', number: 'T1', name: 'Testpunsch', depositGroupIds: [gruppe.id], depositComponents: [] });
        articles.push({ ...articles[0], id: 'test-eigene-teile', number: 'T2', name: 'Testbowle', depositGroupIds: [gruppe.id], depositComponents: [{ id: 'x', name: 'Sonderpfand', price: 3 }] });
        const knopf = kassenArtikel(articles);
        // Zentrale Gewichtseinstellungen: neue Einstellung kommt an -> stiller Versand
        let nr = 0;
        window.KCCommunicationClient = function () { this._request = async () => ({ settings: { test: ++nr }, updatedAt: new Date().toISOString() }); };
        const still = await window.KCCashMeasureCentralSync.pull({ publish: true });
        const zeit = await window.KCTimeClockManager.anKassenSenden();
        return { gruppe: { id: gruppe.id, amount: Number(gruppe.amount) }, knopf, still, zeit };
      });
      if (seite.startsWith('schulung/')) {
        // r187 (KC-SCHULUNG-SENDET-NICHT): Aus der Übung darf keiner der Wege etwas an den Manager-Dienst schicken.
        const zu = await p.evaluate(() => window.KCSchulungSchreibsperre.gesperrt().filter((g) => g.art === 'Stammdaten an die Kassen').length);
        pr(`${seite}: stiller Versand und Zeiterfassungs-Versand sind gesperrt, nichts kommt an`, zu >= 2 && gesendet.length === 0 && r.zeit === false, `${zu} gesperrt, ${gesendet.length} angekommen`);
        pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
        await c.close(); continue;
      }
      // Der Manager holt die Gewichtseinstellungen auch von selbst (Zeittakt) - dann gibt es eine dritte Sendung. Deshalb nach Inhalt zuordnen.
      const zeitBody = [...gesendet].reverse().find((x) => x?.settings?.zeiterfassung), stillBody = gesendet.find((x) => x !== zeitBody && x?.settings?.cashMeasureSettings);
      const teil = (body, id) => (body?.articles || []).find((a) => a.id === id)?.depositComponents || [];
      pr(`${seite}: stiller Versand und Zeiterfassungs-Versand sind angekommen`, r.still === true && r.zeit === true && !!stillBody && !!zeitBody && gesendet.length >= 2 && gesendet.length <= 3, `${gesendet.length} Sendungen`);
      pr(`${seite}: stiller Versand schickt das Pfand der Pfandgruppe mit (vorher: kein Pfand)`, teil(stillBody, 'test-nur-gruppe').length === 1 && teil(stillBody, 'test-nur-gruppe')[0].price === r.gruppe.amount, JSON.stringify(teil(stillBody, 'test-nur-gruppe')));
      pr(`${seite}: Zeiterfassungs-Versand schickt das Pfand der Pfandgruppe mit`, teil(zeitBody, 'test-nur-gruppe').length === 1 && teil(zeitBody, 'test-nur-gruppe')[0].price === r.gruppe.amount, JSON.stringify(teil(zeitBody, 'test-nur-gruppe')));
      pr(`${seite}: beide senden genau die Artikelliste des Knopfs „Stammdaten senden“`, JSON.stringify(stillBody?.articles) === JSON.stringify(r.knopf) && JSON.stringify(zeitBody?.articles) === JSON.stringify(r.knopf), `${stillBody?.articles?.length} Artikel`);
      pr(`${seite}: eigene Pfandteile bleiben unverändert`, JSON.stringify(teil(stillBody, 'test-eigene-teile')) === '[{"id":"x","name":"Sonderpfand","price":3}]');
      pr(`${seite}: Warengruppen, Konten und Einstellungen gehen wie bisher mit`, Array.isArray(stillBody?.groups) && stillBody.groups.length > 0 && Array.isArray(stillBody.accounts) && stillBody.settings?.cashMeasureSettings?.test >= 1 && !!zeitBody?.settings?.zeiterfassung);
      // leere Stammdaten: nichts senden
      gesendet.length = 0;
      const leer = await p.evaluate(async () => { const merk = articles.splice(0, articles.length); const still = await window.KCCashMeasureCentralSync.pull({ publish: true }); const zeit = await window.KCTimeClockManager.anKassenSenden(); articles.push(...merk); return { still, zeit, wieder: articles.length }; });
      // Der Zeittakt des Managers (siehe oben) kann genau hier eine eigene Sendung mit voller Artikelliste nachliefern - die ist erlaubt.
      // Verboten ist jede Sendung mit leerer Artikelliste, und mehr als diese eine Zeittakt-Sendung.
      const leerGesendet = gesendet.filter((x) => !(x?.articles || []).length);
      pr(`${seite}: mit leerer Artikelliste wird nichts gesendet`, leerGesendet.length === 0 && gesendet.length <= 1 && leer.zeit === false && leer.wieder > 0, JSON.stringify({ ...leer, sendungen: gesendet.length, davonLeer: leerGesendet.length }));
      pr(`${seite}: keine JS-Fehler`, !js.filter((x) => !/Failed to fetch|Load failed|access control|net::ERR|4739/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER von ${n}` : `\nALLES OK (${n} Prüfungen)`); process.exit(f ? 1 : 0);
})();
