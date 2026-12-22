#!/usr/bin/env node
'use strict';
// Baut das PC-Manager-Handbuch: docs/pc-manager-handbuch/inhalt.html (+ stil.css, bilder/) -> KC_PC-Manager_Handbuch_V1.pdf
// Aufruf (aus dem Repository):
//   node docs/pc-manager-handbuch/bauen.cjs                       PDF bauen (mit Prüfschritt)
//   node docs/pc-manager-handbuch/bauen.cjs --vorschau ORDNER     zusätzlich jede Seite als kleines PNG nach ORDNER
//   node docs/pc-manager-handbuch/bauen.cjs --nur-pruefen         nur den Prüfschritt
// Vorher (nur wenn sich das Programm geändert hat): node docs/pc-manager-handbuch/fotos.cjs
// Kein Netz: Der Browser lädt nur file:- und data:-Adressen. Seitenzahlen liest pdf.js (pc-manager/vendor/pdfjs) aus dem fertigen PDF.

// ======================================================================================================
// Namen der Programm-Bereiche, so wie sie im Programm beschriftet sind. Ändert sich eine Beschriftung im
// Programm, nur hier umstellen und neu bauen – das Handbuch übernimmt sie überall (Text, Bildunterschriften,
// Stichwortverzeichnis). Der Prüfschritt meldet, wenn ein Name nicht (mehr) im Programm steht.
const NAME_VERWALTUNG = 'Verwaltung';        // Knopf + Überschrift, pc-manager/kc-admin-center.js
const NAME_HAUPTROLLE = 'Hauptverwalter';    // Seite „…-Zugang“, pc-manager/index.html (Notfallzugang)
// ======================================================================================================
const STAND = '22.12.2026';
const HANDBUCH_VERSION = 'Version 1.1';

const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const HIER = __dirname, WURZEL = path.join(HIER, '..', '..');
const QUELLE = path.join(HIER, 'inhalt.html');
const ZIEL = path.join(HIER, 'KC_PC-Manager_Handbuch_V1.pdf');
const PDFJS = path.join(WURZEL, 'pc-manager', 'vendor', 'pdfjs');
const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? (process.argv[i + 1] || true) : null; };

// Diese Wörter dürfen im Handbuch nicht vorkommen (Wunsch Betreiber). Bildschirmfotos prüft das nicht.
const VERBOTEN = [/admin/i];

// ---------- Programmstand aus den Fotos ----------
function programmStand() {
  const datei = path.join(HIER, 'bilder', 'programm.json');
  if (!fs.existsSync(datei)) throw new Error('bilder/programm.json fehlt – zuerst fotos.cjs laufen lassen.');
  const p = JSON.parse(fs.readFileSync(datei, 'utf8'));
  const zeile = String(p.versionszeile || '').trim();                  // „KC MarktKasse · V0.31.3.6 · Stand r116 · 17.12.2026 · Prüfhinweise“
  const teile = zeile.split('·').map((t) => t.trim()).filter(Boolean);
  const version = teile.filter((t) => /^V\d/.test(t) || /^Stand\s+r\d+/.test(t)).join(' · ');
  if (!version) throw new Error('Versionsanzeige in programm.json nicht lesbar: ' + zeile);
  const zeileKurz = teile.filter((t) => t !== 'Prüfhinweise').join(' · ');
  return { version, zeile: zeileKurz, standnummer: (zeile.match(/Stand\s+(r\d+)/) || [])[1] || '?' };
}

// ---------- Prüfschritt: jede zitierte Beschriftung muss wörtlich im Programm stehen ----------
const ORDNER = ['pc-manager', 'shared', 'pos', 'starter', 'markt-kasse-suite/backend-source', 'cores'];
const AUSLASSEN = /[\\/](vendor|node_modules|daten|vorfuehrung|tv-designer[\\/]assets)[\\/]|\.min\.js$/;
function quelltext() {
  const teile = [];
  const lauf = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (AUSLASSEN.test(p + (e.isDirectory() ? path.sep : ''))) continue;
      if (e.isDirectory()) lauf(p);
      else if (/\.(js|cjs|mjs|html|cmd|ps1)$/.test(e.name) && fs.statSync(p).size < 3e6) teile.push(fs.readFileSync(p, 'utf8'));
    }
  };
  ORDNER.forEach((o) => { const d = path.join(WURZEL, o); if (fs.existsSync(d)) lauf(d); });
  return norm(teile.join('\n').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\\u2026/g, '…').replace(/\\n/g, ' '));
}
function norm(t) { return String(t).replace(/[\s\u00a0]+/g, ' ').trim(); }

async function pruefen(seite) {
  const zitate = await seite.evaluate(() => [...new Set([...document.querySelectorAll('b.ui')].map((b) => b.textContent))]);
  const code = quelltext();
  const fehlt = zitate.filter((z) => !code.includes(norm(z)));
  const text = await seite.evaluate(() => document.body.innerText + ' ' + document.title);
  const verboten = VERBOTEN.filter((r) => r.test(text)).map(String);
  console.log(`Prüfschritt: ${zitate.length} zitierte Beschriftungen, ${zitate.length - fehlt.length} im Programm gefunden.`);
  if (fehlt.length) console.log('  NICHT im Programm gefunden:\n   - ' + fehlt.join('\n   - '));
  if (verboten.length) console.log('  Verbotenes Wort im Text: ' + verboten.join(', '));
  return { zitate, fehlt, verboten };
}

// ---------- Seitenzahlen aus dem PDF lesen (pdf.js im Browser, offline) ----------
async function seitenTexte(browser, pdfDatei) {
  const p = await browser.newPage();
  await p.route('**/*', (r) => (/^(file:|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort()));
  await p.goto('file://' + path.join(PDFJS, 'README.txt'));
  await p.setContent(`<script src="file://${path.join(PDFJS, 'pdf.min.js')}"></script><script src="file://${path.join(PDFJS, 'pdf.worker.min.js')}"></script>`);
  const b64 = fs.readFileSync(pdfDatei).toString('base64');
  const texte = await p.evaluate(async (b64) => {
    const lib = window.pdfjsLib;
    const daten = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const doc = await lib.getDocument({ data: daten }).promise;
    const aus = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      aus.push(tc.items.map((x) => x.str).join(''));
    }
    return aus;
  }, b64);
  await p.close();
  return texte;
}
async function vorschau(browser, pdfDatei, ordner) {
  fs.mkdirSync(ordner, { recursive: true });
  const p = await browser.newPage();
  await p.route('**/*', (r) => (/^(file:|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort()));
  await p.goto('file://' + path.join(PDFJS, 'README.txt'));
  await p.setContent(`<script src="file://${path.join(PDFJS, 'pdf.min.js')}"></script><script src="file://${path.join(PDFJS, 'pdf.worker.min.js')}"></script>`);
  const bilder = await p.evaluate(async (b64) => {
    const doc = await window.pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
    const aus = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const s = await doc.getPage(i), v = s.getViewport({ scale: 1.1 });
      const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
      await s.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      aus.push(c.toDataURL('image/png'));
    }
    return aus;
  }, fs.readFileSync(pdfDatei).toString('base64'));
  bilder.forEach((d, i) => fs.writeFileSync(path.join(ordner, `seite-${String(i + 1).padStart(2, '0')}.png`), Buffer.from(d.split(',')[1], 'base64')));
  await p.close();
  console.log(`Vorschau: ${bilder.length} Seiten in ${ordner}`);
}

(async () => {
  const stand = programmStand();
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const seite = await browser.newPage({ viewport: { width: 794, height: 1123 } });
  await seite.route('**/*', (r) => (/^(file:|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort()));
  await seite.goto('file://' + QUELLE);

  // Platzhalter einsetzen
  const ersetzen = { NAME_VERWALTUNG, NAME_HAUPTROLLE, VERSION: stand.version, VERSIONSZEILE: stand.zeile, STANDNUMMER: stand.standnummer, STAND };
  await seite.evaluate((ersetzen) => {
    const tausch = (t) => t.replace(/\{\{(\w+)\}\}/g, (g, n) => (n in ersetzen ? ersetzen[n] : g));
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) n.nodeValue = tausch(n.nodeValue);
    document.title = `PC-Manager – Handbuch · Version 1.1 · ${ersetzen.VERSION} · Stand ${ersetzen.STAND}`;
    const rest = document.body.innerText.match(/\{\{\w+\}\}/g);
    if (rest) throw new Error('Platzhalter ohne Wert: ' + rest.join(', '));
  }, ersetzen);
  await seite.evaluate(() => document.fonts.ready);
  await seite.waitForFunction(() => [...document.images].every((i) => i.complete));
  const fehlendeBilder = await seite.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')));
  if (fehlendeBilder.length) throw new Error('Bilder fehlen: ' + fehlendeBilder.join(', '));

  // Prüfschritt
  const pr = await pruefen(seite);
  if (arg('--nur-pruefen')) { await browser.close(); process.exit(pr.fehlt.length || pr.verboten.length ? 1 : 0); }
  if (pr.fehlt.length || pr.verboten.length) { console.error('Abbruch: Prüfschritt nicht bestanden.'); await browser.close(); process.exit(1); }

  // Bild und seine Marken-Legende bleiben auf einer Seite zusammen
  await seite.evaluate(() => document.querySelectorAll('figure + ol.marken').forEach((ol) => {
    const f = ol.previousElementSibling, paar = document.createElement('div');
    paar.className = 'paar'; f.before(paar); paar.append(f, ol);
  }));

  // Verzeichnisse anlegen (Seitenzahlen zunächst leer) und Suchmarken in die Überschriften
  await seite.evaluate(() => {
    const nav = document.getElementById('inhaltsverzeichnis');
    const koepfe = [...document.querySelectorAll('.kapitel h2, .kapitel h3')];
    nav.innerHTML = koepfe.map((h) => {
      const id = h.tagName === 'H2' ? h.closest('section').id : h.id;
      return `<div class="z ${h.tagName.toLowerCase()}"><span>${h.textContent}</span><span class="punkte"></span><span class="sz" data-ziel="${id}">00</span></div>`;
    }).join('');
    // unsichtbare Suchmarke je Überschrift: so findet pdf.js die Seite, ohne das Verzeichnis selbst zu treffen
    koepfe.forEach((h) => {
      const id = h.tagName === 'H2' ? h.closest('section').id : h.id;
      const m = document.createElement('span');
      m.textContent = `§${id}§`; m.style.cssText = 'font-size:1px;color:#fff;letter-spacing:0';
      h.appendChild(m);
    });
    const liste = JSON.parse(document.getElementById('stichworte').textContent);
    const tausch = (t) => t; // Platzhalter sind oben schon ersetzt
    const reihe = Object.keys(liste).sort((a, b) => a.localeCompare(b, 'de'));
    let buchstabe = '', html = '';
    for (const wort of reihe) {
      const b = wort[0].toUpperCase();
      if (b !== buchstabe) { buchstabe = b; html += `<div class="buchstabe">${b}</div>`; }
      html += `<div class="s"><span>${tausch(wort)}</span><span class="punkte"></span><span class="sz" data-ziele="${liste[wort].join(',')}">00</span></div>`;
    }
    document.getElementById('stichwortverzeichnis').innerHTML = html;
  });

  const pdfOptionen = {
    path: ZIEL, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;font:8px Arial,sans-serif;color:#7a6d67;padding:0 14mm;display:flex;justify-content:space-between">`
      + `<span>PC-Manager – Handbuch · ${HANDBUCH_VERSION} · ${stand.version} · Stand ${STAND}</span>`
      + `<span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>`,
  };
  let seitenzahl = {}, runde = 0, stabil = false;
  while (!stabil && runde < 4) {
    runde++;
    await seite.pdf(pdfOptionen);
    const texte = await seitenTexte(browser, ZIEL);
    const neu = {};
    texte.forEach((t, i) => { for (const m of t.matchAll(/§([\w-]+)§/g)) if (!(m[1] in neu)) neu[m[1]] = i + 1; });
    stabil = JSON.stringify(neu) === JSON.stringify(seitenzahl);
    seitenzahl = neu;
    const fehlend = await seite.evaluate((sz) => {
      const fehlt = [];
      document.querySelectorAll('#inhaltsverzeichnis .sz').forEach((e) => { const n = sz[e.dataset.ziel]; if (!n) fehlt.push(e.dataset.ziel); e.textContent = n || '?'; });
      document.querySelectorAll('#stichwortverzeichnis .sz').forEach((e) => {
        const n = [...new Set(e.dataset.ziele.split(',').map((z) => sz[z]).filter(Boolean))].sort((a, b) => a - b);
        if (!n.length) fehlt.push(e.dataset.ziele);
        e.textContent = n.join(', ') || '?';
      });
      return fehlt;
    }, seitenzahl);
    if (fehlend.length) console.log('  Seitenzahl nicht gefunden für:', fehlend.join(', '));
    console.log(`Runde ${runde}: ${texte.length} Seiten${stabil ? ' – Seitenzahlen stabil' : ''}`);
  }
  if (!stabil) { await seite.pdf(pdfOptionen); console.log('Hinweis: Seitenzahlen nach 4 Runden nicht stabil – bitte prüfen.'); }

  const groesse = fs.statSync(ZIEL).size;
  console.log(`Fertig: ${path.relative(WURZEL, ZIEL)} · ${(groesse / 1048576).toFixed(2)} MB`);
  console.log('Kapitel:', Object.entries(seitenzahl).filter(([k]) => /^k\d+$/.test(k)).map(([k, v]) => `${k.slice(1)}→S.${v}`).join('  '));
  if (arg('--vorschau')) await vorschau(browser, ZIEL, path.resolve(String(arg('--vorschau'))));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
