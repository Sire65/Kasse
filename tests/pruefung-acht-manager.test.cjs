/* r177 (23.12.2026) – Korrekturen aus der achten Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-acht-manager.test.cjs
   A1 Happy-Hour-Prüfung rechnet mit derselben Betragsumwandlung wie das Artikelformular („3,50 €“ wurde als 0 gelesen,
      ein Happy-Hour-Preis über dem Normalpreis ging durch).
   A2 Ein gelöschter Standardartikel bleibt nach dem Neuladen gelöscht (kam aus dem Katalog zurück). Neu anlegen geht.
   A3 Betragsfelder: mehrdeutige Eingaben („1.234“, „1,5.0“, „2,999“) werden abgelehnt, leerer Verkaufspreis ebenso,
      Minus-Einkaufspreis, Minus-Pfand und Halbpreis über Verkaufspreis auch. Anzeige beim Bearbeiten mit Komma.
   A4 Geplante Preisänderung: leeres Feld ist nicht mehr 0,00 €; Komma wird verstanden. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000).unref();

(async () => {
  console.log('— Quelltext —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html'), hh = lies(d + '/kc-happyhour-manager.js');
    pr(`${d}: Happy-Hour-Modul nutzt kcmBetrag (keine eigene Umwandlung mehr in der Prüfung)`, hh.includes('global.kcmBetrag(wert)') && !/const normal = Number\(String\(el\('aPrice'\)/.test(hh));
    pr(`${d}: Merker gelöschter Artikel vorhanden und Teil der Vollsicherung`, a.includes('KC-ARTIKEL-GELOESCHT-BLEIBT') && /VOLLBACKUP_ZUSATZ_ABLAGEN=\[[^\]]*"kcm_articles_geloescht_v1"[^\]]*\]/s.test(a));
    pr(`${d}: Happy-Hour-Preis und neuer VK-Preis sind Textfelder`, /<input id="aHappyHourPrice" type="text"/.test(h) && /<input id="priceNew" type="text"/.test(h) && !/id="(aHappyHourPrice|priceNew|priceCurrent)" type="number"/.test(h));
  }
  pr('Schulung: Happy-Hour-Modul ist gleich dem echten', lies('pc-manager/kc-happyhour-manager.js') === lies('schulung/pc-manager/kc-happyhour-manager.js'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-acht-manager.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${d} —`);
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
        const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && String(window.readArticle).includes('lesenVorher'), null, { timeout: 20000 }); await p.waitForTimeout(3000); };
        await lade();
        const m = await p.evaluate(() => {
          const o = { meldungen: [] }; window.alert = (t) => { o.meldungen.push(String(t)); }; window.confirm = (t) => { o.meldungen.push('?' + String(t)); return true; };
          const knopf = (c) => document.querySelector(`#articleToolbar button[data-cmd="${c}"]`);
          const neu = (id, preis, mehr) => { knopf('new').onclick(); el('aId').value = id; el('aName').value = 'Prüfung 8 ' + id; el('aCategory').value = 'Getränke'; el('aPrice').value = preis; el('aHalfPrice').value = ''; el('aPurchase').value = '0'; el('aDep1Name').value = ''; el('aDep2Name').value = ''; el('aDep1Price').value = '0'; el('aDep2Price').value = '0'; if (el('aHappyHour')) { el('aHappyHour').checked = false; el('aHappyHourPrice').value = ''; } if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; if (mehr) mehr(); el('aPrice').dispatchEvent(new Event('input', { bubbles: true })); };
          const speichere = (id) => { const vor = articles.length; o.meldungen.length = 0; knopf('save').click(); return { gespeichert: articles.length === vor + 1, art: articles.find((x) => x.id === id) || null, meldung: o.meldungen.filter((x) => !x.startsWith('?')).join(' | ') }; };
          const hh = (preis) => () => { el('aHappyHour').checked = true; el('aHappyHourPrice').value = preis; };
          // A1 Happy Hour
          o.hhDa = !!el('aHappyHour');
          if (o.hhDa) {
            neu('P8-HH1', '3,50 €', hh('5')); o.hh1 = speichere('P8-HH1'); o.hh1Hinweis = el('aHappyHourHinweis')?.textContent || '';
            neu('P8-HH2', '1.234,56', hh('2000')); o.hh2 = speichere('P8-HH2');
            neu('P8-HH3', '3,50 €', hh('2,50')); el('aHappyHourPrice').dispatchEvent(new Event('input', { bubbles: true })); o.hh3Hinweis = el('aHappyHourHinweis')?.textContent || ''; o.hh3 = speichere('P8-HH3');
            const i = articles.findIndex((x) => x.id === 'P8-HH3'); if (i >= 0) { loadArticle(i); o.hh3Feld = el('aHappyHourPrice').value; }
          }
          // A3 Betragsfelder
          o.b = {};
          for (const [k, wert] of [['tausend', '1.234'], ['gemischt', '1,5.0'], ['drei', '2,999'], ['leer', ''], ['riesig', '99999999999']]) { neu('P8-B-' + k, wert); o.b[k] = speichere('P8-B-' + k); }
          neu('P8-EKMINUS', '2', () => { el('aPurchase').value = '-5'; }); o.ekMinus = speichere('P8-EKMINUS');
          neu('P8-PFMINUS', '2', () => { el('aDep1Name').value = 'Becher'; el('aDep1Price').value = '-0,25'; }); o.pfMinus = speichere('P8-PFMINUS');
          neu('P8-HALBHOCH', '4', () => { el('aHalfPrice').value = '9,99'; kcHalbFreigabeAnzeigen(); }); o.halbHoch = speichere('P8-HALBHOCH'); o.halbFreigabe = el('aHalfAllowed').checked;
          neu('P8-HALBMINUS', '4', () => { el('aHalfPrice').value = '-1'; kcHalbFreigabeAnzeigen(); }); o.halbMinus = speichere('P8-HALBMINUS');
          neu('P8-NULL', '0'); o.nullPreis = speichere('P8-NULL');
          neu('P8-GUT', '3,50', () => { el('aPurchase').value = '0,1234'; el('aHalfPrice').value = '1,80'; el('aDep1Name').value = 'Becher'; el('aDep1Price').value = '2'; }); o.gut = speichere('P8-GUT');
          const g = articles.findIndex((x) => x.id === 'P8-GUT'); if (g >= 0) { loadArticle(g); o.anzeige = { preis: el('aPrice').value, halb: el('aHalfPrice').value, ek: el('aPurchase').value, pfand: el('aDep1Price').value }; el('aHalfPrice50').click(); o.halb50 = el('aHalfPrice').value; o.meldungen.length = 0; knopf('save').onclick(); o.wieder = { ...articles[g] }; o.wiederMeldung = o.meldungen.join('|'); }
          // A4 geplante Preisänderung
          o.preisNeuArt = el('priceNew')?.type;
          return o;
        });
        if (m.hhDa) {
          pr(`${d}: A1 „3,50 €“ + Happy-Hour-Preis 5 wird abgelehnt`, !(m.hh1.art && m.hh1.art.hhAktiv) && /nicht günstiger/.test(m.hh1.meldung + m.hh1Hinweis), (m.hh1.meldung || m.hh1Hinweis).slice(0, 80));
          pr(`${d}: A1 „1.234,56“ + Happy-Hour-Preis 2000 wird abgelehnt`, !(m.hh2.art && m.hh2.art.hhAktiv) && /nicht günstiger/.test(m.hh2.meldung), m.hh2.meldung.slice(0, 60));
          pr(`${d}: A1 „3,50 €“ + Happy-Hour-Preis „2,50“ wird gespeichert (3,50 / 2,50), Hinweis nennt 3,50 €`, m.hh3.gespeichert && m.hh3.art?.price === 3.5 && m.hh3.art?.hhPreis === 2.5 && /statt 3,50/.test(m.hh3Hinweis) && m.hh3Feld === '2,50', `${m.hh3.art?.price} ${m.hh3.art?.hhPreis} ${m.hh3Feld}`);
        } else pr(`${d}: A1 Happy-Hour-Felder vorhanden`, false);
        for (const k of ['tausend', 'gemischt', 'drei', 'riesig']) pr(`${d}: A3 mehrdeutige/unsinnige Eingabe (${k}) wird abgelehnt`, !m.b[k].gespeichert && /kein gültiger Betrag/.test(m.b[k].meldung), m.b[k].meldung.slice(0, 50));
        pr(`${d}: A3 leerer Verkaufspreis wird abgelehnt`, !m.b.leer.gespeichert && /Verkaufspreis eingeben/.test(m.b.leer.meldung), m.b.leer.meldung.slice(0, 50));
        pr(`${d}: A3 Verkaufspreis 0 (kostenloser Artikel) bleibt möglich`, m.nullPreis.gespeichert && m.nullPreis.art?.price === 0);
        pr(`${d}: A3 Minus-Einkaufspreis und Minus-Pfand werden abgelehnt`, !m.ekMinus.gespeichert && /nicht negativ/.test(m.ekMinus.meldung) && !m.pfMinus.gespeichert && /nicht negativ/.test(m.pfMinus.meldung), m.ekMinus.meldung.slice(0, 50));
        pr(`${d}: A3 Halbpreis über Verkaufspreis und Minus-Halbpreis werden abgelehnt`, m.halbFreigabe && !m.halbHoch.gespeichert && /höher als der Verkaufspreis/.test(m.halbHoch.meldung) && !m.halbMinus.gespeichert && /nicht negativ/.test(m.halbMinus.meldung), m.halbHoch.meldung.slice(0, 60));
        pr(`${d}: A3 gültiger Artikel: 3,50 / Halb 1,80 / EK 0,1234 / Pfand 2,00`, m.gut.gespeichert && m.gut.art?.price === 3.5 && m.gut.art?.halfPrice === 1.8 && m.gut.art?.purchasePrice === 0.1234 && m.gut.art?.depositComponents?.[0]?.price === 2, JSON.stringify([m.gut.art?.price, m.gut.art?.halfPrice, m.gut.art?.purchasePrice]));
        pr(`${d}: A3 Anzeige beim Bearbeiten mit Komma („3,50“ statt „3.5“)`, m.anzeige?.preis === '3,50' && m.anzeige?.halb === '1,80' && m.anzeige?.ek === '0,1234' && m.anzeige?.pfand === '2,00', JSON.stringify(m.anzeige));
        pr(`${d}: A3 Knopf „50 %“ schreibt „1,75“; erneutes Speichern lässt den Artikel unverändert bis auf den Halbpreis`, m.halb50 === '1,75' && m.wieder?.price === 3.5 && m.wieder?.halfPrice === 1.75 && m.wieder?.purchasePrice === 0.1234, `${m.halb50} ${m.wiederMeldung}`);
        pr(`${d}: A4 Feld „Neuer VK-Preis“ ist ein Textfeld`, m.preisNeuArt === 'text');

        // A2 nur im echten Manager: die Schulung füllt bei jedem Start ihre Vorführdaten neu.
        if (d === 'pc-manager') {
          const l = await p.evaluate(() => { window.confirm = () => true; const i = articles.findIndex((x) => DEFAULT_ARTICLES.some((s) => s.id === x.id) && x.category !== 'Happy Hour'); const ziel = { id: articles[i].id, name: articles[i].name }; loadArticle(i); const vor = articles.length; document.querySelector('#articleToolbar button[data-cmd="delete"]').onclick(); return { ziel, vor, nach: articles.length, ablage: JSON.parse(localStorage.getItem('kcm_articles')).length, merker: localStorage.getItem('kcm_articles_geloescht_v1') }; });
          await lade();
          const l2 = await p.evaluate((id) => ({ anzahl: articles.length, da: articles.some((x) => x.id === id), sicherung: Object.keys(fullBackupObject().zusatzAblagen || {}).includes('kcm_articles_geloescht_v1') }), l.ziel.id);
          pr(`${d}: A2 gelöschter Standardartikel bleibt nach dem Neuladen gelöscht`, l.nach === l.vor - 1 && l2.anzahl === l.nach && !l2.da, `${l.ziel.id}: ${l.vor} → ${l.nach} → ${l2.anzahl}`);
          pr(`${d}: A2 Merker steht in der Vollsicherung`, l2.sicherung && (l.merker || '').includes(l.ziel.id));
          const l3 = await p.evaluate((ziel) => { window.alert = () => {}; window.confirm = () => true; document.querySelector('#articleToolbar button[data-cmd="new"]').onclick(); el('aId').value = ziel.id; el('aName').value = ziel.name; el('aCategory').value = 'Getränke'; el('aPrice').value = '4,00'; el('aHalfPrice').value = ''; if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; document.querySelector('#articleToolbar button[data-cmd="save"]').onclick(); return { da: articles.some((x) => x.id === ziel.id), merker: localStorage.getItem('kcm_articles_geloescht_v1') }; }, l.ziel);
          await lade();
          const l4 = await p.evaluate((id) => (articles.find((x) => x.id === id) || {}).price, l.ziel.id);
          pr(`${d}: A2 dieselbe Nummer lässt sich neu anlegen und bleibt (Merker aufgehoben)`, l3.da && !(l3.merker || '').includes(l.ziel.id) && l4 === 4, `${l4}`);
          // alle bis auf einen löschen: nichts kommt zurück
          const l5 = await p.evaluate(() => { const m = []; window.alert = (t) => m.push(String(t)); window.confirm = () => true; const fest = ['glasminus', 'zangeminus', 'glaszangebundleminus']; let i;
            const vorFest = articles.length; loadArticle(articles.findIndex((x) => x.id === 'glasminus')); document.querySelector('#articleToolbar button[data-cmd="delete"]').onclick(); const festBleibt = articles.length === vorFest && articles.some((x) => x.id === 'glasminus');
            while ((i = articles.findIndex((x) => !fest.includes(x.id))) >= 0 && articles.filter((x) => !fest.includes(x.id)).length > 1) { loadArticle(i); document.querySelector('#articleToolbar button[data-cmd="delete"]').onclick(); } return { ids: articles.map((x) => x.id).sort(), festBleibt, meldung: m[0] || '' }; });
          await lade(); const l6 = await p.evaluate(() => articles.map((x) => x.id).sort());
          pr(`${d}: A2 Pfand-Rücknahme-Artikel lassen sich nicht löschen (das Programm legt sie immer wieder an) – mit Klartext`, l5.festBleibt && /Pfandrückgabe/.test(l5.meldung), l5.meldung.slice(0, 70));
          pr(`${d}: A2 alle übrigen bis auf einen gelöscht: nach dem Neuladen kommt nichts zurück`, l5.ids.length === 4 && l6.join() === l5.ids.join(), `${l5.ids.length} → ${l6.join(',')}`);
          // A4 geplante Preisänderung
          const pa = await p.evaluate(() => { const m = []; window.alert = (t) => m.push(String(t)); window.confirm = () => true; loadArticle(0); const vor = priceHistory.length;
            el('priceValidDate').value = '2030-01-01'; el('priceNew').value = ''; el('schedulePriceChange').onclick(); const leer = { anzahl: priceHistory.length - vor, meldung: m.at(-1) || '' };
            el('priceNew').value = '4,5,0'; el('schedulePriceChange').onclick(); const unsinn = priceHistory.length - vor;
            el('priceNew').value = '4,50'; el('priceValidDate').value = '2030-01-01'; el('schedulePriceChange').onclick(); return { leer, unsinn, gut: priceHistory.length - vor, neu: priceHistory.at(-1)?.newPrice, status: priceHistory.at(-1)?.status, aktuell: el('priceCurrent').value }; });
          pr(`${d}: A4 leeres Feld und Unsinn planen keine Preisänderung (leer galt als 0,00 €)`, pa.leer.anzahl === 0 && /gültigen neuen Preis/.test(pa.leer.meldung) && pa.unsinn === 0, pa.leer.meldung);
          pr(`${d}: A4 „4,50“ wird als 4,50 € geplant`, pa.gut === 1 && pa.neu === 4.5 && pa.status === 'scheduled', `${pa.neu} ${pa.status} ${pa.aktuell}`);
        }
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | ').slice(0, 160));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('FEHLER', e); process.exit(1); });
