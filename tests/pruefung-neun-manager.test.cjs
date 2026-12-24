/* r178 (23.12.2026) – Korrekturen aus der neunten Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-neun-manager.test.cjs
   N1 Ungültiger Happy-Hour-Preis: nichts gespeichert UND keine Erfolgsmeldung (vorher „✓ Änderungen wurden erfolgreich gespeichert“).
   N2 Nach „Löschen“ zeigt das Formular den nächsten Artikel; „Speichern“ überschreibt keinen fremden Artikel. Abgebrochenes
      Löschen meldet nicht „gelöscht“. Es wird nur einmal gefragt.
   N3 Gelöschte Warengruppe bleibt gelöscht; eine Gruppe mit Artikeln lässt sich nicht löschen.
   N4 Artikel-Import: was „wegfällt“, bleibt nach dem Neuladen weg; was der Import bringt, gilt nicht mehr als gelöscht.
   N5 Core-Katalog bleibt nach einem Besuch der Seite „Happy Hour“ sichtbar.
   N6 Preis aus dem Artikelformular bleibt nach dem Neuladen (wurde von der Preishistorie überschrieben).
   N7 Dieselbe Nummer in anderer Groß-/Kleinschreibung ergibt keinen Doppelartikel. N8 „0 50“ ist kein Betrag. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (8 min) überschritten'); process.exit(1); }, 8 * 60 * 1000).unref();

(async () => {
  console.log('— Quelltext —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const a = lies(d + '/app.js');
    pr(`${d}: Merker für Warengruppen vorhanden und Teil der Vollsicherung`, a.includes('kcm_groups_geloescht_v1') && /VOLLBACKUP_ZUSATZ_ABLAGEN=\[[^\]]*"kcm_groups_geloescht_v1"\]/s.test(a));
    pr(`${d}: Happy-Hour-Seite versteckt keine fremden Seiten mehr`, !/x\.classList\.toggle\('active', an\); x\.hidden = !an;/.test(lies(d + '/kc-happyhour-manager.js')));
    for (const g of ['kc-happyhour-manager.js', 'manager-message-integration-v010.js', 'manager-masterdata-health-v02949.js', 'kc-umsatz-erklaerung.js']) if (d !== 'pc-manager') pr(`${d}: ${g} ist gleich dem echten`, lies('pc-manager/' + g) === lies(d + '/' + g));
  }
  const u = lies('pc-manager/kc-umsatz-erklaerung.js');
  pr('Erklärtexte: Reklamationen stehen bei allen vier Zahlen unter „Abgezogen“', (u.match(/Stornos und Auszahlungen für Reklamationen/g) || []).length === 4 && u.includes("'Verzehr von Personal und Helfern', 'Übungsbons', 'Tage ohne Tagesabschluss'"));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-neun-manager.test.cjs'));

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
        const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
        await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
        await ctx.routeWebSocket(/.*/, (ws) => ws.close());
        const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message));
        let antwort = true; p.on('dialog', (dl) => (antwort ? dl.accept() : dl.dismiss()).catch(() => {}));
        const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && String(window.readArticle).includes('lesenVorher') && !!window.KCManagerMessages, null, { timeout: 30000 }); await p.waitForTimeout(3000); };
        const klick = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
        const leiste = () => p.evaluate(() => { const l = window.KCManagerMessages.history(); return l.length ? l[l.length - 1] : { message: '', type: '' }; });
        const A = (c) => `#articleToolbar button[data-cmd="${c}"]`, G = (c) => `#groupToolbar button[data-cmd="${c}"]`;
        await lade();

        // N1 ungültiger Happy-Hour-Preis
        const n1 = await p.evaluate(() => { const i = articles.findIndex((x) => x.category === 'Getränke' && x.price > 1); loadArticle(i); const vor = articles[i].price; el('aPrice').value = kcmBetragText(vor + 1); el('aHappyHour').checked = true; el('aHappyHourPrice').value = '2,999'; return { i, vor }; });
        await klick(A('save')); await p.waitForTimeout(400);
        const n1b = await p.evaluate((i) => ({ preis: articles[i].price, hh: articles[i].hhAktiv === true }), n1.i), l1 = await leiste();
        pr(`${d}: N1 ungültiger Happy-Hour-Preis: nichts gespeichert, Warnung statt Erfolgsmeldung`, n1b.preis === n1.vor && !/erfolgreich gespeichert/.test(l1.message) && l1.type === 'warning' && /höchstens zwei Nachkommastellen/.test(l1.message), `${l1.type}: ${l1.message.slice(0, 70)}`);
        // Gegenprobe: gültig speichern meldet Erfolg
        await p.evaluate((i) => { loadArticle(i); el('aHappyHour').checked = false; el('aHappyHourPrice').value = ''; }, n1.i);
        await klick(A('save')); await p.waitForTimeout(400); const l1b = await leiste();
        pr(`${d}: N1 Gegenprobe: gültiges Speichern meldet weiter Erfolg`, l1b.type === 'success' && /erfolgreich gespeichert/.test(l1b.message), l1b.message.slice(0, 50));

        // N2 Löschen: abbrechen, dann wirklich
        const n2 = await p.evaluate(() => { const i = articles.findIndex((x) => x.category === 'Speisen'); loadArticle(i); return { i, id: articles[i].id, n: articles.length, naechster: articles[i + 1]?.id || articles[i - 1]?.id, erster: JSON.stringify(articles[0]) }; });
        let fragen = 0; const zaehle = () => fragen++; p.on('dialog', zaehle);
        antwort = false; await klick(A('delete')); await p.waitForTimeout(400); const l2a = await leiste(), n2a = await p.evaluate(() => articles.length);
        pr(`${d}: N2 abgebrochenes Löschen: nichts gelöscht, keine Meldung „gelöscht“, nur eine Frage`, n2a === n2.n && !/gelöscht/.test(l2a.message) && fragen === 1, `${fragen} Frage(n), Leiste: ${l2a.message.slice(0, 40)}`);
        antwort = true; fragen = 0; await klick(A('delete')); await p.waitForTimeout(400); p.off('dialog', zaehle);
        const n2b = await p.evaluate(() => ({ n: articles.length, feld: el('aId').value, aIndex }));
        pr(`${d}: N2 nach dem Löschen zeigt das Formular den nächsten Artikel (nicht den gelöschten)`, n2b.n === n2.n - 1 && n2b.feld !== n2.id && n2b.feld !== '' && fragen === 1, `Feld ${n2b.feld}, ${fragen} Frage(n)`);
        await klick(A('save')); await p.waitForTimeout(400);
        const n2c = await p.evaluate((id) => ({ n: articles.length, zurueck: articles.some((x) => x.id === id), erster: JSON.stringify(articles[0]), merker: localStorage.getItem('kcm_articles_geloescht_v1') || '' }), n2.id);
        pr(`${d}: N2 „Speichern“ danach bringt den gelöschten Artikel nicht zurück und überschreibt keinen anderen`, n2c.n === n2.n - 1 && !n2c.zurueck && (n2.i === 0 || n2c.erster === n2.erster) && n2c.merker.includes(n2.id));

        // N8 Betrag
        const n8 = await p.evaluate(() => [kcmBetrag('0 50'), kcmBetrag('1 50'), kcmBetrag('1 000,50'), kcmBetrag(' 4 € ')]);
        pr(`${d}: N8 „0 50“/„1 50“ sind kein Betrag, „1 000,50“ und „ 4 € “ schon`, Number.isNaN(n8[0]) && Number.isNaN(n8[1]) && n8[2] === 1000.5 && n8[3] === 4, JSON.stringify(n8));

        // N5 Core-Katalog nach Happy Hour
        const n5 = async () => p.evaluate(() => { const s = document.querySelector('.view[data-view-panel="corecatalog"]'); return { hidden: s.hidden, aktiv: s.classList.contains('active'), h: Math.round(s.getBoundingClientRect().height) }; });
        const nav = async (text) => { await p.evaluate((t) => [...document.querySelectorAll('.nav')].find((x) => (x.textContent || '').trim().startsWith(t)).click(), text); await p.waitForTimeout(500); };
        await nav('Core-Katalog'); const k1 = await n5(); await nav('Happy Hour'); const hhAn = await p.evaluate(() => { const s = document.querySelector('.view[data-view-panel="happyhour"]'); return !!s && s.classList.contains('active') && !s.hidden && s.getBoundingClientRect().height > 0; }); await nav('Core-Katalog'); const k2 = await n5();
        pr(`${d}: N5 Core-Katalog ist nach dem Besuch von „Happy Hour“ weiter sichtbar`, k1.h > 0 && hhAn && k2.aktiv && !k2.hidden && k2.h > 0, `${k1.h} px → ${k2.h} px`);

        if (echt) { // die Schulung füllt bei jedem Start ihre Vorführdaten neu – Neuladen-Prüfungen nur im echten Manager
          // N3 Warengruppen
          const n3 = await p.evaluate(() => { const m = []; window.alert = (t) => m.push(String(t)); const voll = groups.findIndex((g) => articles.some((a) => a.category === g.name)); loadGroup(voll); const vor = groups.length; document.querySelector('#groupToolbar button[data-cmd="delete"]').click(); const nachVoll = groups.length;
            document.querySelector('#groupToolbar button[data-cmd="new"]').click(); el('gId').value = 'P9-LEER'; el('gName').value = 'Prüfung 9 leer'; document.querySelector('#groupToolbar button[data-cmd="save"]').click();
            const leer = groups.find((g) => !articles.some((a) => a.category === g.name) && DEFAULT_GROUPS.some((s) => s.id === g.id)); return { vor, nachVoll, meldung: m.find((x) => /liegen noch/.test(x)) || '', leerId: leer ? leer.id : null, leerIdx: leer ? groups.indexOf(leer) : -1 }; });
          pr(`${d}: N3 Warengruppe mit Artikeln lässt sich nicht löschen (Klartext)`, n3.nachVoll === n3.vor && /liegen noch \d+ Artikel/.test(n3.meldung), n3.meldung.slice(0, 60));
          let zielGruppe = n3.leerId;
          if (!zielGruppe) { // keine leere Standardgruppe: eine leeren – Artikel der kleinsten Standardgruppe umhängen
            zielGruppe = await p.evaluate(() => { const g = DEFAULT_GROUPS.map((s) => groups.find((x) => x.id === s.id)).filter((x) => x && x.name !== 'Pfand').sort((a, b) => articles.filter((x) => x.category === a.name).length - articles.filter((x) => x.category === b.name).length)[0]; const andere = groups.find((x) => x !== g).name; articles.forEach((x) => { if (x.category === g.name) x.category = andere; if (Array.isArray(x.alsoIn)) x.alsoIn = x.alsoIn.filter((y) => y !== g.name); }); saveAll(); return g.id; });
          }
          const n3b = await p.evaluate((id) => { loadGroup(groups.findIndex((g) => g.id === id)); const vor = groups.length; document.querySelector('#groupToolbar button[data-cmd="delete"]').click(); return { vor, nach: groups.length, feld: el('gId').value, merker: localStorage.getItem('kcm_groups_geloescht_v1') || '' }; }, zielGruppe);
          await lade();
          const n3c = await p.evaluate((id) => ({ da: groups.some((g) => g.id === id), eigene: groups.some((g) => g.id === 'P9-LEER'), sicherung: Object.keys(fullBackupObject().zusatzAblagen || {}).includes('kcm_groups_geloescht_v1') }), zielGruppe);
          pr(`${d}: N3 gelöschte Standard-Warengruppe bleibt nach dem Neuladen gelöscht; Formular zeigt eine andere Gruppe; Merker in der Sicherung`, n3b.nach === n3b.vor - 1 && n3b.feld !== zielGruppe && n3b.merker.includes(zielGruppe) && !n3c.da && n3c.eigene && n3c.sicherung, `${zielGruppe}: ${n3b.vor} → ${n3b.nach}, nach Neuladen da: ${n3c.da}`);

          // N2 Fortsetzung: der gelöschte Artikel bleibt weg (Neuladen)
          const n2d = await p.evaluate((id) => articles.some((x) => x.id === id), n2.id);
          pr(`${d}: N2 gelöschter Artikel bleibt nach dem Neuladen gelöscht`, !n2d);

          // N4 Import: ohne zwei Standardartikel, mit dem zuvor gelöschten
          const imp = await p.evaluate((geloescht) => { const weg = articles.filter((x) => DEFAULT_ARTICLES.some((s) => s.id === x.id) && !['glasminus', 'zangeminus', 'glaszangebundleminus'].includes(x.id) && x.category !== 'Happy Hour').slice(0, 2).map((x) => x.id); const liste = articles.filter((x) => !weg.includes(x.id)).map((x) => ({ ...x })); const st = DEFAULT_ARTICLES.find((s) => s.id === geloescht); if (st) liste.push({ ...st }); return { weg, json: JSON.stringify(liste), bringt: !!st }; }, n2.id);
          const datei = path.join(require('os').tmpdir(), `p9-import-${process.pid}.json`); fs.writeFileSync(datei, imp.json);
          const [wahl] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), p.evaluate(() => { const k = document.querySelector('#articleToolbar button[data-cmd="import"]'); if (!k) throw new Error('Import-Knopf nicht gefunden'); k.click(); })]);
          await wahl.setFiles(datei); await p.waitForTimeout(1500); fs.unlinkSync(datei);
          const n4a = await p.evaluate((x) => ({ weg: x.weg.every((id) => !articles.some((a) => a.id === id)), da: articles.some((a) => a.id === x.g), merker: localStorage.getItem('kcm_articles_geloescht_v1') || '' }), { weg: imp.weg, g: n2.id });
          await lade();
          const n4b = await p.evaluate((x) => ({ weg: x.weg.every((id) => !articles.some((a) => a.id === id)), da: articles.some((a) => a.id === x.g) }), { weg: imp.weg, g: n2.id });
          pr(`${d}: N4 Import: weggefallene Artikel bleiben nach dem Neuladen weg`, n4a.weg && n4b.weg && imp.weg.every((id) => n4a.merker.includes(id)), imp.weg.join(','));
          pr(`${d}: N4 Import bringt einen gelöschten Artikel zurück – er bleibt, der Merker ist aufgehoben`, imp.bringt && n4a.da && n4b.da && !JSON.parse(n4a.merker || '[]').includes(n2.id));

          // N6 Preishistorie überschreibt den Formularpreis nicht mehr; fällig gewordene Änderungen greifen weiter
          const n6 = await p.evaluate(() => { window.alert = () => {}; const i = articles.findIndex((x) => x.category === 'Getränke' && x.price > 1 && !['glasminus'].includes(x.id)); loadArticle(i); const a = articles[i]; el('priceNew').value = '2,10'; el('priceValidDate').value = '2020-01-01'; el('schedulePriceChange').onclick(); const nachPlan = articles[i].price; loadArticle(i); el('aPrice').value = '2,80'; el('aHalfPrice').value = ''; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); const j = articles.findIndex((x) => x.id !== a.id && x.category === 'Getränke' && x.price > 1); priceHistory.push({ id: 'p9-faellig', articleId: articles[j].id, articleName: articles[j].name, oldPrice: articles[j].price, newPrice: 1.23, validFrom: '2021-01-01T00:00:00.000Z', changedAt: new Date().toISOString(), user: 'Test', reason: '', status: 'scheduled' }); saveAll(); return { id: a.id, nachPlan, nachFormular: articles[i].price, faellig: articles[j].id }; });
          await lade();
          const n6b = await p.evaluate((x) => ({ preis: articles.find((a) => a.id === x.id)?.price, faellig: articles.find((a) => a.id === x.faellig)?.price }), n6);
          pr(`${d}: N6 Formularpreis 2,80 bleibt nach dem Neuladen (vorher wieder 2,10 aus der Historie)`, n6.nachPlan === 2.1 && n6.nachFormular === 2.8 && n6b.preis === 2.8, `${n6.nachPlan} → ${n6.nachFormular} → ${n6b.preis}`);
          pr(`${d}: N6 Gegenprobe: eine fällig gewordene geplante Änderung wird weiter angewendet`, n6b.faellig === 1.23, String(n6b.faellig));

          // N7 Groß-/Kleinschreibung
          const n7 = await p.evaluate(() => { window.alert = () => {}; const i = articles.findIndex((x) => DEFAULT_ARTICLES.some((s) => s.id === x.id) && x.id === x.id.toLowerCase() && x.category === 'Getränke'); const id = articles[i].id; loadArticle(i); document.querySelector('#articleToolbar button[data-cmd="delete"]').click(); document.querySelector('#articleToolbar button[data-cmd="new"]').click(); el('aId').value = id.toUpperCase(); el('aName').value = 'Prüfung 9 groß'; el('aCategory').value = 'Getränke'; el('aPrice').value = '3,00'; el('aHalfPrice').value = ''; if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; if (el('aHappyHour')) el('aHappyHour').checked = false; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); return { id, da: articles.some((x) => x.id === id.toUpperCase()) }; });
          await lade();
          const n7b = await p.evaluate((id) => articles.filter((x) => String(x.id).toLowerCase() === id).map((x) => x.id), n7.id);
          pr(`${d}: N7 „${n7.id.toUpperCase()}“ neu angelegt: nach dem Neuladen kein Doppel mit „${n7.id}“`, n7.da && n7b.length === 1 && n7b[0] === n7.id.toUpperCase(), n7b.join(','));
        }
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | ').slice(0, 160));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error('FEHLER', e); process.exit(1); });
