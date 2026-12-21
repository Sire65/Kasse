/* KC-KASSE-BON-ZEILE (18.12.2026, Betreiber):
   „Baue die Bon-Zeile oben im Warenkorb der Kasse, Variante 1 aus dem Konzept. Mach aber eine etwas dickere Linie
    unter die Anzeige und mach unter Einstellungen, ob die Zeile eingeblendet werden soll. Wenn ja, dann auch oben im
    Warnfenster links neben den Mülleimer.“
   Geprüft in Kasse und Schulungskasse im echten Browser:
   A) Zeile steht fest als erste Zeile im Warenkorb (unter dem Warenkorb-Kopf, direkt über den Positionen, nicht in der
      scrollenden Liste), zeigt
      Bon · Kasse · Bediener · Datum Uhrzeit, kräftige Linie darunter; Bonnummer zählt nach dem Verkauf weiter;
      Trainingsmodus/Schulungskasse: „ÜBUNG“; enge Zeile: Kurzform „Bon 0464 · 19:30“; Tipp auf die Zeile öffnet das vorhandene Fenster
      „Bon drucken“ mit den letzten Bons (19.12.2026: „Antippen der Zeile für letzte Bons noch bauen“), bucht nichts.
   B) Einstellung MEHR → Einstellungen → Anzeige → „Bon-Zeile im Warenkorb: An / Aus“, wirkt sofort, bleibt nach Neuladen;
      „Aus“ gibt dem Warenkorb den Platz zurück.
   D) Mengenfenster: auf 1280×800 bleibt die Zeile sichtbar; auf 1024×768 überdeckt das Fenster sie, solange es offen
      ist – so bleiben die Mengentasten groß (≥ 70 px).
   E) Orange Uhr („Uhr noch orange“): weicht die Tablet-Uhr mehr als 60 s vom Kassen-PC ab, steht die Uhrzeit orange mit ⚠
      – in der Zeile und im Warnfenster; bis 60 s und bei unbekanntem Abstand bleibt sie normal.
   C) Warnfenster: dieselbe Angabe oben links neben dem Mülleimer, überdeckt nichts; „Aus“ = Fenster wie bisher.
   Aufruf: node tests/kasse-bon-zeile.test.cjs   (BILD=<Ordner> legt Bildschirmfotos ab) */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const BILD = process.env.BILD || '';
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');

// ---------- ohne Browser: Dateien, Kennungen, Regeln ----------
const DATEIEN = ['kc-bon-zeile.js', 'kc-sync-live-event.js', 'kc-kopfzeile.js', 'kc-mengenfenster.js', 'kc-abschluss-erinnerung.js', 'kc-abschluss-erinnerung.css', 'kc-bedienung-farbig.js'];
pr('Schulungskasse hat denselben Baustein, dasselbe Warnfenster und dieselbe Einstellungszeile', DATEIEN.every((d) => lies('pos/' + d) === lies('schulung/pos/' + d)));
for (const d of ['pos', 'schulung/pos']) {
  const h = lies(d + '/index.html'), sw = lies(d + '/service-worker.js');
  pr(`${d}: Seite und Zwischenspeicher laden Bon-Zeile 1.1.0, Warnfenster 1.5.0/1.4.0, Einstellungen 0.1.9, Mengenfenster 1.8.1`,
    ['kc-bon-zeile.js?build=1.1.0', 'kc-abschluss-erinnerung.js?build=1.5.0', 'kc-abschluss-erinnerung.css?build=1.4.0', 'kc-bedienung-farbig.js?build=0.1.9', 'kc-mengenfenster.js?build=1.8.1', 'kc-sync-live-event.js?build=0.9.6', 'kc-kopfzeile.js?build=0.3.1'].every((x) => h.includes(x) && sw.includes(`"./${x}"`)));
}
const quell = lies('pos/kc-bon-zeile.js');
pr('Baustein bucht nicht: kein Schreiben in state, kein eigener Zähler, keine eigene Bon-Liste – der Tipp löst nur den Knopf „Bon drucken“ der Kasse aus', !/state\.[\w.]+\s*(=[^=]|\+\+|--)/.test(quell) && !/saveMaster|readTransactions|allTransactions|showModal/.test(quell) && !/nextBon\s*(=[^=]|\+\+)/.test(quell) && /getElementById\('printBonBtn'\)/.test(quell) && quell === lies('schulung/pos/kc-bon-zeile.js'));
pr('Alte Browser: Baustein ohne „inset“, Warnfenster ohne „safe center“', !/inset\s*:/.test(quell) && !/safe\s+center/.test(lies('pos/kc-abschluss-erinnerung.css').replace(/\/\*[\s\S]*?\*\//g, '')));
pr('Bilderrechner (vergibt keine Bons) lädt die Bon-Zeile nicht', !lies('rechner/index.html').includes('kc-bon-zeile') && !lies('rechner/service-worker.js').includes('kc-bon-zeile') && require('../tools/rechner-bauen.cjs').NICHT_LADEN.includes('kc-bon-zeile.js'));
pr('Persönliche Einstellungen unverändert: Bon-Zeile ist Sache des Geräts (PC-Manager bleibt, wie er ist)', !/bonzeile/.test(lies('pos/kc-persoenlich.js')));

(async () => {
  const PORT = Number(process.env.P || 8993); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  const oeffnen = async (seite, breite, hoehe) => {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: breite, height: hoehe }, hasTouch: true, deviceScaleFactor: BILD ? 2 : 1 });
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    const bereit = async () => {
      await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(1000);
      // Der Vollbild-Hinweis („Kasse starten“) kommt im Testbrowser immer wieder – er gehört nicht zur Prüfung.
      await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await p.evaluate(() => window.KCBonZeile.pruefen());
    };
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await bereit();
    return { c, p, js, bereit };
  };
  // Was die Zeile gerade zeigt und wo sie steht.
  const bild = (p) => p.evaluate(() => {
    window.KCBonZeile.pruefen();
    const z = document.getElementById('kcBonZeile'), R = (e) => e.getBoundingClientRect();
    const kopf = document.querySelector('.kc-bereich.bon > .cart-title') || document.querySelector('.cart-title'), liste = document.getElementById('cartList');
    const sicht = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none' && R(e).width > 0;
    const teile = ['.kc-bz-bon', '.kc-bz-kasse', '.kc-bz-wer', '.kc-bz-datum', '.kc-bz-uhr'].map((q) => z && z.querySelector(q)).filter(sicht).map((e) => e.textContent.trim());
    const zr = z ? R(z) : null, kr = R(kopf), cs = z ? getComputedStyle(z) : null;
    return { da: sicht(z), teile, kurz: !!z && z.classList.contains('kc-bz-kurz'), uebung: !!z && z.classList.contains('kc-bz-uebung'),
      vorListe: !!z && z.nextElementSibling === liste && z.parentNode === liste.parentNode, inListe: !!z && liste.contains(z),
      oben: zr ? Math.round(zr.top) : null, unten: zr ? Math.round(zr.bottom) : null, hoehe: zr ? Math.round(zr.height) : 0, kopfOben: Math.round(kr.top), kopfUnten: Math.round(kr.bottom), listeOben: Math.round(R(liste).top), listeHoehe: Math.round(R(liste).height),
      linie: cs ? parseFloat(cs.borderBottomWidth) : 0, linieArt: cs ? cs.borderBottomStyle : '', abgeschnitten: !!z && z.scrollWidth > z.clientWidth + 1,
      nextBon: Number(state.master.nextBon), kasse: state.master.registerName, wer: state.master.operatorName, training: !!state.master.trainingMode, api: window.KCBonZeile.text(), an: window.KCBonZeile.an(), klasse: document.body.classList.contains('kc-bon-zeile-an') };
  });
  const fuellen = (p) => p.evaluate(() => { state.cart = []; const a = PRODUCTS.find((x) => /Glühwein/.test(x.name) && x.price > 0); addConfiguredProduct(a, null); addConfiguredProduct(a, null); renderCart(); window.KCMengenfenster?.zu?.(); });
  const menge = (p) => p.evaluate(() => state.cart.reduce((m, x) => m + (Number(x.qty) || 0), 0));
  // Mengenfenster über eine echte Kachel öffnen und messen: Lage zur Bon-Zeile, Höhe der Mengentasten.
  const mengenfenster = async (p) => {
    await p.evaluate(() => { state.cart = []; renderCart(); window.KCMengenfenster?.zu?.(); });
    const k = await p.evaluate(() => { const e = [...document.querySelectorAll('#productGrid button, #productGrid [data-product-id]')].find((x) => x.offsetParent && /Glühwein|punsch/i.test(x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (!k) return null;
    await p.touchscreen.tap(k.x, k.y); await p.waitForTimeout(900);
    const m = await p.evaluate(() => { window.KCBonZeile.pruefen(); const w = document.getElementById('kcMenge'), z = document.getElementById('kcBonZeile'); if (!w || w.hidden) return null;
      const wr = w.getBoundingClientRect(), zr = z.getBoundingClientRect(), lr = document.getElementById('cartList').getBoundingClientRect(), kr = document.querySelector('.cart-title').getBoundingClientRect();
      const tasten = [...w.querySelectorAll('button')].filter((x) => /^[1-6]$/.test(x.textContent.trim())).map((x) => Math.round(x.getBoundingClientRect().height));
      return { fensterOben: Math.round(wr.top), fensterUnten: Math.round(wr.bottom), zeileOben: Math.round(zr.top), zeileUnten: Math.round(zr.bottom), listeOben: Math.round(lr.top), listeUnten: Math.round(lr.bottom), kopfUnten: Math.round(kr.bottom), taste: Math.min.apply(null, tasten), anzahl: tasten.length }; });
    await p.evaluate(() => { window.KCMengenfenster?.zu?.(); state.cart = []; renderCart(); });
    return m;
  };
  const UHR = /^\d{2}:\d{2}$/, DATUM = /^\d{2}\.\d{2}\.$/;
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const schulung = seite !== 'pos';
      // ================= A) Zeile über dem Warenkorb =================
      const { c, p, js, bereit } = await oeffnen(seite, 1280, 800);
      await p.evaluate(() => { state.master.operatorName = 'Petra'; window.KCBonZeile.pruefen(); });
      let z = await bild(p);
      pr(`${seite}: Voreinstellung „An“ – Zeile sichtbar, unter dem Warenkorb-Kopf direkt über den Positionen, nicht in der scrollenden Liste`, z.an && z.da && z.vorListe && !z.inListe && z.oben >= z.kopfUnten - 1 && z.unten <= z.listeOben + 1 && z.klasse, JSON.stringify(z));
      const sollBon = schulung ? 'ÜBUNG' : 'Bon ' + String(z.nextBon).padStart(4, '0');
      pr(`${seite}: zeigt „${sollBon} · ${z.kasse} · Petra · Datum Uhrzeit“`, z.teile.length === 5 && z.teile[0] === sollBon && z.teile[1] === z.kasse && z.teile[2] === 'Petra' && DATUM.test(z.teile[3]) && UHR.test(z.teile[4]) && !z.kurz && !z.abgeschnitten, JSON.stringify(z.teile));
      pr(`${seite}: Datum und Uhrzeit sind die Uhr des Tablets`, await p.evaluate(() => { const d = new Date(), a = window.KCBonZeile.daten(d), zw = (n) => String(n).padStart(2, '0'); return a.datum === zw(d.getDate()) + '.' + zw(d.getMonth() + 1) + '.' && a.zeit === zw(d.getHours()) + ':' + zw(d.getMinutes()); }));
      pr(`${seite}: kräftige Linie unter der Anzeige (≥ 3 px, durchgezogen), Zeile schmal (≤ 36 px)`, z.linie >= 3 && z.linieArt === 'solid' && z.hoehe <= 36 && z.hoehe >= 26, `${z.linie}px / ${z.hoehe}px`);
      pr(`${seite}: Text für das Warnfenster ist dieselbe Angabe`, z.api === z.teile.slice(0, 3).concat(z.teile[3] + ' ' + z.teile[4]).join(' · '), z.api);
      if (BILD) await p.screenshot({ path: path.join(BILD, `bonzeile_${seite.replace('/', '_')}.png`) });
      // Tipp auf die Zeile: vorhandenes Bon-Fenster, nichts gebucht
      await fuellen(p); const vorTipp = await menge(p);
      const m = await p.evaluate(() => { const r = document.getElementById('kcBonZeile').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.touchscreen.tap(m.x, m.y); await p.waitForTimeout(400);
      const offen1 = await p.evaluate(() => ({ dialoge: [...document.querySelectorAll('dialog[open]')].map((d) => d.id), liste: !!document.querySelector('#bonPrintDialog[open] #recentBons'), nochmal: window.KCBonZeile.letzteBons() }));
      pr(`${seite}: Tipp auf die Zeile öffnet das Fenster „Bon drucken“ mit den letzten Bons, bucht nichts, Warenkorb bleibt`, offen1.dialoge.join() === 'bonPrintDialog' && offen1.liste && (await menge(p)) === vorTipp, JSON.stringify(offen1));
      pr(`${seite}: ist schon ein Fenster offen, öffnet die Zeile kein zweites`, offen1.nochmal === false);
      await p.evaluate(() => document.getElementById('bonPrintDialog').close());
      // Bonnummer zählt nach dem Verkauf weiter (Schulungskasse: bleibt „ÜBUNG“)
      const vor = await bild(p);
      await p.evaluate(() => document.getElementById('payBtn').click()); await p.waitForTimeout(1500);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      const nach = await bild(p);
      if (schulung) pr(`${seite}: nach dem Verkauf weiter „ÜBUNG“ – keine Bonnummer, die man für echt halten könnte`, nach.teile[0] === 'ÜBUNG' && nach.uebung && (await menge(p)) === 0, JSON.stringify(nach.teile));
      else pr(`${seite}: nach dem Verkauf zeigt die Zeile die nächste Bonnummer (${vor.teile[0]} → ${nach.teile[0]})`, nach.nextBon === vor.nextBon + 1 && nach.teile[0] === 'Bon ' + String(nach.nextBon).padStart(4, '0') && (await menge(p)) === 0, JSON.stringify(nach.teile));
      // Der eben verkaufte Bon steht nach dem Tipp oben in der Liste und lässt sich ansehen
      await p.touchscreen.tap(m.x, m.y); await p.waitForTimeout(400);
      const offen2 = await p.evaluate(() => { const z = [...document.querySelectorAll('#bonPrintDialog[open] #recentBons .recent-bon')]; return { anzahl: z.length, erster: z[0] ? z[0].querySelector('[data-view-bon]').dataset.viewBon : '', letzter: String((allTransactions().slice(-1)[0] || {}).bon || ''), drucken: !!(z[0] && z[0].querySelector('[data-print-bon]')) }; });
      pr(`${seite}: nach dem Verkauf zeigt der Tipp den eben verkauften Bon zuoberst (${offen2.erster}), mit „Drucken“`, offen2.anzahl >= 1 && offen2.anzahl <= 5 && offen2.erster !== '' && offen2.erster === offen2.letzter && offen2.drucken, JSON.stringify(offen2));
      await p.evaluate(() => document.getElementById('bonPrintDialog').close());
      const taste = await p.evaluate(() => { const z = document.getElementById('kcBonZeile'); z.focus(); const fokus = document.activeElement === z; z.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return { fokus, auf: !!document.querySelector('dialog[open]'), tab: z.hasAttribute('tabindex') }; });
      pr(`${seite}: Zeile nimmt keinen Tastatur-Fokus an – „Enter“ vom Handscanner öffnet das Bon-Fenster nicht`, !taste.fokus && !taste.auf && !taste.tab, JSON.stringify(taste));
      if (!schulung) {
        await p.evaluate(() => { state.master.trainingMode = true; window.KCBonZeile.pruefen(); });
        const tr = await bild(p);
        await p.evaluate(() => { state.master.trainingMode = false; window.KCBonZeile.pruefen(); });
        const echt = await bild(p);
        pr(`${seite}: Trainingsmodus zeigt „ÜBUNG“ statt der Bonnummer, danach wieder die Bonnummer`, tr.teile[0] === 'ÜBUNG' && tr.uebung && /^Bon \d{4,}$/.test(echt.teile[0]) && !echt.uebung, `${tr.teile[0]} / ${echt.teile[0]}`);
      }
      // Enge Zeile: Kurzform
      await p.evaluate(() => { state.master.operatorName = 'Maximilian-Alexander von Hohenberg-Schwarzenfeld zu Werne an der Lippe'; window.KCBonZeile.pruefen(); });
      const eng = await bild(p);
      pr(`${seite}: passt nicht alles hinein → Kurzform „${eng.teile.join(' · ')}“, nichts abgeschnitten`, eng.kurz && eng.teile.length === 2 && eng.teile[0] === (schulung ? 'ÜBUNG' : nach.teile[0]) && UHR.test(eng.teile[1]) && !eng.abgeschnitten, JSON.stringify(eng.teile));
      await p.evaluate(() => { state.master.operatorName = 'Petra'; window.KCBonZeile.pruefen(); });
      pr(`${seite}: kurzer Name → wieder die ganze Angabe`, !(await bild(p)).kurz);

      // ================= E) Orange Uhr =================
      const uhr = (kopf, sender) => p.evaluate(([k, v]) => { window.KCKopfzeile.uhrenAbstandMs = () => k; window.KCSyncLiveEvent.uhrVersatzMs = () => v; window.KCBonZeile.pruefen();
        const z = document.getElementById('kcBonZeile'), u = z.querySelector('.kc-bz-uhr'), cs = getComputedStyle(u);
        return { falsch: z.classList.contains('kc-bz-uhr-falsch'), grund: cs.backgroundColor, zeichen: getComputedStyle(u, '::before').content, text: window.KCBonZeile.text(), kurz: window.KCBonZeile.text({ kurz: true }), titel: z.title, abgeschnitten: z.scrollWidth > z.clientWidth + 1, daten: window.KCBonZeile.daten().uhrFalsch }; }, [kopf, sender]);
      pr(`${seite}: Schnittstellen für den Uhrenvergleich vorhanden (nur lesend), Grenze 60 s`, await p.evaluate(() => typeof window.KCKopfzeile.uhrenAbstandMs === 'function' && typeof window.KCSyncLiveEvent.uhrVersatzMs === 'function' && window.KCSyncLiveEvent.uhrVersatzMs() === 0 && window.KCBonZeile.uhrGrenzeMs === 60000));
      let u = await uhr(null, 0);
      pr(`${seite}: Abstand unbekannt → Uhr normal (kein Orange, kein ⚠)`, !u.falsch && !u.daten && !/⚠/.test(u.text) && u.grund !== 'rgb(245, 158, 11)', JSON.stringify(u));
      u = await uhr(45000, 0);
      pr(`${seite}: 45 s Abstand → Uhr normal`, !u.falsch && !/⚠/.test(u.text));
      u = await uhr(-5 * 60000, 0);
      pr(`${seite}: Tablet 5 Minuten vor → Uhrzeit orange mit ⚠, Hinweis nennt „5 Minute(n) vor“, nichts abgeschnitten`, u.falsch && u.daten && u.grund === 'rgb(245, 158, 11)' && /⚠/.test(u.zeichen) && /⚠ \d{2}:\d{2}$/.test(u.text) && /⚠ \d{2}:\d{2}$/.test(u.kurz) && /5 Minute\(n\) vor/.test(u.titel) && !u.abgeschnitten, JSON.stringify(u));
      u = await uhr(null, 3 * 60000);
      pr(`${seite}: Kassen-PC hat eine Buchung wegen der Uhr zurückgewiesen (3 Minuten nach) → ebenfalls orange`, u.falsch && /3 Minute\(n\) nach/.test(u.titel), u.titel);
      u = await uhr(2000, 3 * 60000);
      pr(`${seite}: laufender Vergleich hat Vorrang – Uhr inzwischen richtig gestellt → wieder normal`, !u.falsch && !/⚠/.test(u.text));
      await uhr(null, 0);
      // ================= D) Mengenfenster, großes Tablet =================
      const mg = await mengenfenster(p);
      pr(`${seite}: Mengenfenster lässt die Bon-Zeile sichtbar (liegt nur über den Positionen), Mengentasten ≥ 70 px`, !!mg && mg.anzahl === 6 && mg.fensterOben >= mg.zeileUnten - 1 && mg.taste >= 70, JSON.stringify(mg));
      // ================= C) Warnfenster mit Bon-Zeile =================
      const fenster = () => p.evaluate(() => { const a = document.getElementById('kcAbschlussAlarm'), R = (e) => e.getBoundingClientRect(), bz = a.querySelector('.kc-aa-bon'), ei = a.querySelector('.kc-aa-verwerfen');
        const sicht = (e) => !e.hidden && getComputedStyle(e).display !== 'none' && R(e).width > 0;
        const br = R(bz), er = R(ei), ar = R(a), tr = R(a.querySelector('.kc-aa-titel')), zn = a.querySelector('.kc-aa-zeichen'), zr = R(zn), wr = R(a.querySelector('[data-kc-aa="weiter"]')), kr = R(a.querySelector('[data-kc-aa="bar"]'));
        const ueber = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top);
        return { da: sicht(bz), text: bz.textContent, lang: window.KCBonZeile.text(), kurz: window.KCBonZeile.text({ kurz: true }), mitBon: a.classList.contains('kc-aa-mit-bon'), abstand: a.style.paddingTop,
          linksVomEimer: br.right <= er.left && br.left >= ar.left, gleicheHoehe: Math.abs(br.top - er.top) <= 2, abgeschnitten: bz.scrollWidth > bz.clientWidth + 1, linie: parseFloat(getComputedStyle(bz).borderBottomWidth),
          frei: !ueber(br, tr) && !(sicht(zn) && ueber(br, zr)) && !ueber(br, kr) && !ueber(br, wr), tastenInnen: kr.bottom <= ar.bottom && wr.bottom <= ar.bottom && kr.top >= br.bottom, eimerB: Math.round(er.width) }; });
      await fuellen(p); await p.evaluate(() => KCAbschlussErinnerung.setzeSekunden(15));
      await p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 25000 }); await p.waitForTimeout(900);
      let w = await fenster();
      pr(`${seite}: Warnfenster zeigt die Angabe oben links neben dem Mülleimer („${w.text}“)`, w.da && w.mitBon && (w.text === w.lang || w.text === w.kurz) && w.linksVomEimer && w.gleicheHoehe && !w.abgeschnitten, JSON.stringify(w));
      pr(`${seite}: kräftige Linie auch im Fenster; nichts überdeckt sich; BAR und „Weiter verkaufen“ bleiben im Fenster`, w.linie >= 3 && w.frei && w.tastenInnen, JSON.stringify(w));
      if (BILD) await p.screenshot({ path: path.join(BILD, `bonzeile_warnfenster_${seite.replace('/', '_')}.png`) });
      const wu = await p.evaluate(() => { window.KCKopfzeile.uhrenAbstandMs = () => -5 * 60000; window.KCBonZeile.pruefen(); window.KCAbschlussErinnerung.pruefen();
        const bz = document.querySelector('#kcAbschlussAlarm .kc-aa-bon'); const r = { text: bz.textContent, orange: bz.classList.contains('kc-aa-bon-uhr'), farbe: getComputedStyle(bz).color, abgeschnitten: bz.scrollWidth > bz.clientWidth + 1 };
        return r; });
      if (BILD) await p.screenshot({ path: path.join(BILD, `bonzeile_uhr_orange_${seite.replace('/', '_')}.png`) });
      const wn = await p.evaluate(() => { window.KCKopfzeile.uhrenAbstandMs = () => null; window.KCBonZeile.pruefen(); window.KCAbschlussErinnerung.pruefen(); const bz = document.querySelector('#kcAbschlussAlarm .kc-aa-bon'); return { text: bz.textContent, orange: bz.classList.contains('kc-aa-bon-uhr') }; });
      pr(`${seite}: Warnfenster – bei falscher Uhr Angabe orange mit ⚠ („${wu.text}“), danach wieder weiß`, wu.orange && /⚠/.test(wu.text) && wu.farbe === 'rgb(251, 191, 36)' && !wu.abgeschnitten && !wn.orange && !/⚠/.test(wn.text), JSON.stringify([wu, wn]));
      const bz = await p.evaluate(() => { const r = document.querySelector('#kcAbschlussAlarm .kc-aa-bon').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const mengeVor = await menge(p);
      await p.touchscreen.tap(bz.x, bz.y); await p.waitForTimeout(700);
      pr(`${seite}: Tipp auf die Angabe im Fenster tut nichts (Fenster bleibt, nichts gebucht, keine Rückfrage)`, await p.evaluate(() => document.body.classList.contains('kc-abschluss-alarm') && !document.querySelector('dialog[open]')) && (await menge(p)) === mengeVor);
      // Mülleimer im Fenster arbeitet wie bisher
      const ei = await p.evaluate(() => { const r = document.querySelector('#kcAbschlussAlarm .kc-aa-verwerfen').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.touchscreen.tap(ei.x, ei.y); await p.waitForTimeout(900);
      pr(`${seite}: Mülleimer daneben arbeitet wie bisher (Fenster zu, Rückfrage, Bon noch da)`, await p.evaluate(() => !document.body.classList.contains('kc-abschluss-alarm')) && (await menge(p)) === mengeVor);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await p.evaluate(() => { [...document.querySelectorAll('button')].filter((x) => /Abbrechen|Nein/i.test(x.textContent) && x.offsetParent).forEach((x) => x.click()); });

      // ================= B) Einstellung =================
      const mitZeile = await bild(p);
      await p.evaluate(() => document.getElementById('moreBtn')?.click()); await p.waitForTimeout(500);
      await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /Einstellungen/.test(x.textContent) && x.closest('dialog[open]'))?.click()); await p.waitForTimeout(400);
      const zeile = await p.evaluate(() => { const zl = document.querySelector('#kcMehrEinst [data-kc-zeile="bonzeile"]'); if (!zl) return null;
        const gruppe = zl.parentNode.querySelector ? [...document.querySelectorAll('#kcMehrEinst [data-kc-zeile]')].map((x) => x.dataset.kcZeile) : [];
        return { name: zl.querySelector('.kc-me-name').textContent, wahl: [...zl.querySelectorAll('[data-kc-wert]')].map((x) => x.textContent.trim()).join('|'), aktiv: [...zl.querySelectorAll('[data-kc-wert].aktiv')].map((x) => x.dataset.kcWert).join(), nachKopf: gruppe.indexOf('bonzeile') === gruppe.indexOf('kopf') + 1 }; });
      pr(`${seite}: MEHR → Einstellungen → Anzeige: Zeile „Bon-Zeile im Warenkorb“ mit An/Aus, „An“ gewählt`, !!zeile && /Bon-Zeile im Warenkorb/.test(zeile.name) && zeile.wahl === 'An|Aus' && zeile.aktiv === 'an' && zeile.nachKopf, JSON.stringify(zeile));
      await p.evaluate(() => document.querySelector('#kcMehrEinst [data-kc-zeile="bonzeile"] [data-kc-wert="aus"]').click()); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      let aus = await bild(p);
      pr(`${seite}: „Aus“ wirkt sofort – Zeile weg, Warenkorb bekommt den Platz zurück (Liste +${aus.listeHoehe - mitZeile.listeHoehe} px)`, !aus.an && !aus.da && !aus.klasse && aus.api === '' && aus.listeHoehe >= mitZeile.listeHoehe + mitZeile.hoehe - 2 && (await p.evaluate(() => localStorage.getItem('kc-bon-zeile'))) === '0', JSON.stringify(aus));
      await fuellen(p); await p.evaluate(() => KCAbschlussErinnerung.setzeSekunden(15));
      await p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 25000 }); await p.waitForTimeout(900);
      w = await fenster();
      pr(`${seite}: „Aus“ – Warnfenster ohne die Angabe, wie bisher (kein Abstand oben, Ausrufezeichen normal)`, !w.da && !w.mitBon && w.abstand === '' && w.eimerB > 40, JSON.stringify(w));
      await p.evaluate(() => { window.KCAbschlussErinnerung.alarmAus(); state.cart = []; renderCart(); });
      await p.reload(); await bereit();
      aus = await bild(p);
      pr(`${seite}: „Aus“ bleibt nach dem Neuladen`, !aus.an && !aus.da);
      await p.evaluate(() => window.KCBonZeile.setze(true));
      const wieder = await bild(p);
      pr(`${seite}: „An“ → Zeile wieder da, an derselben Stelle`, wieder.an && wieder.da && wieder.vorListe && wieder.hoehe === mitZeile.hoehe && (await p.evaluate(() => localStorage.getItem('kc-bon-zeile'))) === '1');
      // Ansichtswechsel: die Oberfläche baut den Warenkorb neu – die Zeile zieht mit
      const ansichten = await p.evaluate(() => (window.KCAnsicht && typeof window.KCAnsicht.liste === 'function' ? window.KCAnsicht.liste().map((a) => a.id) : []));
      const start = await p.evaluate(() => (window.KCAnsicht ? window.KCAnsicht.aktuelle().id : null));
      let alleGut = true; const befund = [];
      for (const id of ansichten) {
        await p.evaluate((i) => window.KCAnsicht.setze(i), id); await p.waitForTimeout(700);
        const a = await bild(p); const gut = a.da && a.vorListe && !a.inListe && !a.abgeschnitten && a.oben >= a.kopfUnten - 1 && a.unten <= a.listeOben + 1;
        befund.push(`${id}:${gut ? 'ok' : 'FEHLER ' + JSON.stringify(a.teile)}`); if (!gut) alleGut = false;
      }
      if (start) await p.evaluate((i) => window.KCAnsicht.setze(i), start);
      pr(`${seite}: in jeder Ansicht (${ansichten.length}) steht die Zeile direkt über den Positionen`, ansichten.length > 0 && alleGut, befund.join(' '));
      pr(`${seite}: keine Programmfehler`, js.length === 0, js.join(' | '));
      await c.close();

      // ================= kleines Tablet 1024×768 =================
      const k = await oeffnen(seite, 1024, 768);
      await k.p.evaluate(() => { state.master.operatorName = 'Petra'; window.KCBonZeile.pruefen(); });
      const kl = await bild(k.p);
      pr(`${seite} 1024×768: Zeile sichtbar, nichts abgeschnitten („${kl.teile.join(' · ')}“)`, kl.da && kl.vorListe && !kl.abgeschnitten && kl.teile.length >= 2);
      const mk = await mengenfenster(k.p);
      pr(`${seite} 1024×768: Mengenfenster überdeckt die Bon-Zeile, solange es offen ist – Mengentasten bleiben ≥ 70 px, Warenkorb-Kopf bleibt frei`, !!mk && mk.anzahl === 6 && mk.fensterOben <= mk.zeileOben + 1 && mk.fensterOben >= mk.kopfUnten - 1 && mk.taste >= 70, JSON.stringify(mk));
      pr(`${seite} 1024×768: Fenster zu → Bon-Zeile wieder zu sehen`, (await bild(k.p)).da);
      await fuellen(k.p); await k.p.evaluate(() => KCAbschlussErinnerung.setzeSekunden(15));
      await k.p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 25000 }); await k.p.waitForTimeout(900);
      const kw = await k.p.evaluate(() => { const a = document.getElementById('kcAbschlussAlarm'), R = (e) => e.getBoundingClientRect(), bz = a.querySelector('.kc-aa-bon'), ar = R(a), br = R(bz), er = R(a.querySelector('.kc-aa-verwerfen')), tr = R(a.querySelector('.kc-aa-titel')), kr = R(a.querySelector('[data-kc-aa="bar"]')), wr = R(a.querySelector('[data-kc-aa="weiter"]'));
        return { text: bz.textContent, abgeschnitten: bz.scrollWidth > bz.clientWidth + 1, links: br.right <= er.left, titelFrei: tr.top >= br.bottom - 1, tasten: kr.bottom <= ar.bottom && wr.bottom <= ar.bottom, barH: Math.round(kr.height), weiterH: Math.round(wr.height) }; });
      pr(`${seite} 1024×768: Warnfenster – Angabe neben dem Mülleimer, Titel darunter, beide Tasten ganz im Fenster (≥ 90 px hoch)`, !kw.abgeschnitten && kw.links && kw.titelFrei && kw.tasten && kw.barH >= 90 && kw.weiterH >= 90, JSON.stringify(kw));
      if (BILD) await k.p.screenshot({ path: path.join(BILD, `bonzeile_warnfenster_1024_${seite.replace('/', '_')}.png`) });
      pr(`${seite} 1024×768: keine Programmfehler`, k.js.length === 0, k.js.join(' | '));
      await k.c.close();
    }
  } catch (e) { pr('Testlauf', false, e.message); }
  await b.close(); s.close();
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-bon-zeile'); process.exit(f ? 1 : 0);
})();
