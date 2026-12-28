// Kurzanleitung Bilderrechner – Bildschirmfotos aufnehmen.
//   NODE_PATH=/opt/node-tools/node_modules node werkzeuge/kurzanleitung/fotos.cjs [szene …]
// Schreibt verkleinerte JPEG-Bilder nach werkzeuge/kurzanleitung/bilder/ und die Lage der Nummern nach bilder/marken.json.
// Die grossen Rohbilder landen im Zwischenordner (KURZ_ROH oder Systemordner fuer Zwischendateien), nicht im Repository.
// Regeln: nur localhost, feste Uhr, Beispieldaten, erfundene Namen. Kein Bild darf das gesperrte Wort (siehe VERBOTEN) zeigen.
const fs = require('fs'), path = require('path'), os = require('os');
const K = require('./kasse.cjs');
const ROH = process.env.KURZ_ROH || path.join(os.tmpdir(), 'kurzanleitung-roh');
const ZIEL = path.join(__dirname, 'bilder');
fs.mkdirSync(ROH, { recursive: true }); fs.mkdirSync(ZIEL, { recursive: true });
const MARKEN_DATEI = path.join(ZIEL, 'marken.json');
const MARKEN = fs.existsSync(MARKEN_DATEI) ? JSON.parse(fs.readFileSync(MARKEN_DATEI, 'utf8')) : {};
const VERBOTEN = /admin/i;
const probleme = [];
let wandler = null, browser = null;

// Erfundene Beispielnamen fuer die Bedienerliste (keine Mitglieder)
const NAMEN = ['Team', 'Anna', 'Ben', 'Chris', 'Dana', 'Erik', 'Frieda', 'Gustav', 'Hanna'];
const MASTER = {
  trainingMode: false,
  operators: NAMEN,
  operatorProfiles: NAMEN.map((n, i) => i ? { id: 'bsp-' + i, name: n, code: 'KCOPE1:bsp-' + i, memberNo: 'BSP-' + i } : { id: 'team', name: 'Team', code: 'KCOPE1:team' }),
};
const art = n => `.product-tile[aria-label="${n} direkt verkaufen"]`;
const info = n => `.product-info-button[aria-label^="Informationen zu ${n}"]`;
const variante = n => `.product-variant-button[aria-label^="Varianten zu ${n}"]`;
const gruppe = n => `#categories [data-cat="${n}"]`;

// ---------- Hilfen ----------
async function jpeg(png, maxBreite, guete) {
  if (!wandler) { wandler = await (await browser.newContext()).newPage(); await wandler.goto('about:blank'); }
  const b64 = await wandler.evaluate(async ([daten, maxB, q]) => {
    const bild = new Image(); bild.src = 'data:image/png;base64,' + daten; await bild.decode();
    const f = Math.min(1, maxB / bild.width), c = document.createElement('canvas');
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(bild, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q).split(',')[1];
  }, [png.toString('base64'), maxBreite, guete]);
  return Buffer.from(b64, 'base64');
}
// Rechteck um alle sichtbaren Treffer der Waehler
function rechteck(p, waehler) {
  return p.evaluate(ws => {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9, n = 0;
    for (const w of ws) for (const e of document.querySelectorAll(w)) {
      const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); n++;
    }
    return n ? { x: l, y: t, width: r - l, height: b - t } : null;
  }, [].concat(waehler));
}
// name = Dateiname; ziel = null (ganzer Bildschirm) | Waehler | [Waehler]; o.pad Rand, o.max groesste Breite in Bildpunkten,
// o.marken = [[Nummer, Waehler, [x,y] Lage im Element 0..1]]
async function foto(p, name, ziel, o = {}) {
  try {
    const sicht = p.viewportSize();
    let clip = { x: 0, y: 0, width: sicht.width, height: sicht.height };
    if (ziel) {
      const r = await rechteck(p, ziel);
      if (!r) throw new Error('nichts gefunden: ' + ziel);
      const pad = o.pad == null ? 5 : o.pad;
      const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
      clip = { x, y, width: Math.min(sicht.width, r.x + r.width + pad) - x, height: Math.min(sicht.height, r.y + r.height + pad) - y };
    }
    const schlecht = await p.evaluate(([c, quelle]) => {
      const re = new RegExp(quelle, 'i'), lauf = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT); let k;
      while ((k = lauf.nextNode())) {
        if (!re.test(k.nodeValue)) continue; const e = k.parentElement; if (!e || ['SCRIPT', 'STYLE'].includes(e.tagName)) continue;
        if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1) continue;
        if (q.right > c.x && q.left < c.x + c.width && q.bottom > c.y && q.top < c.y + c.height) return k.nodeValue.trim().slice(0, 80);
      }
      return null;
    }, [clip, VERBOTEN.source]);
    if (schlecht) throw new Error('gesperrtes Wort im Bild: ' + schlecht);
    const png = await p.screenshot({ clip, animations: 'disabled' });
    fs.writeFileSync(path.join(ROH, name + '.png'), png);
    const ganz = !ziel;
    const max = o.max || (ganz ? 1400 : Math.min(950, Math.round(clip.width * 2)));
    fs.writeFileSync(path.join(ZIEL, name + '.jpg'), await jpeg(png, max, o.guete || (ganz ? 0.72 : 0.8)));
    const eintrag = { b: Math.round(clip.width), h: Math.round(clip.height) };
    if (o.marken) {
      eintrag.marken = [];
      for (const [nr, w, lage] of o.marken) {
        const r = await rechteck(p, w); if (!r) { probleme.push(`${name}: Marke ${nr} ohne Ziel ${w}`); continue; }
        const [fx, fy] = lage || [0.5, 0.5];
        eintrag.marken.push([nr, +((r.x + r.width * fx - clip.x) / clip.width * 100).toFixed(2), +((r.y + r.height * fy - clip.y) / clip.height * 100).toFixed(2)]);
      }
    }
    MARKEN[name] = eintrag;
    process.stdout.write('.');
  } catch (e) { probleme.push(`${name}: ${e.message.split('\n')[0]}`); process.stdout.write('X'); }
}
// Knopf (oder anderes Element) nach sichtbarem Text finden und einen eindeutigen Waehler zurueckgeben
let zaehler = 0;
async function finde(p, wurzel, text, tag = 'button') {
  const id = 'ka' + (++zaehler);
  const ok = await p.evaluate(([w, t, tg, id]) => {
    const re = new RegExp(t, 'i');
    const e = [...document.querySelectorAll(w + ' ' + tg)].filter(x => x.getBoundingClientRect().width > 1).find(x => re.test(x.innerText.replace(/\s+/g, ' ').trim()));
    if (!e) return false; e.setAttribute('data-ka', id); return true;
  }, [wurzel, text, tag, id]);
  if (!ok) throw new Error(`„${text}“ nicht gefunden in ${wurzel}`);
  return `[data-ka="${id}"]`;
}
async function tippe(p, wurzel, text, tag) { const w = await finde(p, wurzel, text, tag); await p.evaluate(s => document.querySelector(s).click(), w); await K.warte(p, 450); return w; }
const klick = async (p, w, ms = 400) => { await p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('fehlt: ' + s); e.click(); }, w); await K.warte(p, ms); };
const zu = p => p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const k = document.getElementById('kcKameraAnleitung'); if (k) k.remove(); });
const hoch = (p, h = 1500) => p.setViewportSize({ width: 1280, height: h });
const normal = p => p.setViewportSize({ width: 1280, height: 800 });
const lege = async (p, ...namen) => { for (const n of namen) { await p.evaluate(x => KCTrainingAPI.addStandardProduct(x), n); await K.warte(p, 900); } await p.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} }); await K.warte(p, 400); };
const erinnerungAus = p => p.evaluate(() => { const k = document.getElementById('kcErinnerungSchalter'); if (k && /AN/.test(k.innerText)) k.click(); });
const dlg = 'dialog[open]';

async function seite(opt = {}) {
  const o = await K.oeffnen(browser, Object.assign({}, opt, { master: Object.assign({}, MASTER, opt.master || {}) }));
  // Dienstplan: frei erfundene Beispiel-Schichten (die Anfrage ginge sonst an den Dienst am Stand-PC – der ist hier gesperrt)
  await o.ctx.route('**/kc-sync-dienstplan*', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ revision: 1, cachedAt: '2026-12-11T14:00:00+01:00', sourceUpdatedAt: '2026-12-11T09:00:00+01:00', schichten: [
    { date: '2026-12-11', pseudonym: 'Anna', area: 'Kasse', start: '10:00', end: '14:00' }, { date: '2026-12-11', pseudonym: 'Ben', area: 'Theke', start: '14:00', end: '19:00' },
    { date: '2026-12-11', pseudonym: 'Chris', area: 'Küche', start: '11:00', end: '18:00' }, { date: '2026-12-12', pseudonym: 'Dana', area: 'Kasse', start: '10:00', end: '15:00' }] }) }));
  if (opt.vorStart) await opt.vorStart(o);
  const p = o.p;
  await p.evaluate(() => { const k = document.getElementById('fullscreenGateBtn'); if (k) k.click(); });
  await K.warte(p, 9000);
  await p.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; });
  // Die kurze Startprüfung („KC MarktKasse … Alles betriebsbereit“) abwarten und wegtippen – sie läge sonst über den ersten Bildern
  for (let i = 0; i < 16; i++) {
    await K.warte(p, 500);
    const weg = await p.evaluate(() => { const k = document.getElementById('kcStartupOk'); if (k && !k.disabled && /OK|Weiter|Los|Verstanden/i.test(k.innerText)) { k.click(); return 1; } return k ? 0 : (window.__kcStartGesehen ? 1 : 0); });
    await p.evaluate(() => { if (document.getElementById('kcStartupOk')) window.__kcStartGesehen = 1; });
    if (weg && i > 1) break;
  }
  await K.warte(p, 1500);
  if (!opt.erinnerung) await erinnerungAus(p);
  o.pruefe = () => { if (o.fehler.length) probleme.push('Programmfehler: ' + o.fehler.join(' | ')); const fremd = o.gesperrt.filter(u => !/127\.0\.0\.1|localhost/.test(u)); if (fremd.length) probleme.push('gesperrte Anfragen nach aussen: ' + [...new Set(fremd.map(u => new URL(u).host))].join(', ')); };
  return o;
}

// ---------- Szenen ----------
const SZENEN = {
  async haupt() {
    const o = await seite(); const p = o.p;
    await lege(p, 'Eierlikörpunsch', 'Glühwein rot');
    await foto(p, 'haupt', null, { marken: [[1, '#categories', [0.5, 0.5]], [2, '#productGrid', [0.5, 0.55]], [3, '#cartList', [0.5, 0.6]], [4, '#discountBtn', [-0.25, 0.5]],
      [5, '#accountChargeBtn', [0.5, 0.13]], [6, '#printBonBtn', [0.5, -0.02]], [7, '#rushModeBtn', [1.0, 0.5]], [8, '#notificationBar', [0.75, 0.0]]] });
    for (const g of ['Getränke', 'Speisen', 'Pfand', 'Favoriten', 'Kombi', 'Sonstiges']) await foto(p, 'grp-' + g.toLowerCase().replace('ä', 'ae'), gruppe(g), { pad: 3 });
    await foto(p, 'gruppen', '#categories', { pad: 4 });
    await foto(p, 'kachel', art('Glühwein rot'), { pad: 3 });
    await foto(p, 'kachel-ohne', art('Feuerzangenbowle'), { pad: 3 });
    await foto(p, 'kachel-i', info('Glühwein rot'), { pad: 6 });
    await foto(p, 'kachel-plus', variante('Glühwein rot'), { pad: 6 });
    try { await foto(p, 'kachel-mehr', await finde(p, 'body', '^▼ ?mehr$'), { pad: 6 }); } catch (e) { probleme.push('kachel-mehr: ' + e.message); }
    await foto(p, 'wk-wagen', '.cart-heading-icon', { pad: 6 });
    await foto(p, 'wk-p', '#kcParkBtn', { pad: 6 });
    await foto(p, 'wk-mengen', '#cartQuantityBar button:not(#moreQuantityBtn):not(#undoQuantityBtn)', { pad: 4 });
    await foto(p, 'wk-mehr', '#moreQuantityBtn', { pad: 6 });
    await foto(p, 'wk-zurueck', '#undoQuantityBtn', { pad: 6 });
    await foto(p, 'wk-leeren', '#voidBonBtn', { pad: 6 });
    await foto(p, 'wk-leiste', ['.cart-heading-icon', '#kcParkBtn', '#cartQuantityBar', '#voidBonBtn'], { pad: 4 });
    await foto(p, 'wk-zeile', '#cartList > *:last-child', { pad: 3 });
    await foto(p, 'wk-halb', '#cartList > *:last-child .half-portion-button', { pad: 6 });
    await foto(p, 'wk-proz', '#cartList > *:last-child .position-discount-button', { pad: 6 });
    const minus = await finde(p, '#cartList > *:last-child', '^−$'), plus = await finde(p, '#cartList > *:last-child', '^\\+$');
    await foto(p, 'wk-pm', [minus, plus], { pad: 6 });
    await foto(p, 'wk-weg', '#cartList > *:last-child .delete-row', { pad: 6 });
    await foto(p, 'sum-pos', '#kcPosZeile', { pad: 6 });
    await foto(p, 'sum-rabatt', '#discountBtn', { pad: 6 });
    await foto(p, 'sum-gesamt', ['#grandTotalLabel', '#grandTotal'], { pad: 12 });
    await foto(p, 'pay-rueck', '#kcZahlenTaste', { pad: 4 });
    await foto(p, 'pay-bar', '#payBtn', { pad: 4 });
    await foto(p, 'pay-konto', '#accountChargeBtn', { pad: 4 });
    for (const [n, w] of [['sonder', '#staffBtn'], ['pfand', '#depositBtn'], ['trinkgeld', '#tipBtn'], ['reklamation', '#complaintBtn'], ['bondruck', '#printBonBtn'], ['mehr', '#moreBtn']]) await foto(p, 'kn-' + n, w, { pad: 4 });
    await foto(p, 'kn-alle', ['#staffBtn', '#moreBtn'], { pad: 4 });
    for (const [n, w] of [['training', '#trainingModeTopBtn'], ['stoss', '#rushModeBtn'], ['happy', '#happyHourQuickBtn'], ['team', '#operatorBtn']]) await foto(p, 'st-' + n, w, { pad: 4 });
    await foto(p, 'kopf', ['#secretTrigger', '#headerExitBtn', '#notificationBar', '#messageHistoryBtn'], { pad: 6 });
    for (const [n, w] of [['herz', '#kcHerz'], ['lampen', '#kcLedBlock'], ['programm', '#kcProgramStatusBtn'], ['spiegel', '#mirrorLayoutBtn'], ['schloss', '#screenLockBtn'], ['ton', '#cashSoundBtn'],
      ['uhr', '#timeClockBtn'], ['dienstplan', '#dienstplanBtn'], ['menue', '#menuBtn'], ['tuer', '#headerExitBtn'], ['pfeil', '#messageHistoryBtn'], ['meldung', '#notificationBar']]) await foto(p, 'kopf-' + n, w, { pad: 5 });
    // Pfand-Artikel
    await klick(p, gruppe('Pfand'));
    await foto(p, 'kachel-pfand', [art('Glasrückgabe'), art('Feuerzange Rückgabe')], { pad: 3 });
    await klick(p, gruppe('Sonstiges'));
    await foto(p, 'kachel-sonstiges', '#productGrid', { pad: 2 });
    await klick(p, gruppe('Kombi'));
    await foto(p, 'kachel-kombi', '#productGrid .product-tile', { pad: 3 });
    await klick(p, gruppe('Speisen'));
    await foto(p, 'speisen', '#productGrid', { pad: 2 });
    // Mengenfenster
    await p.evaluate(() => KCTrainingAPI.clearCart()); await klick(p, gruppe('Getränke'));
    await klick(p, art('Glühwein rot'), 500);
    await foto(p, 'haupt-menge', null, { marken: [[1, '#kcMenge [data-km="info"]', [0.5, 1.15]], [2, '#kcMenge [data-km-zahl="2"]', [0.86, 0.2]], [3, '#kcMenge [data-km="minus"]', [0.5, -0.25]], [4, '#kcMenge [data-km="plus"]', [0.5, -0.25]], [5, '#kcMenge [data-km="zu"]', [1.0, 1.15]]] });
    await foto(p, 'menge-fenster', '#kcMenge', { pad: 4 });
    await klick(p, '#kcMenge [data-km-zahl="3"]', 500);
    await foto(p, 'menge-drei', '#kcMenge', { pad: 4 });
    await foto(p, 'meldung-menge', ['#notificationBar', '#messageHistoryBtn'], { pad: 5 });
    await foto(p, 'kachel-haken', art('Glühwein rot'), { pad: 3 });
    for (const [n, w] of [['info', 'info'], ['plus', 'variante'], ['tuer', 'zu'], ['raus', 'minus'], ['mehr', 'plus']]) await foto(p, 'mf-' + n, `#kcMenge [data-km="${w}"]`, { pad: 5 });
    // Zusatz waehlen
    await p.evaluate(() => { KCMengenfenster.zu(); KCTrainingAPI.clearCart(); });
    await klick(p, variante('Glühwein rot'), 500);
    await foto(p, 'zusatz', dlg, { pad: 0 });
    await zu(p); o.pruefe(); await o.ctx.close();
  },

  async schritte() {
    const o = await seite(); const p = o.p;
    await foto(p, 's1', '#categories', { pad: 4 });
    await klick(p, art('Glühwein rot'), 500);
    await foto(p, 's2', [art('Eierlikörpunsch'), art('Glühwein weiß')], { pad: 3 });
    await foto(p, 's3', '#kcMenge', { pad: 4 });
    await p.evaluate(() => KCMengenfenster.zu()); await K.warte(p, 300);
    await foto(p, 's4', ['#staffBtn', '#tipBtn'], { pad: 4 });
    await foto(p, 's5', ['#kcZahlenTaste', '#payBtn'], { pad: 4 });
    o.pruefe(); await o.ctx.close();
  },

  async rueckgeld() {
    const o = await seite(); const p = o.p;
    await lege(p, 'Eierlikörpunsch', 'Glühwein rot');
    await klick(p, '#kcZahlenTaste', 600);
    const zb = await p.evaluate(() => { const b = [...document.querySelectorAll('#kcZahlenEbene button')].find(x => x.innerText.trim() === '7'); const e = b.parentElement; e.setAttribute('data-ka', 'ziffern'); return e.className; });
    const rech = await p.evaluate(() => { let e = document.getElementById('changeDisplay'); while (e && !e.contains(document.getElementById('dueDisplay'))) e = e.parentElement; e.setAttribute('data-ka', 'rechnung'); return e.className; });
    console.log('\n  Rückgeldseite:', zb, '|', rech);
    await foto(p, 'rg-fehlt', '[data-ka="rechnung"]', { pad: 3 });
    await klick(p, await finde(p, '#banknotes', '20'), 400);
    await klick(p, await finde(p, '#coins', '^2 €'), 400);
    await foto(p, 'rueck', null, { marken: [[1, '#banknotes', [0.5, 0.5]], [2, '[data-ka="ziffern"]', [0.42, 0.5]], [3, '#undoCashBtn', [0.5, 0.2]], [4, '[data-ka="rechnung"]', [0.4, 0.5]], [5, '#exactCashBtn', [0.5, -0.05]]] });
    await foto(p, 'rg-scheine', '#banknotes', { pad: 3 });
    await foto(p, 'rg-muenzen', '#coins', { pad: 3 });
    await foto(p, 'rg-ziffern', '[data-ka="ziffern"]', { pad: 3 });
    await foto(p, 'rg-ok', await finde(p, '[data-ka="ziffern"]', '^OK$'), { pad: 5 });
    await foto(p, 'rg-c', await finde(p, '[data-ka="ziffern"]', '^C$'), { pad: 5 });
    await foto(p, 'rg-back', await finde(p, '[data-ka="ziffern"]', '^⌫$'), { pad: 5 });
    await foto(p, 'rg-zurueck', '#undoCashBtn', { pad: 4 });
    await foto(p, 'rg-loeschen', '#kcGegebenLoeschen', { pad: 4 });
    await foto(p, 'rg-rechnung', '[data-ka="rechnung"]', { pad: 3 });
    await foto(p, 'rg-beleg', '#kcBeleg', { pad: 3 });
    for (const [n, w] of [['pfeil', '#kcZahlenZurueckTaste'], ['bondruck', '#kcZahlenEbene #printBonBtn, #printBonBtn'], ['trinkgeld', '#tipBtn'], ['aufrunden', '#roundUpBtn'], ['stimmt', '#exactCashBtn'], ['bar', '#payBtn'], ['ec', '#cardBtn'], ['konto', '#accountChargeBtn']]) await foto(p, 'rg-kn-' + n, w, { pad: 4 });
    await klick(p, '#roundUpBtn', 500);
    await foto(p, 'aufrunden', dlg, { pad: 0 });
    await zu(p); o.pruefe(); await o.ctx.close();
  },

  async sammel() {
    const o = await seite(); const p = o.p;
    await klick(p, '.cart-heading-icon', 700);
    const E = '#kcSammelEbene';
    // Die Karten werden nach jedem Tipp neu gezeichnet – deshalb jedes Mal neu suchen und wirklich antippen
    const karte = async (name, ohne) => { await p.evaluate(([n, o]) => { document.querySelectorAll('[data-ka="karte"]').forEach(x => x.removeAttribute('data-ka')); const k = [...document.querySelectorAll('#kcSammelEbene .kc-sammel-karte')].find(x => { const t = (x.getAttribute('aria-label') || '') + (x.title || '') + x.innerText + x.innerHTML; return t.includes(n) && !(o && t.includes(o)); }); if (k) k.setAttribute('data-ka', 'karte'); }, [name, ohne || '']); };
    for (let i = 0; i < 2; i++) { await karte('Eierlikörpunsch', 'Grünkohl'); await p.click('[data-ka="karte"]'); await K.warte(p, 250); }
    for (let i = 0; i < 4; i++) { await karte('Glühwein rot', 'Grünkohl'); await p.click('[data-ka="karte"]'); await K.warte(p, 250); }
    await karte('Glühwein rot', 'Grünkohl');
    console.log('\n  Sammel:', await p.evaluate(() => document.querySelector('.kc-sammel-kopf').innerText.replace(/\n+/g, ' | ') + ' ## ' + document.querySelector('[data-ka="karte"]').outerHTML.slice(0, 300)));
    await K.warte(p, 400);
    await foto(p, 'sammel', null, { marken: [[1, '.kc-sammel-kopf', [0.5, 0.5]], [2, '.kc-sammel-spalte-kopf', [0.5, 0.5]], [3, '[data-ka="karte"]', [0.85, 0.5]], [4, '.kc-sammel-uebernehmen', [0.5, -0.1]]] });
    await foto(p, 'sa-kopf', '.kc-sammel-kopf', { pad: 0 });
    await foto(p, 'sa-spalte', '.kc-sammel-spalte-kopf', { pad: 4, max: 600 });
    await foto(p, 'sa-karte', '[data-ka="karte"]', { pad: 6 });
    for (const [n, w] of [['pfeil', '.kc-taste-zurueck'], ['abbruch', '.kc-sammel-abbruch'], ['uebernehmen', '.kc-sammel-uebernehmen'], ['bar', '.kc-sammel-bar'], ['rueckgeld', '.kc-sammel-rueckgeld'], ['mehr', '.kc-sammel-mehr']]) await foto(p, 'sa-kn-' + n, E + ' ' + w, { pad: 4 });
    await klick(p, E + ' .kc-sammel-mehr', 500);
    const bild = await finde(p, E, '^Bild$'), text = await finde(p, E, '^Text$');
    await foto(p, 'sa-ansicht', [bild, text], { pad: 8 });
    o.pruefe(); await o.ctx.close();
  },

  async sonder() {
    const o = await seite(); const p = o.p;
    await lege(p, 'Glühwein rot', 'Grünkohl');
    await klick(p, '#staffBtn', 500);
    await foto(p, 'sonder', '#sonderDialog', { pad: 0 });
    await foto(p, 'so-gratis', ['#sonderPersonalBtn', await finde(p, '#sonderDialog', '^Küche DO$')], { pad: 8 });
    await foto(p, 'so-rabatt', [await finde(p, '#sonderDialog', '^BEKANNTE'), '#sonderAndererRabatt'], { pad: 8 });
    await tippe(p, '#sonderDialog', '^MARKTBESCHICKER');
    await K.warte(p, 600);
    await foto(p, 'rabatt-rot', ['#kcPosZeile', '#discountDisplay', '#grandTotalLabel', '#grandTotal', '#discountBtn'], { pad: 12 });
    await foto(p, 'rabatt-knopf-rot', '#discountBtn', { pad: 6 });
    await foto(p, 'haupt-rabatt', null);
    await klick(p, '#discountBtn', 500);
    await foto(p, 'sonder-aktuell', '#sonderDialog', { pad: 0 });
    await klick(p, '#sonderRabattEntfernen', 500); await zu(p);
    // Rabattfenster
    await klick(p, '#staffBtn', 400); await klick(p, '#sonderAndererRabatt', 500);
    await hoch(p); await K.warte(p, 300);
    await foto(p, 'rabatt-leer', '#discountDialog', { pad: 0 });
    await tippe(p, '#discountReasonButtons', 'STAMMGAST');
    await foto(p, 'rabatt', '#discountDialog', { pad: 0 });
    await foto(p, 'rb-oben', '#discountSummary', { pad: 4 });
    await foto(p, 'rb-fuerwen', '#discountStepReason', { pad: 4 });
    await foto(p, 'rb-prozent', '#discountStepPercent', { pad: 4 });
    await foto(p, 'rb-hinweis', '#kcRabattHinweis', { pad: 4 });
    await foto(p, 'rb-uebernehmen', '#applyDiscountBtn', { pad: 5 });
    await foto(p, 'rb-entfernen', '#clearDiscountBtn', { pad: 5 });
    await foto(p, 'rb-abbrechen', await finde(p, '#discountDialog', '^Abbrechen$'), { pad: 5 });
    await normal(p); await zu(p);
    // Personal und Helfer
    await klick(p, '#staffBtn', 400); await klick(p, '#sonderPersonalBtn', 500);
    await foto(p, 'personal-frage', dlg + '#confirmDialog', { pad: 0 });
    await tippe(p, '#confirmDialog', 'Bestätigen'); await K.warte(p, 700);
    await foto(p, 'personal-danach', ['#notificationBar', '#messageHistoryBtn'], { pad: 6 });
    await K.warte(p, 5000); await zu(p); await lege(p, 'Glühwein rot', 'Grünkohl');
    await klick(p, '#staffBtn', 400); await tippe(p, '#sonderDialog', '^Künstler$');
    await foto(p, 'helfer-frage', dlg + '#confirmDialog', { pad: 0 });
    await zu(p);
    // Pfand als Spende
    await p.evaluate(() => KCTrainingAPI.clearCart()); await lege(p, 'Glasrückgabe');
    await foto(p, 'spende-knopf', '#staffBtn', { pad: 4 });
    await foto(p, 'spende-knoepfe', ['#staffBtn', '#moreBtn'], { pad: 4 });
    await klick(p, '#staffBtn', 500);
    await foto(p, 'spende-frage', dlg, { pad: 0 });
    await zu(p);
    // Auszahlung
    await klick(p, '#payBtn', 900);
    console.log('\n  nach Pfand-BAR:', await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id + ': ' + d.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await foto(p, 'auszahlung', dlg, { pad: 0 });
    await zu(p); o.pruefe(); await o.ctx.close();
  },

  async info() {
    const o = await seite(); const p = o.p;
    await klick(p, info('Glühwein rot'), 600);
    await hoch(p, 1700); await K.warte(p, 400);
    await foto(p, 'info', '#productInfoDialog', { pad: 0 });
    for (const [n, t] of [['aus', 'Als ausverkauft markieren'], ['kurve', 'Verkäufe & Prognose'], ['voll', 'Vollständige Produktinformationen'], ['zu', '^Schließen$']]) await foto(p, 'info-kn-' + n, await finde(p, '#productInfoDialog', t), { pad: 5 });
    await normal(p);
    await tippe(p, '#productInfoDialog', 'Als ausverkauft markieren'); await K.warte(p, 500);
    console.log('\n  Sperren:', await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id + ': ' + d.innerText.replace(/\n+/g, ' | ').slice(0, 400)).join(' ## ')));
    const d2 = await p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); d.setAttribute('data-ka', 'sperr'); return d.id; });
    await foto(p, 'sperren', '[data-ka="sperr"]', { pad: 0 });
    await foto(p, 'sperren-kn', await finde(p, '[data-ka="sperr"]', 'sperren'), { pad: 5 });
    await tippe(p, '[data-ka="sperr"]', 'sperren'); await K.warte(p, 600); await zu(p);
    await foto(p, 'kachel-aus', art('Glühwein rot') + ', .product-tile[aria-label*="Glühwein rot"]', { pad: 3 });
    await foto(p, 'haupt-aus', '#productGrid', { pad: 2 });
    await klick(p, '.product-info-button[aria-label*="Glühwein rot"]', 600); await hoch(p, 1700); await K.warte(p, 400);
    await foto(p, 'info-kn-wieder', await finde(p, '#productInfoDialog', 'Wieder verfügbar'), { pad: 5 });
    await zu(p); o.pruefe(); await o.ctx.close();
  },

  async mehr() {
    const o = await seite({ erinnerung: true }); const p = o.p;
    await hoch(p, 1400); await klick(p, '#moreBtn', 600);
    await foto(p, 'mehr', '#moreDialog', { pad: 0 });
    for (const [n, t] of [['entnahme', 'Entnahme'], ['trinkgeld', 'Trinkgeld'], ['pfand', 'Pfandrückgabe'], ['gutschein', 'Gutschein'], ['wertmarke', 'Wertmarke'], ['reklamation', 'Reklamation'], ['feierabend', 'Feierabend'],
      ['bon', 'Letzten Bon'], ['xbericht', 'X-Bericht'], ['konto', 'Kontostände'], ['waehrung', 'Währungsrechner'], ['bediener', 'Bediener wechseln'], ['kamera', '^📷 Kamera'], ['foto', 'Foto wählen'], ['zu', '^Schließen$']]) await foto(p, 'mehr-' + n, await finde(p, '#moreDialog', t), { pad: 5 });
    await foto(p, 'mehr-reiter', [await finde(p, '#moreDialog', '^Funktionen$'), await finde(p, '#moreDialog', 'Einstellungen$')], { pad: 5 });
    await tippe(p, '#moreDialog', 'Einstellungen$');
    await hoch(p, 2300); await K.warte(p, 500);
    await foto(p, 'einst', '#moreDialog', { pad: 0, max: 1000 });
    const zeilen = await p.evaluate(() => [...document.querySelectorAll('#kcMehrEinst [data-kc-zeile]')].map(z => z.dataset.kcZeile + ': ' + z.innerText.replace(/\n+/g, ' | ').slice(0, 90)));
    console.log('\n  Einstellzeilen:\n   ' + zeilen.join('\n   '));
    for (const z of await p.evaluate(() => [...document.querySelectorAll('#kcMehrEinst [data-kc-zeile]')].map(z => z.dataset.kcZeile))) await foto(p, 'ez-' + z.replace(/[^a-z0-9]/gi, ''), `#kcMehrEinst [data-kc-zeile="${z}"]`, { pad: 3, max: 1000 });
    await normal(p); await zu(p);
    // persoenliche Einstellungen: erst einen Namen waehlen
    await klick(p, '#operatorBtn', 500); await tippe(p, '#operatorDialog', '^Anna$'); await K.warte(p, 800);
    console.log('  nach Bedienerwahl:', await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id + ': ' + d.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await zu(p);
    await hoch(p, 2300); await klick(p, '#moreBtn', 500); await tippe(p, '#moreDialog', 'Einstellungen$'); await K.warte(p, 400);
    const kasten = await p.evaluate(() => { const e = [...document.querySelectorAll('#moreDialog *')].filter(x => /Persönliche Einstellungen/.test(x.innerText || '') && x.getBoundingClientRect().height < 260 && x.getBoundingClientRect().height > 40).pop(); if (!e) return null; e.setAttribute('data-ka', 'pers'); return e.innerText.replace(/\n+/g, ' | '); });
    console.log('  Persönlich:', kasten);
    await foto(p, 'persoenlich', '[data-ka="pers"]', { pad: 4 });
    await normal(p); await zu(p); o.pruefe(); await o.ctx.close();
  },

  async fenster1() {
    const o = await seite(); const p = o.p;
    // Reklamation
    await klick(p, '#complaintBtn', 700);
    const R = '#kcReklamationEbene';
    await p.evaluate(() => { const k = [...document.querySelectorAll('#kcReklamationEbene *')].filter(x => x.children.length < 6 && /^Glühwein rot/.test(x.innerText || '') && x.getBoundingClientRect().height > 60)[0]; const z = k.querySelector('img') || k; z.click(); z.click(); });
    await K.warte(p, 300); await tippe(p, R, '^\\+ Rum$');
    await foto(p, 'rekla1', null);
    await tippe(p, R, 'Weiter');
    await foto(p, 'rekla2', null);
    await tippe(p, R, 'Kalt ausgegeben');
    await foto(p, 'rekla3', null);
    await tippe(p, R, 'AUSZAHLUNG'); await K.warte(p, 500);
    await p.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} }); await K.warte(p, 300);
    await foto(p, 'rekla-bon', ['#cartList > *', '#grandTotalLabel', '#grandTotal'], { pad: 8 });
    await p.evaluate(() => KCTrainingAPI.clearCart());
    // Konto, Menge
    await lege(p, 'Glühwein rot', 'Grünkohl');
    await klick(p, '#accountChargeBtn', 500);
    await foto(p, 'konto', dlg, { pad: 0 }); await zu(p);
    await klick(p, '#moreQuantityBtn', 500);
    await foto(p, 'menge', dlg, { pad: 0 }); await zu(p);
    // ein Verkauf mit Rueckgeld, damit es Bons gibt
    await klick(p, '#kcZahlenTaste', 500); await klick(p, await finde(p, '#banknotes', '20'), 400); await klick(p, '#payBtn', 1200);
    console.log('\n  nach Rückgeld-BAR:', await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id + ': ' + d.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await foto(p, 'rueckgeld-danach', null);
    await K.warte(p, 5000); await zu(p);
    await lege(p, 'Eierlikörpunsch'); await klick(p, '#payBtn', 1500); await zu(p);
    // Trinkgeld
    await klick(p, '#tipBtn', 500); await foto(p, 'trinkgeld', '#tipDialog', { pad: 0 }); await zu(p);
    // Bon drucken, Bon ansehen
    await klick(p, '#printBonBtn', 600); await foto(p, 'bondruck', '#bonPrintDialog', { pad: 0 });
    console.log('  Bon drucken:', await p.evaluate(() => document.getElementById('bonPrintDialog').innerText.replace(/\n+/g, ' | ').slice(0, 300) + ' ## ' + [...document.querySelectorAll('#bonPrintDialog button')].map(b => b.className + '|' + b.innerText).join(' ; ')));
    await zu(p);
    // X-Bericht
    await hoch(p, 1700); await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'X-Bericht'); await K.warte(p, 500);
    await foto(p, 'xbericht', '#xBerichtDialog', { pad: 0 }); await normal(p); await zu(p);
    // Bediener
    await klick(p, '#operatorBtn', 500); await foto(p, 'bediener', '#operatorDialog', { pad: 0 }); await zu(p);
    // Kontostaende, Waehrung, Wertmarke
    await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Kontostände'); await foto(p, 'kontostaende', dlg, { pad: 0 }); await zu(p);
    await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Währungsrechner'); await K.warte(p, 400);
    await p.evaluate(() => { const d = document.getElementById('currencyDialog'); const i = d.querySelector('input'); if (i) { i.value = '5,50'; i.dispatchEvent(new Event('input', { bubbles: true })); } const s = d.querySelectorAll('select'); if (s[1]) { s[1].value = 'CHF'; s[1].dispatchEvent(new Event('change', { bubbles: true })); } });
    await K.warte(p, 400); await foto(p, 'waehrung', '#currencyDialog', { pad: 0 }); await zu(p);
    await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Wertmarke'); await foto(p, 'wertmarke', dlg, { pad: 0 }); await zu(p);
    // Kamera
    await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', '^📷 Kamera'); await K.warte(p, 400);
    await foto(p, 'kamera', '#kcKameraAnleitung > *', { pad: 6 }); await zu(p);
    o.pruefe(); await o.ctx.close();
  },

  // Reklamation mit Bon (auch Bons der anderen Kassen – die Antwort des Kassen-PCs ist hier ein Beispiel) und die Lupe im Warenkorb
  async bonwahl() {
    const o = await seite(); const p = o.p;
    const fremd = (nr, zeit, posten) => ({ transactionId: 'bsp-' + nr, bon: nr, bonNumber: nr, time: zeit, registerId: 'KASSE-02', registerName: 'KASSE-02', type: 'sale', method: 'cash', payment: 'BAR',
      total: posten.reduce((s, i) => s + i.qty * i.unitPrice, 0), due: posten.reduce((s, i) => s + i.qty * i.unitPrice, 0), items: posten });
    const gericht = await p.evaluate(() => Object.fromEntries(['grot', 'gweiss', 'gruenkohl'].map(id => { const a = PRODUCTS.find(x => x.id === id); return [id, { key: a.id, id: a.id, name: a.name, qty: 1, unitPrice: a.price, price: a.price, deposit: 0, category: a.category }]; })));
    const bons = [fremd('K02-000041', '2026-12-11T14:02:00.000Z', [{ ...gericht.grot, qty: 2 }]), fremd('K02-000040', '2026-12-11T13:55:00.000Z', [gericht.gruenkohl, gericht.gweiss])];
    await o.ctx.route('**/kc-sync-bon-auskunft*', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify({ bons, stand: bons.map(b => ({ id: b.transactionId, bekannt: true, storniert: false, unklar: false, ansprueche: [] })), kassen: [{ registerId: 'KASSE-02', zuletztGehoertVorSek: 4 }] }) }));
    await lege(p, 'Glühwein rot', 'Grünkohl', 'Feuerzangenbowle');
    await foto(p, 'sum-lupe', '#kcKorbZoomBtn', { pad: 5 });
    await klick(p, '#kcKorbZoomBtn', 900); await foto(p, 'haupt-lupe', null); await klick(p, '#kcKorbZoomBtn', 700);
    await p.evaluate(() => completeSale('cash', { silent: true })); await K.warte(p, 1500); await zu(p);
    await p.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} });
    await klick(p, '#complaintBtn', 700);
    await foto(p, 'rekla-bonknopf', '#kcReklamationEbene [data-rek-bonzeile]', { pad: 4 });
    await klick(p, '#kcReklamationEbene [data-rek-bonaktion="liste"]', 900); await K.warte(p, 700);
    await foto(p, 'rekla-bonliste', null);
    o.pruefe(); await o.ctx.close();
  },
  async fenster2() {
    const o = await seite(); const p = o.p;
    // Kommen & Gehen
    await klick(p, '#timeClockBtn', 600); await foto(p, 'stempel', '#timeClockDialog', { pad: 0 }); await zu(p);
    // Dienstplan, Wer ist da, Programm
    await klick(p, '#dienstplanBtn', 900); await foto(p, 'dienstplan', '#dienstplanDialog', { pad: 0 });
    console.log('\n  Dienstplan:', await p.evaluate(() => document.getElementById('dienstplanDialog').innerText.replace(/\n+/g, ' | ').slice(0, 400)));
    await tippe(p, '#dienstplanDialog', 'Wer ist da'); await K.warte(p, 600);
    console.log('  Wer ist da:', await p.evaluate(() => document.getElementById('werIstDaDialog').innerText.replace(/\n+/g, ' | ').slice(0, 400)));
    await foto(p, 'weristda', '#werIstDaDialog', { pad: 0 }); await zu(p);
    await hoch(p, 1300); await p.click('#kcProgramStatusBtn'); await K.warte(p, 2500);
    console.log('  Programm:', await p.evaluate(() => document.getElementById('kcProgramDialog').innerText.replace(/\n+/g, ' | ').slice(0, 500)));
    console.log('  Programm-Lage:', await p.evaluate(() => { const d = document.getElementById('kcProgramDialog'); const r = d.getBoundingClientRect(); return d.tagName + ' ' + d.open + ' ' + JSON.stringify(r) + ' ' + getComputedStyle(d).display; }));
    await foto(p, 'programm-ganz', null); await foto(p, 'programm', '#kcProgramDialog, #kcProgramDialog *', { pad: 0 }); await normal(p); await zu(p);
    // Entnahme
    await hoch(p, 1500); await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Entnahme'); await K.warte(p, 400);
    await foto(p, 'entnahme-leer', '#withdrawDialog', { pad: 0 });
    await tippe(p, '#withdrawDialog', 'GETRÄNKE');
    console.log('  Entnahme-Knöpfe:', await p.evaluate(() => [...document.querySelectorAll('#withdrawDialog button')].map(b => (b.id || b.className) + '|' + b.innerText.replace(/\n/g, ' ') + '|' + (b.getAttribute('aria-label') || b.title || '') + '|' + JSON.stringify(b.dataset)).join(' ; ')));
    await klick(p, '#withdrawDialog [data-geld="20"]', 300);
    await p.evaluate(() => { const i = [...document.querySelectorAll('#withdrawDialog input, #withdrawDialog textarea')].find(x => x.getBoundingClientRect().width > 100 && x.type !== 'hidden'); if (i) { i.value = 'Bier Kneipe'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await tippe(p, '#withdrawDialog', 'BON / QUITTUNG VORHANDEN');
    await foto(p, 'entnahme', '#withdrawDialog', { pad: 0 });
    await normal(p); await zu(p);
    // Gutschein
    await hoch(p, 1300); await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Gutschein'); await K.warte(p, 400);
    await tippe(p, '#gutscheinDialog', '^20,00');
    await foto(p, 'gutschein', '#gutscheinDialog', { pad: 0 });
    await tippe(p, '#gutscheinDialog', '^Einlösen$');
    await foto(p, 'gutschein-einloesen', '#gutscheinDialog', { pad: 0 });
    await tippe(p, '#gutscheinDialog', '^Übersicht$');
    await foto(p, 'gutschein-uebersicht', '#gutscheinDialog', { pad: 0 });
    await normal(p); await zu(p);
    // Sperrbildschirm und Reinigen
    await klick(p, '#screenLockBtn', 700);
    console.log('  Sperre:', await p.evaluate(() => [...document.querySelectorAll('body > *, html > *')].filter(e => e.getBoundingClientRect().width > 600 && getComputedStyle(e).position === 'fixed').map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await foto(p, 'sperre', null);
    try { await tippe(p, 'body', 'BILDSCHIRM REINIGEN'); await K.warte(p, 800); await foto(p, 'reinigen', null);
      console.log('  Reinigen:', await p.evaluate(() => [...document.querySelectorAll('body > *, html > *')].filter(e => e.getBoundingClientRect().width > 600 && getComputedStyle(e).position === 'fixed').map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 300)).join(' ## '))); } catch (e) { probleme.push('reinigen: ' + e.message); }
    o.pruefe(); await o.ctx.close();
  },

  async parken() {
    const o = await seite(); const p = o.p;
    await lege(p, 'Glühwein rot', 'Glühwein rot'); await klick(p, '#kcParkBtn', 500);
    await lege(p, 'Glühwein rot', 'Eierlikörpunsch');
    await foto(p, 'park-knopf', ['.cart-heading-icon', '#kcParkBtn', '#cartQuantityBar button:nth-child(2)'], { pad: 5 });
    await klick(p, '#kcParkBtn', 500);
    await foto(p, 'park-zahl', '#kcParkBtn', { pad: 8 });
    await klick(p, '#kcParkBtn', 700);
    const E = await p.evaluate(() => { const e = [...document.querySelectorAll('div,section')].filter(x => /Geparkte Bons/.test(x.innerText || '') && getComputedStyle(x).position === 'fixed')[0]; if (e) e.setAttribute('data-ka', 'park'); return e ? e.id + '.' + e.className : null; });
    console.log('\n  Park-Ebene:', E);
    for (let i = 0; i < 2; i++) { await p.evaluate(() => { const c = [...document.querySelectorAll('[data-ka="park"] *')].find(x => x.children.length === 0 && x.textContent.trim() === '☐'); if (c) c.click(); }); await K.warte(p, 300); }
    await foto(p, 'park1', null);
    await tippe(p, '[data-ka="park"]', 'VERBINDEN'); await K.warte(p, 400);
    await foto(p, 'park2', null);
    console.log('  Park-Text:', await p.evaluate(() => document.querySelector('[data-ka="park"]').innerText.replace(/\n+/g, ' | ').slice(0, 400)));
    await tippe(p, '[data-ka="park"]', 'ALLE HOLEN'); await K.warte(p, 600);
    await p.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} }); await K.warte(p, 300);
    await foto(p, 'park3', ['#cartList > *', '#grandTotalLabel', '#grandTotal', '#kcPosZeile'], { pad: 8 });
    // halbe Portion
    await p.evaluate(() => KCTrainingAPI.clearCart()); await lege(p, 'Glühwein rot', 'Glühwein rot');
    await klick(p, '#cartList .half-portion-button', 500);
    await foto(p, 'halb1', ['#cartList > *', '#grandTotalLabel', '#grandTotal', '#kcPosZeile'], { pad: 8 });
    await p.evaluate(() => [...document.querySelectorAll('#cartList .delete-row')].pop().click()); await K.warte(p, 500);
    await foto(p, 'halb2', dlg, { pad: 0 }); await zu(p);
    await p.evaluate(() => KCTrainingAPI.clearCart());
    // Bon verwerfen
    await lege(p, 'Glühwein rot'); await klick(p, '#voidBonBtn', 500);
    await foto(p, 'verwerfen', dlg, { pad: 0 });
    await tippe(p, '#confirmDialog', 'Bestätigen'); await K.warte(p, 500);
    await foto(p, 'meldung-geloescht', ['#notificationBar', '#messageHistoryBtn'], { pad: 5 });
    o.pruefe(); await o.ctx.close();
  },

  async gutscheinteil() {
    const o = await seite(); const p = o.p;
    // einen Beispiel-Gutschein ueber 3,50 € ausstellen (nur im Wegwerf-Browser)
    const nr = await p.evaluate(async () => { try { const g = await KCGutschein.ausstellen(3.5, {}); return g && (g.nummer || g.code || g.id || JSON.stringify(g).slice(0, 200)); } catch (e) { return 'FEHLER ' + e.message; } });
    console.log('\n  Gutschein:', nr, await p.evaluate(() => JSON.stringify(KCGutschein.alle()).slice(0, 300)));
    await lege(p, 'Feuerzangenbowle', 'Feuerzangenbowle');
    await hoch(p, 1300); await klick(p, '#moreBtn', 400); await tippe(p, '#moreDialog', 'Gutschein'); await K.warte(p, 400);
    await tippe(p, '#gutscheinDialog', '^Einlösen$');
    const num = await p.evaluate(() => { const a = KCGutschein.alle(); const g = a[a.length - 1]; return g && (g.nummer || g.code || g.id); });
    await p.evaluate(n => { const i = [...document.querySelectorAll('#gutscheinDialog input')].find(x => x.getBoundingClientRect().width > 0); i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); }, num);
    await tippe(p, '#gutscheinDialog', 'Gutschein prüfen'); await K.warte(p, 600);
    console.log('  Einlösen:', await p.evaluate(() => document.getElementById('gutscheinDialog').innerText.replace(/\n+/g, ' | ').slice(0, 500)));
    await foto(p, 'gs-teil1', '#gutscheinDialog', { pad: 0 });
    await tippe(p, '#gutscheinDialog', 'anrechnen'); await K.warte(p, 600); await normal(p); await zu(p);
    await p.evaluate(() => { try { KCMengenfenster.zu(); } catch (e) {} }); await K.warte(p, 300);
    await foto(p, 'gs-teil2', ['#cartList > *', '#grandTotalLabel', '#grandTotal', '#kcPosZeile'], { pad: 8 });
    o.pruefe(); await o.ctx.close();
  },

  async neu() {
    const o = await seite({ erinnerung: true }); const p = o.p;
    // Zeitbalken und Erinnerung „Verkauf abschliessen“
    await lege(p, 'Glühwein rot');
    await K.warte(p, 4000);
    await foto(p, 'zeitbalken', '#kcAbschlussUhr', { pad: 5 });
    await K.warte(p, 23000);
    await foto(p, 'bar-puls', ['#payBtn', '#accountChargeBtn'], { pad: 6 });
    await K.warte(p, 6000);
    console.log('\n  Erinnerung:', await p.evaluate(() => [...document.querySelectorAll('[id^=kcAbschluss]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await foto(p, 'erinnerung', null);
    await p.evaluate(() => { KCAbschlussErinnerung.alarmAus(); }); await erinnerungAus(p); await K.warte(p, 300);
    // Fertigmachen
    await lege(p, 'Grünkohl'); await klick(p, '#payBtn', 1500);
    console.log('  nach BAR:', await p.evaluate(() => document.getElementById('accountChargeBtn').innerText + ' ## ' + [...document.querySelectorAll('[id^=kcFertig]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 150)).join(' ## ')));
    await foto(p, 'fertig-knopf', ['#payBtn', '#accountChargeBtn'], { pad: 6 });
    await foto(p, 'fertig-haupt', null);
    await foto(p, 'fertig-karte', '#cartList', { pad: 4 });
    await p.evaluate(() => KCFertigmachen.grossOeffnen()); await K.warte(p, 600);
    await foto(p, 'fertig-gross', null);
    await p.evaluate(() => KCFertigmachen.grossSchliessen()); await K.warte(p, 300);
    // Gruener Haken
    await p.evaluate(() => KCGruenerHaken.zeigen()); await K.warte(p, 400);
    await foto(p, 'haken', null);
    await K.warte(p, 4000);
    await hoch(p, 1200); await p.evaluate(() => KCGruenerHaken.oeffnen()); await K.warte(p, 500);
    console.log('  Haken-Fenster:', await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id + ': ' + d.innerText.replace(/\n+/g, ' | ').slice(0, 300)).join(' ## ')));
    await foto(p, 'haken-fenster', dlg, { pad: 0 }); await normal(p); await zu(p);
    o.pruefe(); await o.ctx.close();
  },

  async neu2() {
    const o = await seite(); const p = o.p;
    // Nachricht vom Kassenwart
    await p.evaluate(() => KCKassenNachricht.empfange('nachricht:' + JSON.stringify({ id: 'beispiel-1', text: 'Bitte an das Abmelden denken.', um: '2026-12-11T15:05:00+01:00' }))); await K.warte(p, 800);
    console.log('\n  Nachricht:', await p.evaluate(() => [...document.querySelectorAll('[id^=kcNachricht],[id^=kcKassenNachricht]')].map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 200)).join(' ## ')));
    await foto(p, 'nachricht', null);
    await foto(p, 'nachricht-fenster', '#kcKassenNachricht > *', { pad: 14 });
    try { await tippe(p, '#kcKassenNachricht', 'Gelesen', '*:not(:has(*))'); } catch (e) { probleme.push('nachricht schliessen: ' + e.message); }
    // Akku-Warnung
    await p.evaluate(() => { KCSyncLiveEvent.akku = () => ({ stand: 30, laedt: false }); KCAkkuWarnung.pruefe(); }); await K.warte(p, 800);
    console.log('  Akku:', await p.evaluate(() => JSON.stringify(KCAkkuWarnung.zustand()) + ' ## ' + [...document.querySelectorAll('[id^=kcAkku]')].map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 250)).join(' ## ')));
    await foto(p, 'akku', null);
    try { await tippe(p, 'body', 'Verstanden'); await K.warte(p, 600); await foto(p, 'akku-rahmen', null); } catch (e) { probleme.push('akku: ' + e.message); }
    await p.evaluate(() => { KCSyncLiveEvent.akku = () => ({ stand: 80, laedt: true }); KCAkkuWarnung.pruefe(); }); await K.warte(p, 500);
    // Scanner-Test
    await p.evaluate(() => KCScannerStatus.testOeffnen()); await K.warte(p, 500);
    console.log('  Scanner:', await p.evaluate(() => [...document.querySelectorAll('[id^=kcScanner]')].map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 300)).join(' ## ')));
    await foto(p, 'scannertest', null);
    await p.evaluate(() => KCScannerStatus.testSchliessen());
    // Kopfzeile klein + Leiste
    await p.evaluate(() => KCKopfKlein.setze(true)); await K.warte(p, 600);
    await foto(p, 'kopf-klein', ['#kcLedBlock', '#kcKopfAuf', '#headerExitBtn', '#notificationBar', '#messageHistoryBtn'], { pad: 6 });
    await foto(p, 'haupt-kopfklein', null);
    await p.evaluate(() => KCKopfKlein.auf()); await K.warte(p, 600);
    console.log('  Leiste:', await p.evaluate(() => [...document.querySelectorAll('[id^=kcKopf]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.id + ': ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 300)).join(' ## ')));
    await foto(p, 'leiste', null);
    await p.evaluate(() => { KCKopfKlein.zu(); KCKopfKlein.setze(false); }); await K.warte(p, 400);
    // Stosszeiten
    await lege(p, 'Glühwein rot'); await klick(p, '#rushModeBtn', 700);
    await foto(p, 'stoss', null);
    await foto(p, 'meldung-stoss', ['#notificationBar', '#messageHistoryBtn'], { pad: 5 });
    await klick(p, '#rushModeBtn', 500); await p.evaluate(() => KCTrainingAPI.clearCart());
    // Meldungsverlauf
    await p.evaluate(() => document.getElementById('messageHistoryDialog').showModal()); await K.warte(p, 300);
    await foto(p, 'verlauf', '#messageHistoryDialog', { pad: 0 }); await zu(p);
    // Ausgang
    await klick(p, '#headerExitBtn', 500); await foto(p, 'verlassen', dlg, { pad: 0 }); await zu(p);
    // Herz
    await klick(p, '#kcHerz', 600); await foto(p, 'herz', null);
    o.pruefe(); await o.ctx.close();
  },

  async training() {
    const o = await seite({ master: { trainingMode: true } }); const p = o.p;
    await lege(p, 'Glühwein rot');
    await foto(p, 'training', null);
    await foto(p, 'st-training-an', '#trainingModeTopBtn', { pad: 4 });
    await p.evaluate(() => KCTrainingAPI.clearCart());
    await hoch(p, 1400); await klick(p, '#moreBtn', 500);
    await foto(p, 'mehr-videos', '#kcSvMehrBtn', { pad: 5 });
    await klick(p, '#kcSvMehrBtn', 700);
    await foto(p, 'videos', '#kcSvFenster', { pad: 0 });
    await normal(p); await zu(p); o.pruefe(); await o.ctx.close();
  },

  async fuellung() {
    // Wechselgeld vom Kassenwart: die Anfrage an den Dienst am Stand-PC wird hier mit einem Beispiel beantwortet
    const o = await seite({ vorStart: async o => { await o.ctx.route('**/kc-sync-finance-transfer*', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ pending: { transferId: 'BEISPIEL-1', payload: { type: 'topup', registerId: 'KASSE-01', amount: 100, businessDate: '2026-12-11' } } }) })); } });
    const p = o.p;
    await p.evaluate(() => KCFinanceTransferKasse.pruefeAufUebergabe()); await K.warte(p, 1200);
    console.log('\n  Füllung:', await p.evaluate(async () => { let a = ''; try { const r = await fetch(KCSyncConnection.buildUrl('/kc-sync-finance-transfer')); a = r.status + ' ' + (await r.text()).slice(0, 80); } catch (e) { a = 'FEHLER ' + e.message; } return KCSyncConnection.buildUrl('/kc-sync-finance-transfer') + ' -> ' + a + ' | Tag ' + (typeof localBusinessDate === 'function' ? localBusinessDate() : '?') + ' | offen: ' + [...document.querySelectorAll('dialog[open],#kcPinLockOverlay')].map(d => d.id).join(','); }));
    await foto(p, 'fuellung', '#kcFinanceTransferOverlay > div', { pad: 14 });
    await foto(p, 'fuellung-ganz', null);
    o.fehler.length = 0; await o.ctx.close();
  },
};

(async () => {
  const wahl = process.argv.slice(2);
  const server = await K.server(); browser = await K.chromium.launch();
  for (const [name, fn] of Object.entries(SZENEN)) {
    if (wahl.length && !wahl.includes(name)) continue;
    process.stdout.write(`\n[${name}] `);
    try { await fn(); } catch (e) { probleme.push(`Szene ${name} abgebrochen: ${e.message.split('\n')[0]}`); process.stdout.write('ABBRUCH'); for (const c of browser.contexts()) if (!wandler || c !== wandler.context()) await c.close().catch(() => {}); }
  }
  await browser.close(); server.close();
  fs.writeFileSync(MARKEN_DATEI, JSON.stringify(MARKEN, null, 1));
  console.log(`\n\n${Object.keys(MARKEN).length} Bilder in ${ZIEL}`);
  if (probleme.length) { console.log('\nPROBLEME:\n - ' + probleme.join('\n - ')); process.exitCode = 1; }
})();
