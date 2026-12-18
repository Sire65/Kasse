// Nimmt alle Bildschirmfotos für das Handbuch auf und legt sie in bilder/ ab.
// Aufruf:  NODE_PATH=/opt/node-tools/node_modules node werkzeuge/handbuch-pc-manager/bildschirmfotos.cjs [Zielordner]
'use strict';
const path = require('path'), fs = require('fs');
const { starte } = require('./browser.cjs');

const ZIEL = path.resolve(process.argv[2] || path.join(__dirname, 'bilder'));
const VERBOTEN = /admin/i;                       // darf in keinem Bild lesbar sein
const nur = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const P = (ansicht) => `[data-view-panel="${ansicht}"]`;

(async () => {
  fs.mkdirSync(ZIEL, { recursive: true });
  const s = await starte();
  const p = s.seite;
  const fertig = [];

  // Rechteck um ein oder mehrere Elemente (Seitenkoordinaten).
  async function rechteck(auswahl, rand = 6) {
    const liste = Array.isArray(auswahl) ? auswahl : [auswahl];
    const r = await p.evaluate((liste) => {
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity, fehlt = [];
      for (const a of liste) {
        const e = document.querySelector(a);
        if (!e || !e.getClientRects().length) { fehlt.push(a); continue; }
        const b = e.getBoundingClientRect();
        x1 = Math.min(x1, b.left + scrollX); y1 = Math.min(y1, b.top + scrollY); x2 = Math.max(x2, b.right + scrollX); y2 = Math.max(y2, b.bottom + scrollY);
      }
      return { x1, y1, x2, y2, fehlt, breite: document.documentElement.clientWidth };
    }, liste);
    if (r.fehlt.length) throw new Error('Element fehlt: ' + r.fehlt.join(', '));
    const x = Math.max(0, r.x1 - rand), y = Math.max(0, r.y1 - rand);
    return { x, y, width: Math.min(r.breite, r.x2 + rand) - x, height: r.y2 + rand - y };
  }

  // Sucht im Ausschnitt nach dem verbotenen Wort (auch in eingebetteten Seiten).
  async function pruefeText(clip, name) {
    const treffer = await p.evaluate(({ clip, muster }) => {
      const re = new RegExp(muster, 'i'), funde = [];
      const suche = (doc, dx, dy) => {
        const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (!re.test(n.nodeValue)) continue;
          const e = n.parentElement; if (!e || !e.getClientRects().length) continue;
          const st = doc.defaultView.getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') continue;
          const b = e.getBoundingClientRect(), x = b.left + dx, y = b.top + dy;
          if (x < clip.x + clip.width && x + b.width > clip.x && y < clip.y + clip.height && y + b.height > clip.y) funde.push(n.nodeValue.trim().slice(0, 60));
        }
        for (const el of doc.querySelectorAll('input,select,textarea')) {
          const text = el.tagName === 'SELECT' ? (el.selectedOptions[0]?.textContent || '') : (el.value || '') + ' ' + (el.placeholder || '');
          if (!re.test(text) || !el.getClientRects().length) continue;
          const b = el.getBoundingClientRect(), x = b.left + dx, y = b.top + dy;
          if (x < clip.x + clip.width && x + b.width > clip.x && y < clip.y + clip.height && y + b.height > clip.y) funde.push('Feld: ' + text.trim().slice(0, 60));
        }
        for (const f of doc.querySelectorAll('iframe')) { try { const b = f.getBoundingClientRect(); if (f.contentDocument?.body) suche(f.contentDocument, dx + b.left, dy + b.top); } catch (e) { funde.push('Rahmen nicht prüfbar'); } }
      };
      suche(document, scrollX, scrollY);
      return funde;
    }, { clip, muster: VERBOTEN.source });
    if (treffer.length) throw new Error(`Bild ${name}: verbotenes Wort sichtbar: ${treffer.join(' | ')}`);
  }

  async function bild(name, auswahl, { rand = 6, maxHoehe = 0, ganz = false } = {}) {
    if (nur && !nur.has(name)) return;
    let clip;
    if (ganz) { const g = p.viewportSize(); clip = { x: 0, y: 0, width: g.width, height: g.height }; }
    else { clip = await rechteck(auswahl, rand); if (maxHoehe && clip.height > maxHoehe) clip.height = maxHoehe; }
    await pruefeText(clip, name);
    await p.screenshot({ path: path.join(ZIEL, name + '.png'), fullPage: !ganz, clip, animations: 'disabled' });
    fertig.push({ name, breite: Math.round(clip.width), hoehe: Math.round(clip.height) });
  }
  const klick = async (auswahl) => { await p.evaluate((a) => { const e = document.querySelector(a); if (!e) throw new Error('Knopf fehlt: ' + a); e.click(); }, auswahl); await s.warte(900); };
  const klickText = async (bereich, text) => { await p.evaluate(({ bereich, text }) => { const e = [...document.querySelectorAll(bereich + ' button')].find((b) => b.textContent.replace(/\s+/g, ' ').trim() === text); if (!e) throw new Error('Knopf fehlt: ' + text); e.click(); }, { bereich, text }); await s.warte(900); };
  const setze = async (auswahl, wert) => { await p.evaluate(({ a, w }) => { const e = document.querySelector(a); if (!e) throw new Error('Feld fehlt: ' + a); if (e.type === 'checkbox') { if (e.checked !== !!w) e.click(); return; } e.value = w; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, { a: auswahl, w: wert }); await s.warte(300); };
  const marke = async (auswahl, kennung) => p.evaluate(({ a, k }) => { const e = document.querySelector(a); if (e) e.setAttribute('data-hb', k); return !!e; }, { a: auswahl, k: kennung });

  // ---------- 1 Überblick ----------
  await s.geheZu('dashboard');
  await bild('fenster-ganz', null, { ganz: true });
  await bild('kopfzeile', 'header.header', { rand: 0 });
  await bild('kopf-lampen', ['#managerLockNow', '#kcSupabaseLedGroup'], { rand: 8 });
  await bild('nav-werkzeuge', '.kc-nav-tools', { rand: 6 });
  await bild('nav-leiste-unten', '.kc-bottom-dock', { rand: 6 });
  // Navigation mit allen aufgeklappten Gruppen
  await p.evaluate(() => document.querySelectorAll('.sidebar .nav-group-toggle').forEach((t) => { if (t.getAttribute('aria-expanded') !== 'true') t.click(); }));
  await s.warte(600);
  await p.addStyleTag({ content: '#kcNavRail { visibility: hidden !important; }' }).then((h) => h.evaluate((e) => e.setAttribute('data-hb', 'navstil')));
  for (const g of ['masterdata', 'operation', 'program', 'data', 'system']) await bild('nav-' + g, `.sidebar [data-nav-group="${g}"]`, { rand: 4 });
  await p.evaluate(() => { document.querySelector('[data-hb="navstil"]')?.remove(); document.querySelectorAll('.sidebar .nav-group-toggle').forEach((t) => { if (t.getAttribute('aria-expanded') === 'true') t.click(); }); });
  await s.warte(400);

  // ---------- 2 Dashboard ----------
  await s.geheZu('dashboard');
  const D = P('dashboard');
  await marke(`${D} .kc-vab-leiste`, 'vab');
  await bild('dashboard-geraete', `${D} .kc-gl`);
  await bild('dashboard-holen', '[data-hb="vab"]');
  await bild('dashboard-reiter', `${D} .kc-dashboard-tabs`);
  await bild('dashboard-kennzahlen', `${D} .kpis`);
  await bild('dashboard-grafiken', `${D} .dashboard-grid`, { maxHoehe: 640 });
  await klickText(D + ' .kc-dashboard-tabs', 'Umsatz- und Kundenanalyse'); await s.warte(1500);
  await bild('dashboard-analyse', '#kcAnalysisDashboard', { maxHoehe: 830 });
  await klickText(D + ' .kc-dashboard-tabs', 'Mengen und Bestand'); await s.warte(1500);
  await bild('dashboard-mengen', '#kcInventoryDashboard', { maxHoehe: 700 });
  await klickText(D + ' .kc-dashboard-tabs', '📋 Verkaufstafel'); await s.warte(3000);
  await bild('verkaufstafel', '#kcVerkaufstafel', { maxHoehe: 720 });
  await klickText(D + ' .kc-dashboard-tabs', 'Übersicht');
  // Info-Fenster eines Geräts
  await klick(`${D} .kc-gl button:nth-of-type(2), ${D} .kc-gl [data-geraet]:nth-of-type(2)`).catch(() => {});
  if (await p.$('#kcGeraeteInfo .kc-gi-box')) { await s.warte(800); await bild('geraete-info', '#kcGeraeteInfo .kc-gi-box', { rand: 4 }); await p.keyboard.press('Escape'); await s.warte(300); await p.evaluate(() => document.getElementById('kcGeraeteInfo')?.remove()); }

  // ---------- 3 Stammdaten ----------
  await s.geheZu('groups');
  await bild('warengruppen', P('groups'));
  await s.geheZu('articles');
  const A = P('articles');
  await p.evaluate((A) => { const z = [...document.querySelectorAll(A + ' table tbody tr')].find((r) => /Glühwein rot/.test(r.textContent) && !/Happy/.test(r.textContent)); z?.click(); }, A);
  await s.warte(600);
  await bild('artikel-grunddaten', A, { maxHoehe: 700 });
  await p.evaluate((A) => { const b = [...document.querySelectorAll(A + ' button')]; const f = (t) => b.find((x) => x.textContent.replace(/\s+/g, ' ').trim() === t); f('＋ Neu')?.parentElement?.setAttribute('data-hb', 'aknoepfe'); f('Grunddaten')?.parentElement?.setAttribute('data-hb', 'areiter'); f('📤 Artikel, Warengruppen und Darstellung an alle Kassen senden')?.setAttribute('data-hb', 'asenden'); }, A);
  await bild('artikel-knoepfe', '[data-hb="aknoepfe"]');
  await bild('artikel-reiter', '[data-hb="areiter"]');
  await bild('artikel-senden', '[data-hb="asenden"]');
  await klickText(A, 'Verkauf');
  await setze('#aHappyHour', true); await p.fill('#aHappyHourPrice', '3'); await p.dispatchEvent('#aHappyHourPrice', 'change'); await s.warte(300);
  await p.evaluate(() => document.getElementById('aPrice')?.closest('.tab-panel,section,div.form-grid,form,div')?.setAttribute('data-hb', 'averkauf'));
  await bild('artikel-verkauf', ['#aPrice', '#aStaff', '#aMinStock', '#aHalfPrice'], { rand: 26 });
  await klickText(A, '💾 Speichern');
  await klickText(A, 'Informationen');
  await bild('artikel-informationen', ['#aInfoStatus', '#aBig14Editor'], { rand: 26 });
  await klickText(A, 'Preishistorie');
  await p.evaluate((A) => [...document.querySelectorAll(A + ' h3')].find((h) => h.textContent.trim() === 'Preisanpassung planen')?.parentElement?.setAttribute('data-hb', 'preis'), A);
  await bild('artikel-preishistorie', '[data-hb="preis"]');
  await klickText(A, 'Darstellung');
  await bild('artikel-darstellung', ['#aColor', '#aPreview'], { rand: 26 });
  await klickText(A, 'Grunddaten');

  await s.geheZu('happyhour');
  const H = P('happyhour');
  await setze('#hhAktiv', true); await setze('#hhVon', '2026-12-04'); await setze('#hhBis', '2026-12-20');
  await p.evaluate((H) => { const z = [...document.querySelectorAll(H + ' input[type="time"]')]; const s = (e, w) => { e.value = w; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; if (z[0]) s(z[0], '17:00'); if (z[1]) s(z[1], '18:00'); }, H);
  await klick('#hhSpeichern'); await s.warte(800);
  await bild('happyhour', H);

  await s.geheZu('labels');
  await bild('etiketten', P('labels'));

  // ---------- 4 Kassenbetrieb ----------
  await s.geheZu('registers');
  await bild('kassen', [`${P('registers')} .page-head`, '#registerCards'], { rand: 10 });
  await s.geheZu('cashprep');
  await p.evaluate((M) => document.querySelector(M + ' .page-head')?.nextElementSibling?.setAttribute('data-hb', 'mbhinweis'), P('cashprep'));
  await bild('moneybutler', [`${P('cashprep')} .page-head`, '[data-hb="mbhinweis"]'], { rand: 10 });
  await s.geheZu('closing');
  const C = P('closing');
  await p.evaluate((C) => { const h = [...document.querySelectorAll(C + ' h2,' + C + ' h3')]; const f = (t) => h.find((x) => x.textContent.trim() === t)?.closest('article,.panel,section'); f('Von den Kassen gemeldet')?.setAttribute('data-hb', 'cgemeldet'); f('Offene Abschlüsse')?.setAttribute('data-hb', 'coffen'); f('Scanner-Eingang')?.setAttribute('data-hb', 'cscanner'); }, C);
  await bild('abschluss-gemeldet', '[data-hb="cgemeldet"]');
  await bild('abschluss-offen', ['[data-hb="cscanner"]', '[data-hb="coffen"]'], { maxHoehe: 330 });
  await s.geheZu('businessyear');
  await bild('geschaeftsjahr', P('businessyear'));
  await s.geheZu('training');
  await bild('schulung', P('training'));
  await s.geheZu('tvscreen');
  const T = P('tvscreen');
  await p.evaluate((T) => { const h = [...document.querySelectorAll(T + ' h2,' + T + ' h3')]; const f = (t) => h.find((x) => x.textContent.trim() === t)?.closest('article,.panel,section,div'); f('Aktuelle TV-Folie')?.setAttribute('data-hb', 'tvfolie'); f('Schnellaktionen')?.setAttribute('data-hb', 'tvaktion'); f('Wie oft welche Folie kommt')?.setAttribute('data-hb', 'tvtakt'); }, T);
  await bild('tv', [`${T} .panel-head`, '[data-hb="tvfolie"]', '[data-hb="tvaktion"]'], { rand: 10 });
  await s.geheZu('receipt');
  await bild('bonlayout', P('receipt'));
  await s.geheZu('pricelist');
  await bild('preisliste', P('pricelist'));
  await s.geheZu('verbindung');
  const V = P('verbindung');
  await p.evaluate((V) => { const h = [...document.querySelectorAll(V + ' h2,' + V + ' h3')]; h.find((x) => /QR-Zettel/.test(x.textContent))?.closest('article,.panel,section')?.setAttribute('data-hb', 'vzettel'); }, V);
  await bild('verbindung', [`${V} .page-head`, '[data-hb="vzettel"]'], { rand: 10 });
  await s.geheZu('gutscheine');
  await bild('gutscheine', P('gutscheine'));
  await s.geheZu('vorfuehrung');
  await bild('vorfuehrdaten', P('vorfuehrung'), { maxHoehe: 300 });
  await s.geheZu('timeclock');
  const Z = P('timeclock');
  await p.evaluate((Z) => { const h = [...document.querySelectorAll(Z + ' h2,' + Z + ' h3')]; const f = (t) => h.find((x) => x.textContent.trim() === t)?.closest('article,.panel,section'); f('Freigabe für Kassen')?.setAttribute('data-hb', 'zfrei'); f('Mitglied / Aushilfe anlegen')?.setAttribute('data-hb', 'zneu'); f('Von den Kassen gemeldet')?.setAttribute('data-hb', 'zgemeldet'); f('Dienstplan-Schnittstelle')?.setAttribute('data-hb', 'zdienst'); }, Z);
  await bild('zeiterfassung', ['[data-hb="zfrei"]', '[data-hb="zneu"]'], { rand: 2 });
  await bild('zeiterfassung-gemeldet', ['[data-hb="zgemeldet"]', '[data-hb="zdienst"]']);
  await s.geheZu('live-monitor');
  await bild('live-monitor', P('live-monitor'));

  // ---------- 5 Programm ----------
  await s.geheZu('tvscreen');
  await p.evaluate((T) => { const e = [...document.querySelectorAll(T + ' summary,' + T + ' h3,' + T + ' h4,' + T + ' strong')].find((x) => /Programmpunkt von Hand ergänzen/.test(x.textContent)); const d = e?.closest('details'); if (d) { d.open = true; d.setAttribute('data-hb', 'prhand'); } }, T);
  await s.warte(300);
  if (await p.$('[data-hb="prhand"]')) await bild('programm-hand', '[data-hb="prhand"]');

  // ---------- 6 Auswertung & Daten ----------
  await s.geheZu('reports');
  const R = P('reports');
  await setze('#rFrom', '2026-12-18'); await setze('#rTo', '2026-12-18');
  await klickText(R, 'Auswertung aktualisieren');
  await bild('auswertungen', R, { maxHoehe: 660 });
  await s.geheZu('kassenprotokoll');
  await bild('kassenprotokoll', P('kassenprotokoll'));

  // ---------- 7 System & Sicherheit ----------
  await s.geheZu('settings');
  await bild('einstellungen', [`${P('settings')} .page-head`, '#saveSettings'], { rand: 10 });
  await s.geheZu('featureconfig');
  await bild('funktionen', P('featureconfig'), { maxHoehe: 600 });
  await s.geheZu('workspace');
  await p.evaluate((W) => [...document.querySelectorAll(W + ' h2,' + W + ' h3')].find((x) => /Reihenfolge der Karteikartenreiter/.test(x.textContent))?.closest('article,.panel,section')?.setAttribute('data-hb', 'wreihe'), P('workspace'));
  await bild('kassenoberflaeche', [`${P('workspace')} .page-head`, '[data-hb="wreihe"]'], { rand: 10 });
  await s.geheZu('devices');
  await p.evaluate((G) => { const b = [...document.querySelectorAll(G + ' button')].find((x) => /Geräte-Assistent starten/.test(x.textContent)); b?.closest('article,.panel,section')?.setAttribute('data-hb', 'gform'); }, P('devices'));
  await bild('geraete', P('devices'), { maxHoehe: 412 });   // endet vor den QR-Codes: die gehören nicht in ein Handbuch
  await s.geheZu('backup');
  await bild('sicherung', P('backup'));
  await s.geheZu('dashboard');

  const fehler = s.fehler.slice();
  await s.ende();

  // ---------- Anmeldefenster (eigener Start ohne „angemeldet bleiben“) ----------
  if (!nur || nur.has('entsperren')) {
    const t = await starte({ entsperrt: false });
    await t.seite.waitForSelector('#authDialog[open]'); await t.warte(2000);
    const b = await t.seite.locator('#authDialog').boundingBox();
    const clip = { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 };
    await t.seite.screenshot({ path: path.join(ZIEL, 'entsperren.png'), clip, animations: 'disabled' });
    fertig.push({ name: 'entsperren', breite: Math.round(clip.width), hoehe: Math.round(clip.height) });
    await t.ende();
  }

  // ---------- Bilder verkleinern (weniger Farben, gleiche Schärfe) ----------
  const { spawnSync } = require('child_process');
  const v = spawnSync('python3', [path.join(__dirname, 'bilder-verkleinern.py'), ZIEL], { stdio: 'inherit' });
  if (v.status !== 0) console.log('Hinweis: Verkleinern übersprungen (python3 mit Pillow fehlt) – die Bilder bleiben groß.');

  fs.writeFileSync(path.join(ZIEL, 'bilder.json'), JSON.stringify(fertig, null, 1) + '\n');
  console.log(`${fertig.length} Bilder in ${ZIEL}`);
  if (fehler.length) console.log('Fehler im Programm:', fehler.slice(0, 5));
})().catch((e) => { console.error('ABBRUCH:', e.message); process.exit(1); });
