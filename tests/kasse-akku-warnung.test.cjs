/* KC-KASSE-AKKU-WARNUNG (16.12.2026, Betreiber):
   „Bei Unterschreiten eines Grenzwertes (einstellbar) sollen Warnungen kommen. Z. B. in der Kassensoftware erscheint
    ein Meldefenster oder es blinkt was … damit im dicken Geschäftsandrang nicht der Akku leer ist.“
   Geprüft wird:
   1. Regeln (reine Funktionen): Grenzwert, halber Grenzwert, lädt, unbekannt – unbekannt ist nie „gut“.
   2. PC-Manager: Geräte-Leiste und Infofenster warnen mit dem Grenzwert der Kasse (ohne gemeldeten Wert wie bisher 30/15).
   3. Kasse und Schulungskasse im Browser mit nachgestelltem Akku: Meldefenster, blinkendes Zeichen, „Verstanden“,
      zweite Meldung beim halben Grenzwert, Ladegerät räumt auf, Einstellung in MEHR → Einstellungen, Grenzwert im
      Lebenszeichen, Tablet ohne Akku-Meldung zeigt nichts und sagt es offen.
   4. Kasse = Schulungskasse, Seite und Zwischenspeicher laden dieselbe Fassung (atomar).
   Aufruf: node tests/kasse-akku-warnung.test.cjs   (BILD=<Ordner> legt Bildschirmfotos ab) */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const BILD = process.env.BILD || '';

// ---------------------------------------------------------------- 1. Regeln der Kasse
{
  const lager = {}; const zeit = [];
  const knoten = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, addEventListener() {}, appendChild() {}, querySelector: () => knoten(), style: {} });
  const win = { localStorage: { getItem: (k) => (k in lager ? lager[k] : null), setItem: (k, v) => { lager[k] = String(v); } }, setInterval: (fn) => zeit.push(fn), setTimeout: (fn) => zeit.push(fn),
    document: { readyState: 'complete', body: knoten(), head: knoten(), documentElement: knoten(), getElementById: () => null, querySelector: () => null, createElement: knoten, addEventListener() {} } };
  win.window = win; vm.runInNewContext(lies('pos/kc-akku-warnung.js'), win);
  const A = win.KCAkkuWarnung, b = (stand, laedt, g) => A.bewerte({ stand, laedt }, g);
  pr('Regel: Voreinstellung 30 %, Stufen 15/20/30/40/50', A.grenze() === 30 && A.stufen.join() === '15,20,30,40,50');
  pr('Regel: über dem Grenzwert → gut', b(31, false, 30).art === 'gut');
  pr('Regel: genau am Grenzwert → Warnung Stufe 1', b(30, false, 30).art === 'warnung' && b(30, false, 30).stufe === 1);
  pr('Regel: halber Grenzwert → Stufe 2 („fast leer“)', b(16, false, 30).stufe === 1 && b(15, false, 30).stufe === 2 && b(7, false, 15).stufe === 2 && b(8, false, 15).stufe === 1);
  pr('Regel: lädt → keine Warnung, auch bei 3 %', b(3, true, 30).art === 'laedt');
  pr('Regel: Warnung aus → keine Warnung', b(3, false, null).art === 'aus');
  pr('Regel: unbekannt bleibt unbekannt (nie „gut“)', [null, undefined, { unbekannt: true, stand: null, laedt: null, grund: 'keine_sichere_seite' }, { stand: 50 }, { stand: NaN, laedt: false }, { stand: 140, laedt: false }, { stand: '50', laedt: false }]
    .every((a) => A.bewerte(a, 30).art === 'unbekannt'));
  pr('Regel: Grund der fehlenden Messung wird durchgereicht', A.bewerte({ unbekannt: true, grund: 'keine_sichere_seite' }, 30).grund === 'keine_sichere_seite');
  A.setze(50); const g50 = A.grenze(); A.setze(33); const gFalsch = A.grenze(); A.setze('aus'); const gAus = A.grenze(); lager['kc-akku-warnung'] = 'quatsch';
  pr('Einstellung: 50 gilt, ungültiger Wert ändert nichts, „aus“ = null, kaputter Speicher → Voreinstellung', g50 === 50 && gFalsch === 50 && gAus === null && A.grenze() === 30, `${g50}/${gFalsch}/${gAus}/${A.grenze()}`);
}

// ---------------------------------------------------------------- 2. PC-Manager: Leiste und Infofenster
{
  const kiste = { console }; vm.runInNewContext(lies('pc-manager/kc-geraete-leiste.js'), kiste);
  const { kasseZustand, akkuStufe } = kiste.KCGeraeteLeiste;
  const k = (akku, mehr) => kasseZustand({ dienst: true, gekoppelt: true, lebenszeichen: { zuletztGehoertVorSek: 4 }, akku, ...(mehr || {}) });
  pr('PC-Manager: ohne gemeldeten Grenzwert wie bisher gelb ab 30 %, rot ab 15 %', akkuStufe({ stand: 31, laedt: false }).ton === 'ok' && akkuStufe({ stand: 30, laedt: false }).ton === 'warn' && akkuStufe({ stand: 15, laedt: false }).ton === 'rot');
  pr('PC-Manager: Grenzwert der Kasse gilt (50 → gelb ab 50, rot ab 25)', akkuStufe({ stand: 45, laedt: false, warnAb: 50 }).ton === 'warn' && akkuStufe({ stand: 25, laedt: false, warnAb: 50 }).ton === 'rot' && akkuStufe({ stand: 20, laedt: false, warnAb: 15 }).ton === 'ok');
  pr('PC-Manager: lädt → in Ordnung; unbekannt → keine Bewertung', akkuStufe({ stand: 5, laedt: true }).ton === 'ok' && akkuStufe({ unbekannt: true, stand: null }) === null && akkuStufe(null) === null);
  const w = k({ stand: 18, laedt: false, warnAb: 30 });
  pr('Leiste: verbundene Kasse mit schwachem Akku → grün, Wort „Akku 18 %“, Hinweis nennt Ladegerät', w.farbe === 'gruen' && w.wort === 'Akku 18 %' && w.akkuWarnung === 'warn' && /Ladegerät/.test(w.hinweis), JSON.stringify(w));
  pr('Leiste: beim halben Grenzwert rot markiert', k({ stand: 9, laedt: false, warnAb: 30 }).akkuWarnung === 'rot');
  pr('Leiste: guter, ladender oder unbekannter Akku → weiter „verbunden“', k({ stand: 80, laedt: false }).wort === 'verbunden' && k({ stand: 9, laedt: true }).wort === 'verbunden' && k({ unbekannt: true, stand: null }).wort === 'verbunden' && k(null).wort === 'verbunden');
  pr('Leiste: Wartung und Standby gehen vor (Update, Training, Bildschirm aus)', k({ stand: 9, laedt: false }, { update: true }).wort === 'Update' && k({ stand: 9, laedt: false }, { training: true }).wort === 'Training'
    && kasseZustand({ dienst: true, gekoppelt: true, lebenszeichen: { zuletztGehoertVorSek: 4, standby: true }, akku: { stand: 9, laedt: false } }).wort === 'Bildschirm aus');
  pr('Leiste: ohne frisches Lebenszeichen keine Akku-Aussage (rot „keine Verbindung“)', kasseZustand({ dienst: true, gekoppelt: true, lebenszeichen: { zuletztGehoertVorSek: 4000 }, akku: { stand: 9, laedt: false } }).wort === 'keine Verbindung');
  const info = lies('pc-manager/kc-geraete-info.js');
  pr('Infofenster: nimmt dieselbe Regel und zeigt „Warnung ab … %“', /KCGeraeteLeiste\.akkuStufe\(a\)/.test(info) && /Warnung ab \$\{akkuSt\.ab\} %/.test(info) && !/a\.stand <= 15 &&/.test(info));
  for (const d of ['kc-geraete-leiste.js', 'kc-geraete-info.js']) pr(`PC-Manager und Schulungs-Manager: ${d} gleich`, lies('pc-manager/' + d) === lies('schulung/pc-manager/' + d));
  for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: Seite lädt Leiste 1.4.0 und Infofenster 1.3.0`, lies(d + '/index.html').includes('kc-geraete-leiste.js?build=1.4.0') && lies(d + '/index.html').includes('kc-geraete-info.js?build=1.3.1'));
}

// ---------------------------------------------------------------- 4. atomar (vor dem Browser, braucht ihn nicht)
pr('Schulungskasse hat denselben Baustein, Sender und dieselbe Einstellungszeile', ['kc-akku-warnung.js', 'kc-sync-live-event.js', 'kc-bedienung-farbig.js'].every((d) => lies('pos/' + d) === lies('schulung/pos/' + d)));
for (const d of ['pos', 'schulung/pos']) {
  const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
  pr(`${d}: Seite und Zwischenspeicher laden kc-akku-warnung.js 1.0.0, Sender 0.8.1, Einstellungen 0.1.7`,
    ['kc-akku-warnung.js?build=1.0.0', 'kc-sync-live-event.js?build=0.9.4', 'kc-bedienung-farbig.js?build=0.1.9'].every((x) => h.includes(x) && sw.includes(`"./${x}"`)));
}
pr('Alte Browser: Baustein ohne „inset“', !/inset\s*:/.test(lies('pos/kc-akku-warnung.js')));

// ---------------------------------------------------------------- 3. Kasse im Browser
(async () => {
  const PORT = Number(process.env.P || 8996); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  // akku: { level, charging } = nachgestellter Akku · null = der Browser bietet die Schnittstelle nicht an
  const oeffnen = async (seite, akku) => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, hasTouch: true, deviceScaleFactor: BILD ? 2 : 1 });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    await p.addInitScript((a) => {
      if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
      if (a === null) { try { Object.defineProperty(Navigator.prototype, 'getBattery', { value: undefined, configurable: true }); } catch (e) { navigator.getBattery = undefined; } return; }
      const lauscher = {}; const akku = { level: a.level, charging: a.charging, addEventListener: (n, fn) => { (lauscher[n] = lauscher[n] || []).push(fn); } };
      window.__akku = (level, charging) => { akku.level = level; akku.charging = charging; ['levelchange', 'chargingchange'].forEach((n) => (lauscher[n] || []).forEach((fn) => fn())); window.KCAkkuWarnung.pruefe(); };
      Object.defineProperty(Navigator.prototype, 'getBattery', { value: () => Promise.resolve(akku), configurable: true });
    }, akku);
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(1000);
    await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    return { c, p, js };
  };
  const bild = (p) => p.evaluate(() => {
    const sicht = (e) => { if (!e) return false; const r = e.getBoundingClientRect(), st = getComputedStyle(e); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const z = document.getElementById('kcAkkuZeichen'), fe = document.getElementById('kcAkkuFenster'), ok = document.getElementById('kcAkkuOk');
    const zr = z ? z.getBoundingClientRect() : null, okr = ok ? ok.getBoundingClientRect() : null;
    return { zeichen: sicht(z), zeichenText: z ? z.textContent : '', rahmen: (() => { const r = document.getElementById('kcAkkuRahmen'); return !!r && sicht(r) && getComputedStyle(r).pointerEvents === 'none' && getComputedStyle(r).animationName === 'kcAkkuRahmenBlink'; })(), blinkt: z ? getComputedStyle(z).animationName : '', zeichenH: z ? Math.round(z.getBoundingClientRect().height) : 0,
      zeichenImBild: !!zr && zr.left >= 0 && zr.right <= innerWidth && zr.top >= 0 && zr.bottom <= innerHeight,
      fenster: sicht(fe), dringend: !!fe && fe.classList.contains('dringend'), titel: fe ? fe.querySelector('#kcAkkuTitel').textContent : '', text: fe ? fe.querySelector('#kcAkkuText').textContent : '',
      okH: okr ? Math.round(okr.height) : 0, okX: okr ? okr.left + okr.width / 2 : 0, okY: okr ? okr.top + okr.height / 2 : 0,
      korb: typeof state !== 'undefined' ? state.cart.reduce((m, x) => m + (Number(x.qty) || 0), 0) : -1 };
  });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const n = seite;
      // ---- Akku gut: nichts zu sehen
      const { c, p, js } = await oeffnen(seite, { level: 0.8, charging: false });
      await p.evaluate(() => window.KCAkkuWarnung.pruefe());
      let z = await bild(p);
      pr(`${n}: 80 % → kein Zeichen, kein Fenster`, !z.zeichen && !z.fenster, JSON.stringify(z));
      const korbVorher = z.korb;
      // ---- unter den Grenzwert: Fenster + blinkendes Zeichen
      await p.evaluate(() => window.__akku(0.28, false)); z = await bild(p);
      pr(`${n}: 28 % (Grenzwert 30) → Meldefenster „Akku nur noch 28 %“ mit Ladegerät-Hinweis`, z.fenster && !z.dringend && z.titel === 'Akku nur noch 28 %' && /Ladegerät/.test(z.text), JSON.stringify(z));
      pr(`${n}: Akku-Zeichen „Akku 28 %“ blinkt oben im Bild, schmal (≤ 32 px), dazu ein blinkender Rahmen, der keine Tipps annimmt`, z.zeichen && z.rahmen && z.zeichenImBild && /28 %/.test(z.zeichenText) && z.blinkt === 'kcAkkuBlink' && z.zeichenH <= 32, JSON.stringify(z));
      pr(`${n}: Taste „Verstanden“ groß (≥ 80 px)`, z.okH >= 80, String(z.okH));
      if (BILD) await p.screenshot({ path: path.join(BILD, `akku_fenster_${seite.replace('/', '_')}.png`) });
      // ---- Tipp genau beim Erscheinen und Tipp daneben tun nichts
      await p.touchscreen.tap(z.okX, z.okY); await p.waitForTimeout(100);
      pr(`${n}: Tipp auf „Verstanden“ genau beim Erscheinen wird nicht angenommen`, (await bild(p)).fenster);
      await p.waitForTimeout(800);
      await p.touchscreen.tap(300, 400); await p.waitForTimeout(200); z = await bild(p);
      pr(`${n}: Tipp neben die Karte schließt nichts und bucht nichts`, z.fenster && z.korb === korbVorher, `Korb ${z.korb}/${korbVorher}`);
      await p.touchscreen.tap(z.okX, z.okY); await p.waitForTimeout(200); z = await bild(p);
      pr(`${n}: „Verstanden“ schließt das Fenster, Rahmen und Zeichen blinken weiter`, !z.fenster && z.zeichen && z.rahmen);
      // Der Rahmen darf das Verkaufen nicht stören: ein Artikel am Rand lässt sich weiter antippen
      const kachel = await p.evaluate(() => { const k = document.querySelector('.product-tile'); const r = k.getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2 }; });
      const oben = await p.evaluate((k) => { const e = document.elementFromPoint(k.x, k.y); return !!e && !e.closest('#kcAkkuRahmen, #kcAkkuZeichen'); }, kachel);
      pr(`${n}: unter dem Rahmen bleibt die Kasse bedienbar`, oben);
      if (BILD) await p.screenshot({ path: path.join(BILD, `akku_zeichen_${seite.replace('/', '_')}.png`) });
      // ---- weiter fallend: kein zweites Fenster, erst beim halben Grenzwert
      await p.evaluate(() => window.__akku(0.22, false)); z = await bild(p);
      pr(`${n}: 22 % → kein neues Fenster, Zeichen zeigt den neuen Stand`, !z.fenster && /22 %/.test(z.zeichenText), z.zeichenText);
      await p.evaluate(() => window.__akku(0.14, false)); z = await bild(p);
      pr(`${n}: 14 % (halber Grenzwert) → Fenster „Akku fast leer: 14 %“`, z.fenster && z.dringend && z.titel === 'Akku fast leer: 14 %' && /Sofort/.test(z.text), JSON.stringify(z));
      // ---- Zeichen antippen zeigt die Meldung wieder
      await p.waitForTimeout(800); await p.touchscreen.tap(z.okX, z.okY); await p.waitForTimeout(200);
      await p.evaluate(() => document.getElementById('kcAkkuZeichen').click()); z = await bild(p);
      pr(`${n}: Tipp auf das Zeichen zeigt die Meldung noch einmal`, z.fenster && z.dringend);
      // ---- Ladegerät: alles weg, ohne Tipp
      await p.evaluate(() => window.__akku(0.14, true)); z = await bild(p);
      pr(`${n}: Ladegerät angeschlossen → Fenster, Rahmen und Zeichen gehen von selbst weg`, !z.fenster && !z.zeichen && !z.rahmen, JSON.stringify(z));
      await p.evaluate(() => window.__akku(0.14, false)); z = await bild(p);
      pr(`${n}: Ladegerät wieder ab bei 14 % → Meldung kommt erneut`, z.fenster && z.dringend && z.zeichen);
      await p.evaluate(() => window.__akku(0.9, false));
      // ---- Einstellung in MEHR → Einstellungen und Grenzwert im Lebenszeichen
      const ei = await p.evaluate(async () => {
        const A = window.KCAkkuWarnung, wahl = () => window.KCSyncLiveEvent.akku().warnAb;
        const vor = wahl(); A.setze(50); const mit50 = wahl(); window.__akku(0.45, false); const warnt50 = A.zustand().art;
        A.setze('aus'); const aus = wahl(), ausArt = A.zustand().art, ausZeichen = !!document.getElementById('kcAkkuZeichen'), ausFenster = A.fensterOffen();
        A.setze(30);
        return { vor, mit50, warnt50, aus, ausArt, ausZeichen, ausFenster, hilfe: A.hilfe() };
      });
      pr(`${n}: Lebenszeichen meldet den Grenzwert (30 → 50), „Aus“ meldet keinen`, ei.vor === 30 && ei.mit50 === 50 && ei.aus === null, JSON.stringify(ei));
      pr(`${n}: Grenzwert 50 warnt bei 45 %; „Aus“ zeigt weder Zeichen noch Fenster`, ei.warnt50 === 'warnung' && ei.ausArt === 'aus' && !ei.ausZeichen && !ei.ausFenster, JSON.stringify(ei));
      await p.evaluate(() => window.__akku(0.9, false));
      await p.evaluate(() => document.getElementById('moreBtn')?.click()); await p.waitForTimeout(500);
      await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /Einstellungen/.test(x.textContent) && x.closest('dialog[open]'))?.click()); await p.waitForTimeout(400);
      const zeile = await p.evaluate(() => { const zl = document.querySelector('#kcMehrEinst [data-kc-zeile="akku"]'); if (!zl) return null;
        return { name: zl.querySelector('.kc-me-name').textContent, wahl: [...zl.querySelectorAll('[data-kc-wert]')].map((x) => x.textContent.trim()).join('|'), aktiv: [...zl.querySelectorAll('[data-kc-wert].aktiv')].map((x) => x.dataset.kcWert).join() }; });
      pr(`${n}: Zeile „Akku-Warnung ab“ mit Aus/15/20/30/40/50 %, 30 gewählt, zeigt den Stand`, !!zeile && /Akku-Warnung ab/.test(zeile.name) && /jetzt 90 %/.test(zeile.name) && zeile.wahl === 'Aus|15 %|20 %|30 %|40 %|50 %' && zeile.aktiv === '30', JSON.stringify(zeile));
      await p.evaluate(() => document.querySelector('#kcMehrEinst [data-kc-zeile="akku"] [data-kc-wert="40"]').click()); await p.waitForTimeout(300);
      pr(`${n}: Tipp auf „40 %“ stellt um und bleibt nach dem Neuladen`, await p.evaluate(() => window.KCAkkuWarnung.grenze() === 40 && localStorage.getItem('kc-akku-warnung') === '40'));
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      // ---- kleine Kopfzeile: das Zeichen bleibt sichtbar
      await p.evaluate(() => { window.KCKopfKlein && window.KCKopfKlein.setze(true); window.__akku(0.2, false); }); await p.waitForTimeout(300); z = await bild(p);
      const kopfGanz = await p.evaluate(() => { const a = document.getElementById('headerExitBtn').getBoundingClientRect(), k = document.querySelector('.kc-bereich.kopf').getBoundingClientRect(); return a.bottom <= k.bottom + 1; });
      pr(`${n}: Kopfzeile „Klein“ → Akku-Zeichen sichtbar, Kopf bleibt unverändert (Ausgang ganz im Kopf)`, z.zeichen && z.zeichenImBild && kopfGanz, JSON.stringify({ zeichen: z.zeichen, imBild: z.zeichenImBild, kopfGanz }));
      if (BILD) { await p.waitForTimeout(800); await p.touchscreen.tap(z.okX, z.okY); await p.waitForTimeout(200); await p.screenshot({ path: path.join(BILD, `akku_kopf_klein_${seite.replace('/', '_')}.png`) }); }
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.slice(0, 3).join(' | '));
      await c.close();

      // ---- Tablet meldet keinen Akkustand: nichts anzeigen, offen sagen
      const o = await oeffnen(seite, null);
      const u = await o.p.evaluate(() => { const A = window.KCAkkuWarnung; A.pruefe(); const zc = document.getElementById('kcAkkuZeichen');
        return { art: A.zustand().art, zeichen: !!zc, fenster: A.fensterOffen(), hilfe: A.hilfe(), meldung: window.KCSyncLiveEvent.akku() }; });
      pr(`${n}: Tablet ohne Akku-Meldung → unbekannt, kein Zeichen, kein Fenster`, u.art === 'unbekannt' && !u.zeichen && !u.fenster && u.meldung.unbekannt === true, JSON.stringify(u));
      pr(`${n}: die Einstellungszeile sagt offen, dass die Warnung hier nicht möglich ist`, /meldet keinen Akkustand/.test(u.hilfe), u.hilfe);
      pr(`${n}: keine Skriptfehler (ohne Akku-Meldung)`, o.js.length === 0, o.js.slice(0, 3).join(' | '));
      await o.c.close();
    }
  } catch (e) { f++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
  await b.close(); s.close();
  console.log(f ? `\n${f} Prüfung(en) rot` : '\nAlle Prüfungen grün');
  process.exit(f ? 1 : 0);
})();
