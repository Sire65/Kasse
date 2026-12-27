/* r173 (23.12.2026) – Korrekturen aus der siebten Prüfung, Teil PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-sieben-manager.test.cjs
   M1 Artikel speichern: doppelte Artikelnummer, leere Nummer/Bezeichnung werden abgelehnt (vorher still gespeichert / „ART-1“).
   M2 Beschädigte Ablage (abgeschnittenes JSON): PC-Manager startet ohne Skriptfehler, zeigt eine rote Meldung, hebt den
      Rohinhalt als Kopie auf. Gelingt die Kopie nicht, wird die beschädigte Ablage NICHT überschrieben.
   M3 Reiter „Praxistest“ ist beim Öffnen gefüllt. M4 Zahlart-Filter ohne „Karte“.
   M5 Wiederherstellung prüft das Speichern; unlesbare Sicherungsdatei wird deutsch gemeldet. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (6 min) überschritten'); process.exit(1); }, 6 * 60 * 1000).unref();
const KAPUTT_VERKAEUFE = '{"format":"KC_SALES_COMPACT_V1","a":[["x","X"]],"d":[["t1","1","2026-12-2', KAPUTT_ABSCHLUSS = '[{"closingId":"A1","registerId":"KASSE-01"';

(async () => {
  console.log('— Quelltext —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html');
    pr(`${d}: app.js mit neuer Kennung geladen`, h.includes('app.js?build=20261227-sicherung-erinnerung'));
    pr(`${d}: Ablagen werden abgesichert gelesen (kein ungeschütztes JSON.parse beim Start)`, (a.match(/^let [^\n]*kcmLies\("kcm_/gm) || []).length >= 20 && !/^let (groups|articles|closings|cashCounts|settings|registers)=JSON\.parse\(localStorage/m.test(a) && a.includes('let sales=kcmLiesVerkaeufe(),'));
    pr(`${d}: Wiederherstellung prüft saveAll und meldet unlesbare Datei deutsch`, a.includes('if(!saveAll())throw new Error("Speicher voll")') && a.includes('Die Sicherung konnte nicht vollständig gespeichert werden') && a.includes('Die Datei ist keine lesbare Sicherung'));
    pr(`${d}: M4 Zahlart-Filter ohne „Karte“`, !/<option value="card">/.test(h) && /<option value="cash">Bar bezahlte Bons/.test(h));
    pr(`${d}: Fernverkehr meldet deutsch statt „Failed to fetch“`, lies(d + '/kc-fernverkehr-dashboard.js').includes('keine Verbindung zur Datenbank'));
  }
  pr('Kasse: Feierabend meldet deutsch statt „Failed to fetch“', lies('pos/kc-feierabend.js').includes('Der Kassen-PC ist nicht erreichbar. Bitte WLAN und Kassen-PC prüfen.'));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-sieben-manager.test.cjs'));

  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    const oeffne = async (d, vorher) => {
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      if (vorher) await ctx.addInitScript(vorher.fn, vorher.arg);
      const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await p.waitForTimeout(2500);
      return { ctx, p, js };
    };
    try {
      for (const d of ['pc-manager', 'schulung/pc-manager']) {
        console.log(`— ${d}: Artikel, Praxistest —`);
        let { ctx, p, js } = await oeffne(d);
        const m = await p.evaluate(() => {
          const o = { meldungen: [] }; window.alert = (t) => { o.meldungen.push(String(t)); }; window.confirm = (t) => { o.meldungen.push('?' + String(t)); return false; };
          const knopf = (c) => document.querySelector(`#articleToolbar button[data-cmd="${c}"]`);
          o.praxis = document.getElementById('practiceSteps').children.length;
          o.vorher = articles.length; const vorhanden = articles[0];
          const fuelle = (id, name, preis) => { knopf('new').onclick(); el('aId').value = id; el('aName').value = name; el('aPrice').value = preis; if (window.KCMwstManager?.steuerfeld) window.KCMwstManager.steuerfeld(19); el('aTax').value = '19'; };
          fuelle(vorhanden.id, 'Doppelt', '1'); knopf('save').onclick(); o.nachDoppelt = articles.length; o.m1 = o.meldungen.at(-1) || '';
          fuelle(String(vorhanden.id).toUpperCase() === vorhanden.id ? String(vorhanden.id).toLowerCase() : String(vorhanden.id).toUpperCase(), 'Doppelt klein/groß', '1'); knopf('save').onclick(); o.nachDoppelt2 = articles.length;
          fuelle('', 'Ohne Nummer', '1'); knopf('save').onclick(); o.nachLeer = articles.length; o.m2 = o.meldungen.at(-1) || '';
          fuelle('P7-NEU', '', '1'); knopf('save').onclick(); o.nachOhneName = articles.length;
          fuelle('P7-MINUS', 'Minus', '-2'); knopf('save').onclick(); o.nachMinus = articles.length; o.m3 = o.meldungen.at(-1) || '';
          fuelle('P7-OK', 'Neuer Artikel', '3.456'); knopf('save').onclick(); o.dreiStellen = articles.length; o.m5 = o.meldungen.at(-1) || ''; /* r177: drei Nachkommastellen werden abgelehnt statt still gerundet */ el('aPrice').value = '3,46'; knopf('save').onclick(); o.nachGut = articles.length; o.preis = (articles.find((x) => x.id === 'P7-OK') || {}).price;
          // r175: Komma und Punkt gelten unabhängig von der Systemsprache; Unsinn wird abgelehnt
          fuelle('P7-KOMMA', 'Komma-Preis', '3,50'); knopf('save').onclick(); o.komma = (articles.find((x) => x.id === 'P7-KOMMA') || {}).price;
          const vorUnsinn = articles.length; fuelle('P7-UNSINN', 'Unsinn', '3,5,0'); knopf('save').onclick(); o.unsinn = articles.length === vorUnsinn; o.m4 = o.meldungen.at(-1) || '';
          o.feldArt = el('aPrice').type;
          o.keinErsatzname = !articles.some((x) => /^ART-\d+$/.test(String(x.id)) && /^Artikel \d+$/.test(String(x.name)));
          return o;
        });
        pr(`${d}: M1 doppelte Artikelnummer abgelehnt (auch bei anderer Groß-/Kleinschreibung)`, m.nachDoppelt === m.vorher && m.nachDoppelt2 === m.vorher && /gibt es schon/.test(m.m1), m.m1.slice(0, 70));
        pr(`${d}: M1 leere Nummer / leere Bezeichnung abgelehnt, kein „ART-1 / Artikel 1“`, m.nachLeer === m.vorher && m.nachOhneName === m.vorher && /erforderlich/.test(m.m2) && m.keinErsatzname);
        pr(`${d}: M1 Minuspreis nur nach Rückfrage (hier: abgelehnt)`, m.nachMinus === m.vorher && /^\?.*negativ/.test(m.m3), m.m3.slice(0, 60));
        pr(`${d}: M1 gültiger Artikel wird gespeichert; drei Nachkommastellen werden abgelehnt (r177, vorher still gerundet)`, m.dreiStellen === m.vorher && /höchstens zwei Nachkommastellen/.test(m.m5) && m.nachGut === m.vorher + 1 && m.preis === 3.46, String(m.preis));
        pr(`${d}: r175 „3,50“ wird 3,50 € (nicht 350), Unsinn wird abgelehnt, Feld ist ein Textfeld`, m.komma === 3.5 && m.unsinn && /kein gültiger Betrag/.test(m.m4) && m.feldArt === 'text', `${m.komma} ${m.feldArt}`);
        pr(`${d}: M3 Praxistest beim Öffnen gefüllt`, m.praxis > 0, String(m.praxis));
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();

        console.log(`— ${d}: beschädigte Ablagen —`);
        ({ ctx, p, js } = await oeffne(d, { fn: (k) => { if (!localStorage.getItem('p7_gesetzt')) { localStorage.setItem('p7_gesetzt', '1'); localStorage.setItem('kcm_sales', k.v); localStorage.setItem('kcm_closings', k.a); } }, arg: { v: KAPUTT_VERKAEUFE, a: KAPUTT_ABSCHLUSS } }));
        const k = await p.evaluate(() => { const box = document.getElementById('kcmAblageBeschaedigt'); return { text: box ? box.textContent : '', sichtbar: !!box && box.getBoundingClientRect().height > 0, kopieV: localStorage.getItem('kcm_beschaedigt:kcm_sales'), kopieA: localStorage.getItem('kcm_beschaedigt:kcm_closings'), artikel: articles.length, verkaeufe: sales.length, abschluesse: closings.length, knoepfe: box ? box.querySelectorAll('button').length : 0 }; });
        pr(`${d}: M2 startet trotz beschädigter Verkäufe und Abschlüsse ohne Skriptfehler`, js.length === 0 && k.artikel > 0 && (d.startsWith('schulung') || (k.verkaeufe === 0 && k.abschluesse === 0)), js.slice(0, 2).join(' | '));   // Schulung füllt danach Vorführdaten ein
        // Die Schulung füllt beim Start absichtlich Vorführdaten ein (kc-vorfuehrdaten.js) und lädt neu – Meldung und Kopie werden deshalb
        // nur im echten PC-Manager geprüft; in der Schulung zählt, dass sie trotz beschädigter Ablage ohne Skriptfehler startet.
        if (d.startsWith('schulung')) { await ctx.close(); continue; }
        pr(`${d}: M2 rote Meldung nennt Verkäufe und Tagesabschlüsse`, k.sichtbar && /beschädigt/.test(k.text) && /Verkäufe/.test(k.text) && /Tagesabschlüsse/.test(k.text) && k.knoepfe === 2, k.text.slice(0, 90));
        pr(`${d}: M2 Rohinhalt als Kopie aufgehoben`, k.kopieV === KAPUTT_VERKAEUFE && k.kopieA === KAPUTT_ABSCHLUSS);
        await p.reload(); await p.waitForTimeout(2000);
        const k2 = await p.evaluate(() => ({ kopieV: localStorage.getItem('kcm_beschaedigt:kcm_sales'), box: !!document.getElementById('kcmAblageBeschaedigt') }));
        pr(`${d}: M2 Kopie bleibt beim nächsten Start unverändert, die Meldung bleibt sichtbar`, k2.kopieV === KAPUTT_VERKAEUFE && k2.box);
        await ctx.close();

        ({ ctx, p, js } = await oeffne(d, { fn: (k) => {
          const echt = Storage.prototype.setItem;
          if (!localStorage.getItem('p7_gesetzt')) { echt.call(localStorage, 'p7_gesetzt', '1'); echt.call(localStorage, 'kcm_sales', k.v); }
          Storage.prototype.setItem = function (s, w) { if (String(s).startsWith('kcm_beschaedigt:')) { const e = new Error('Speicher voll (Test)'); e.name = 'QuotaExceededError'; throw e; } return echt.call(this, s, w); };
        }, arg: { v: KAPUTT_VERKAEUFE } }));
        const o = await p.evaluate(() => { let rueck; try { rueck = saveAll(); } catch (e) { rueck = 'Wurf ' + e.message; } return { roh: localStorage.getItem('kcm_sales'), rueck, text: (document.getElementById('kcmAblageBeschaedigt') || {}).textContent || '' }; });
        pr(`${d}: M2 ohne Platz für die Kopie wird die beschädigte Ablage nicht überschrieben`, o.roh === KAPUTT_VERKAEUFE && /nicht überschrieben/.test(o.text), JSON.stringify(o.rueck) + ' ' + o.text.slice(-90));
        pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden${f ? `, ${f} FEHLER` : ''}`); process.exit(f ? 1 : 0);
})().catch((e) => { console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); process.exit(1); });
