/* r179 (24.12.2026) – Korrekturen aus der zehnten Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-zehn-manager.test.cjs
   Z1 Core-Katalog bleibt nach Verwaltung / Live-Monitor / Fernverkehr / Datenbank sichtbar.
   Z2 Warengruppe umbenennen zieht die Artikel mit. Z3 Doppelte Nummer oder Bezeichnung einer Warengruppe wird abgelehnt.
   Z4 Fällige Preisänderung, deren Preis der Artikel schon hat, überschreibt später keinen Formularpreis mehr.
   Z5 Happy-Hour-Seite: ungespeicherte Eingaben überstehen das Neuzeichnen. Z6 Meldungen: „Neu“ → „Löschen“, Hinweise als Warnung. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000).unref();

(async () => {
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    for (const g of ['kc-happyhour-manager.js', 'manager-message-integration-v010.js']) if (d !== 'pc-manager') pr(`${d}: ${g} ist gleich dem echten`, lies('pc-manager/' + g) === lies(d + '/' + g));
    pr(`${d}: Happy-Hour-Modul 0.1.4 eingebunden`, lies(d + '/index.html').includes('kc-happyhour-manager.js?build=0.1.4') && lies(d + '/kc-happyhour-manager.js').includes("const VERSION = '0.1.4';"));
  }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zehn-manager.test.cjs'));
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${d} —`);
        const echt = d === 'pc-manager';
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && String(window.readArticle).includes('lesenVorher') && !!window.KCManagerMessages, null, { timeout: 30000 }); await p.waitForTimeout(3000); };
        const leiste = () => p.evaluate(() => { const l = window.KCManagerMessages.history(); return l.length ? l[l.length - 1] : { message: '', type: '' }; });
        await lade();

        // Z1 Core-Katalog
        const kern = () => p.evaluate(() => { const s = document.querySelector('.view[data-view-panel="corecatalog"]'); return { hidden: s.hidden, h: Math.round(s.getBoundingClientRect().height) }; });
        const nav = async (view) => p.evaluate((v) => { const k = document.querySelector(`.nav[data-view="${v}"]`); if (!k) return false; k.click(); return true; }, view);
        const z1 = [];
        for (const v of ['admin-center', 'live-monitor', 'fernverkehr', 'datenbank', 'happyhour']) { if (!(await nav(v))) continue; await p.waitForTimeout(400); await nav('corecatalog'); await p.waitForTimeout(400); const k = await kern(); z1.push(`${v}:${k.hidden ? 'leer' : k.h > 0 ? 'ok' : 'h0'}`); }
        pr(`${d}: Z1 Core-Katalog ist nach jeder Zusatzseite sichtbar`, z1.length >= 4 && z1.every((x) => x.endsWith(':ok')), z1.join(' '));
        const z1b = await p.evaluate(() => { const alt = syncSettings.role; syncSettings.role = 'kassenwart'; kcNurHauptverwalterAnwenden(); const s = document.querySelector('.view[data-view-panel="corecatalog"]').hidden; syncSettings.role = alt; kcNurHauptverwalterAnwenden(); return s; });
        pr(`${d}: Z1 Gegenprobe – für andere Rollen bleibt der Core-Katalog versteckt`, z1b === true);

        // Z2/Z3 Warengruppen
        const z2 = await p.evaluate(() => { const m = [], echtAlert = window.alert; window.alert = (t) => m.push(String(t)); const G = (c) => document.querySelector(`#groupToolbar button[data-cmd="${c}"]`);
          const i = groups.findIndex((g) => articles.filter((a) => a.category === g.name).length >= 2), alt = groups[i].name, zahl = articles.filter((a) => a.category === alt).length, n0 = groups.length;
          loadGroup(i); el('gName').value = 'Prüfung zehn'; G('save').click();
          const neuZahl = articles.filter((a) => a.category === 'Prüfung zehn').length, altZahl = articles.filter((a) => a.category === alt).length;
          loadGroup(groups.findIndex((g) => g.name === 'Prüfung zehn')); G('delete').click(); const schutz = groups.length === n0 && m.some((x) => /liegen noch/.test(x));
          const fremd = groups.find((g) => g.name !== 'Prüfung zehn');
          G('new').click(); el('gId').value = String(fremd.id).toLowerCase(); el('gName').value = 'Doppelt'; G('save').click(); const nachNr = groups.length, mNr = m.find((x) => /Nummer .* schon vergeben/.test(x)) || '';
          G('new').click(); el('gId').value = 'P10-NEU'; el('gName').value = fremd.name; G('save').click(); const nachName = groups.length, mName = m.find((x) => /Bezeichnung .* schon vergeben/.test(x)) || '';
          G('new').click(); el('gId').value = 'P10-NEU'; el('gName').value = 'Zehn neu'; G('save').click(); const nachNeu = groups.length;
          loadGroup(groups.findIndex((g) => g.name === 'Prüfung zehn')); const mVor = m.length; el('gSort').value = '7'; G('save').click(); const selbst = groups.length === nachNeu && m.length === mVor; window.alert = echtAlert;
          return { zahl, neuZahl, altZahl, schutz, n0, nachNr, mNr, nachName, mName, nachNeu, selbst, fremd: fremd.name }; });
        pr(`${d}: Z2 umbenannte Warengruppe nimmt ihre ${z2.zahl} Artikel mit; Löschschutz greift weiter`, z2.neuZahl === z2.zahl && z2.altZahl === 0 && z2.schutz, `${z2.altZahl} alt / ${z2.neuZahl} neu`);
        pr(`${d}: Z3 doppelte Nummer (auch in anderer Schreibweise) und doppelte Bezeichnung werden abgelehnt`, z2.nachNr === z2.n0 && !!z2.mNr && z2.nachName === z2.n0 && !!z2.mName, (z2.mNr || 'keine Meldung').slice(0, 60));
        pr(`${d}: Z3 Gegenprobe – neue Gruppe mit freier Nummer geht; eine Gruppe erneut speichern auch`, z2.nachNeu === z2.n0 + 1 && z2.selbst);
        if (echt) { await lade(); const z3 = await p.evaluate((nm) => ({ fremd: groups.some((g) => g.name === nm), neu: groups.some((g) => g.name === 'Zehn neu'), art: articles.filter((a) => a.category === 'Prüfung zehn').length }), z2.fremd);
          pr(`${d}: Z2/Z3 nach dem Neuladen: Gruppen und Zuordnung der Artikel bleiben`, z3.fremd && z3.neu && z3.art === z2.zahl, JSON.stringify(z3)); }

        // Z6 Meldungen
        await p.evaluate(() => document.querySelector('#articleToolbar button[data-cmd="new"]').click()); await p.waitForTimeout(150);
        const vorN = await p.evaluate(() => articles.length);
        await p.evaluate(() => document.querySelector('#articleToolbar button[data-cmd="delete"]').click()); await p.waitForTimeout(300);
        const l6 = await leiste(), nachN = await p.evaluate(() => articles.length);
        pr(`${d}: Z6 „Neu“ → „Löschen“: nichts gelöscht, Warnung statt „Eintrag wurde gelöscht“`, nachN === vorN && l6.type === 'warning' && /kein Artikel ausgewählt/.test(l6.message), `${l6.type}: ${l6.message.slice(0, 50)}`);
        const farben = await p.evaluate(() => { const aus = []; for (const t of ['Zuerst einen QR-Zugang erzeugen.', 'Bild ist zu groß (maximal 350 KB).', 'Druckfenster wurde vom Browser blockiert.', 'Nur veröffentlichte Profile können zugewiesen werden.', 'Preisänderung wurde übernommen.']) { alert(t); aus.push(window.KCManagerMessages.history().slice(-1)[0].type); } return aus; });
        pr(`${d}: Z6 Hinweise erscheinen als Warnung, eine Erfolgsmeldung bleibt Erfolg`, farben.slice(0, 4).every((x) => x === 'warning') && farben[4] === 'success', farben.join(','));
        const z6c = await p.evaluate(async () => { const k = document.createElement('button'); k.textContent = 'Als Bild speichern'; document.body.append(k); k.click(); await new Promise((r) => setTimeout(r, 120)); const a = window.KCManagerMessages.history().slice(-1)[0].message; k.textContent = 'Speichern'; k.click(); await new Promise((r) => setTimeout(r, 120)); const b2 = window.KCManagerMessages.history().slice(-1)[0].message; k.remove(); return [a, b2]; });
        pr(`${d}: Z6 „Als Bild speichern“ meldet keine gespeicherten Änderungen; „Speichern“ weiter schon`, !/Änderungen/.test(z6c[0]) && /Änderungen wurden erfolgreich gespeichert/.test(z6c[1]), z6c[0]);

        // Z5 Happy Hour
        await nav('happyhour'); await p.waitForTimeout(500);
        const z5 = await p.evaluate(async () => { const echtI = window.setInterval; const feld = document.querySelector('#kcHappyHourBody input[type="time"]'); if (!feld) return { feld: false };
          const alt = feld.value, neu = alt === '18:15' ? '18:20' : '18:15'; feld.value = neu; feld.dispatchEvent(new Event('input', { bubbles: true })); return { feld: true, alt, neu }; });
        if (z5.feld) { await p.clock?.install?.().catch(() => {}); }
        pr(`${d}: Z5 Happy-Hour-Seite hat ein Zeitfeld`, z5.feld);

        if (echt) { // Z4 Preishistorie (Neuladen; die Schulung füllt ihre Vorführdaten bei jedem Start neu)
          const z4 = await p.evaluate(() => { const a = articles.find((x) => x.category !== 'Pfand' && x.price > 1 && !/minus$/.test(x.id)); const preis = a.price;
            priceHistory.push({ id: 'p10-a', articleId: a.id, articleName: a.name, oldPrice: preis, newPrice: preis, validFrom: '2021-01-01T00:00:00.000Z', changedAt: '2020-12-01T00:00:00.000Z', user: 'Test', reason: '', status: 'scheduled' });
            const b2 = articles.find((x) => x !== a && x.category !== 'Pfand' && x.price > 1 && !/minus$/.test(x.id));
            priceHistory.push({ id: 'p10-b', articleId: b2.id, articleName: b2.name, oldPrice: b2.price, newPrice: 1.11, validFrom: '2021-01-01T00:00:00.000Z', changedAt: '2020-12-01T00:00:00.000Z', user: 'Test', reason: '', status: 'scheduled' });
            saveAll(); return { id: a.id, preis, idB: b2.id }; });
          await lade();
          const z4b = await p.evaluate((x) => { const st = priceHistory.find((h) => h.id === 'p10-a')?.status, pB = articles.find((a) => a.id === x.idB).price; const i = articles.findIndex((a) => a.id === x.id); loadArticle(i); el('aPrice').value = kcmBetragText(x.preis + 1.5); el('aHalfPrice').value = ''; if (el('aHappyHour')) el('aHappyHour').checked = false; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); return { st, pB, neu: articles[i].price }; }, z4);
          await lade();
          const z4c = await p.evaluate((x) => articles.find((a) => a.id === x.id).price, z4);
          pr(`${d}: Z4 fälliger Eintrag mit gleichem Preis gilt als angewendet; Formularpreis bleibt nach dem Neuladen`, z4b.st === 'active' && z4b.neu === z4.preis + 1.5 && z4c === z4.preis + 1.5, `${z4.preis} → ${z4b.neu} → ${z4c}`);
          pr(`${d}: Z4 Gegenprobe – fällige Änderung mit anderem Preis wird einmal angewendet`, z4b.pB === 1.11, String(z4b.pB));
        }
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | ').slice(0, 160));
        await ctx.close();
      }
      // Z5 mit gestellter Uhr: eigener Kontext
      { const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort())); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(); p.on('dialog', (dl) => dl.accept().catch(() => {})); await p.clock.install();
        await p.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await p.clock.runFor(4000);
        await p.waitForFunction(() => !!document.querySelector('.nav[data-view="happyhour"]'), null, { timeout: 30000 });
        await p.evaluate(() => document.querySelector('.nav[data-view="happyhour"]').click()); await p.clock.runFor(500);
        const start = await p.evaluate(() => { const feld = document.querySelector('#kcHappyHourBody input[type="time"]'); const alt = feld.value, neu = alt === '18:15' ? '18:20' : '18:15'; feld.value = neu; feld.dispatchEvent(new Event('input', { bubbles: true })); window.__p10 = document.querySelector('#kcHappyHourBody').firstElementChild; return { alt, neu }; });
        await p.clock.runFor(65000);
        const nach = await p.evaluate(() => ({ wert: document.querySelector('#kcHappyHourBody input[type="time"]').value, gleich: window.__p10 === document.querySelector('#kcHappyHourBody').firstElementChild }));
        pr('pc-manager: Z5 ungespeicherte Eingabe steht nach 65 Sekunden noch da', nach.wert === start.neu, `${start.alt} → ${nach.wert}`);
        await p.evaluate(() => { const z = document.querySelectorAll('#kcHappyHourBody input[type="time"]'); if (!z[1].value || z[1].value <= z[0].value) z[1].value = '23:00'; document.getElementById('hhSpeichern').click(); }); await p.clock.runFor(500);
        await p.evaluate(() => { window.__p10 = document.querySelector('#kcHappyHourBody').firstElementChild; }); await p.clock.runFor(65000);
        const neuGez = await p.evaluate(() => window.__p10 !== document.querySelector('#kcHappyHourBody').firstElementChild);
        pr('pc-manager: Z5 Gegenprobe – ohne offene Eingabe wird weiter alle 30 Sekunden neu gezeichnet', neuGez);
        await ctx.close(); }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('FEHLER', e); process.exit(1); });
