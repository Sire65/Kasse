#!/usr/bin/env node
'use strict';
// Baut Kurzanleitung_Bilderrechner_V5.pdf aus inhalt.cjs und den Bildern von fotos.cjs (Ordner bilder/).
// Aufruf:  node werkzeuge/kurzanleitung-bilderrechner/bauen.cjs
// Zwei Durchgänge: Der erste ermittelt, auf welcher Seite jeder Teil beginnt (pdftotext), der zweite trägt
// die Seitenzahlen ins Inhaltsverzeichnis und in die Verweise („Seite …“) ein.
// Kein Netz: Der Browser lädt nur file:- und data:-Adressen (browser.cjs).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { browser, sperreNetz, WURZEL } = require('./browser.cjs');
const { VERSION, GUT_ZU_WISSEN, TEILE } = require('./inhalt.cjs');

const HIER = __dirname, BILDER = path.join(HIER, 'bilder');
const ZIEL = path.join(HIER, `Kurzanleitung_Bilderrechner_V${VERSION.anleitung}.pdf`);
const HTML = path.join(HIER, 'bilder', 'anleitung.html');
const MARKEN = JSON.parse(fs.readFileSync(path.join(BILDER, 'marken.json'), 'utf8'));
const STAND = JSON.parse(fs.readFileSync(path.join(BILDER, 'stand.json'), 'utf8')).stand;
const MUETZE = fs.readFileSync(path.join(WURZEL, 'pos', 'assets', 'kc-kochmuetze-schwarz.webp')).toString('base64');
const TITELZEILE = `Anleitung Version ${VERSION.anleitung} · Bilderrechner ${STAND} · Stand ${VERSION.stand}`;

const fehler = [];
const bild = (n) => { const p = path.join(BILDER, n + '.jpg'); if (!fs.existsSync(p)) fehler.push('Bild fehlt: ' + n); return 'file://' + p; };
const NEU = '<span class="neu">NEU</span>';
let SEITEN = {};
// «…» → fett (Programmbeschriftung), [NEU] → Abzeichen, <a data-teil> → Seitenzahl
const text = (t) => String(t)
  .replace(/«([^»]+)»/g, '<b class="k">$1</b>')
  .replace(/\s*\[NEU\]/g, ' ' + NEU)
  .replace(/<a data-teil="([^"]+)"><\/a>/g, (_, id) => { if (!TEILE.some((t) => t.id === id)) fehler.push('Verweis auf unbekannten Teil: ' + id); return `<span class="vw">${SEITEN[id] || '?'}</span>`; });

// Größe eines JPEG aus dem SOF-Block lesen (ohne Zusatzpaket)
function jpgGroesse(n) {
  const d = fs.readFileSync(path.join(BILDER, n + '.jpg'));
  for (let i = 2; i < d.length;) {
    const m = d[i + 1], l = d.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return { h: d.readUInt16BE(i + 5), w: d.readUInt16BE(i + 7) };
    i += 2 + l;
  }
  return { w: 4, h: 3 };
}
// Schrittbilder: höchstens 88 mm breit und 56 mm hoch
const schrittBreite = (n) => { const g = jpgGroesse(n); return Math.min(88, Math.round((56 * g.w) / g.h)); };
function mitMarken(name, breite) {
  const m = MARKEN[name] || [];
  return `<div class="foto" style="width:${breite}mm"><img src="${bild(name)}">${m.map((r, i) => (r ? `<span class="nr" style="left:${r.x}%;top:${r.y}%">${i + 1}</span>` : '')).join('')}</div>`;
}
function legende(l, spalten = 1) {
  return `<ol class="leg sp${spalten}">${l.map(([t, x], i) => `<li><span class="nrk">${i + 1}</span><div><b>${text(t)}</b> – ${text(x)}</div></li>`).join('')}</ol>`;
}
function block(b, teil) {
  if (b.art === 'text') return `<p class="txt">${text(b.text)}</p>`;
  if (b.art === 'hinweis') return `<div class="hinweis">${text(b.text)}</div>`;
  if (b.art === 'zeilen') return `${b.titel ? `<h3>${text(b.titel)}</h3>` : ''}<table class="zeilen">${b.zeilen.map(([t, x]) => `<tr><td class="zt">${text(t)}</td><td>${text(x)}</td></tr>`).join('')}</table>`;
  if (b.art === 'schritte') {
    return `<table class="schritte">${b.liste.map((s, i) => `<tr><td class="sn"><span>${i + 1}</span></td><td class="sb">${mitMarken(s.bild, schrittBreite(s.bild))}</td><td><div class="st">${text(s.titel)}</div>${text(s.text)}</td></tr>`).join('')}</table>`;
  }
  if (b.art === 'bild') {
    const anzahl = (MARKEN[b.bild] || []).length;
    if (b.legende.length !== anzahl) fehler.push(`${teil.id}/${b.bild}: ${anzahl} Marken im Bild, aber ${b.legende.length} Punkte in der Legende`);
    const breit = b.breite >= 150;
    const leg = b.legende.length ? legende(b.legende, breit ? (b.spalten || 2) : 1) : '';
    const zusatz = b.text ? `<p class="txt">${text(b.text)}</p>` : '';
    const vor = b.vor ? `<p class="txt">${text(b.vor)}</p>` : '';
    return breit ? `<div class="bb">${vor}${mitMarken(b.bild, b.breite)}${leg}${zusatz}</div>`
      : `<div class="bn">${mitMarken(b.bild, b.breite)}<div class="rechts">${leg}${zusatz}</div></div>`;
  }
  fehler.push('unbekannter Block: ' + b.art); return '';
}

function html() {
  const inhalt = TEILE.map((t) => `<div><span class="it">${text(t.titel)}${t.neu ? ' ' + NEU : ''}</span><span class="pkt"></span><span class="sz">${SEITEN[t.id] || ''}</span></div>`).join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 22mm 15mm 16mm 15mm; }
* { box-sizing: border-box; }
body { font-family: "Liberation Sans", "DejaVu Sans", Arial, sans-serif, "Noto Color Emoji"; font-size: 11pt; color: #222; margin: 0; line-height: 1.35; }
:root { --blau: #1f3a5f; --gruen: #2e7d32; --linie: #d9d9d9; }
b.k { color: #0d2f57; }
.titel { text-align: center; padding-top: 2mm; } .titel img { width: 18mm; }
.titel h1 { font-size: 28pt; color: var(--blau); font-weight: 400; margin: 3mm 0 1mm; } .titel h2 { font-size: 17pt; color: #444; margin: 0 0 3mm; font-weight: 700; }
.titel .klein { color: #555; font-size: 10pt; }
h2.ih { color: var(--gruen); font-size: 14pt; margin: 6mm 0 1mm; }
.inhalt div { display: flex; align-items: baseline; margin: 0.9mm 0 0.9mm 6mm; } .inhalt .pkt { flex: 1; border-bottom: 1px dotted #aaa; margin: 0 2mm; } .inhalt .sz { min-width: 7mm; text-align: right; }
.gut { margin-top: 5mm; border-left: 5px solid var(--gruen); background: #e8f5e9; padding: 3mm 5mm; font-size: 10pt; } .gut p { margin: 0 0 2mm; }
.neu { background: var(--gruen); color: #fff; font-size: 7pt; font-weight: 700; padding: 1px 4px; border-radius: 2px; vertical-align: middle; letter-spacing: .03em; white-space: nowrap; }
.teil { break-before: page; } .teil-weiter { margin-top: 7mm; }
h1.t { color: var(--blau); font-weight: 400; font-size: 21pt; margin: 0; } h1.t .neu { font-size: 9pt; } .unter { font-style: italic; color: #555; margin: 0.5mm 0 4mm; }
h3 { color: var(--gruen); font-size: 13pt; font-weight: 400; margin: 3mm 0 1mm; break-after: avoid; }
.foto { position: relative; flex: none; } .foto img { width: 100%; display: block; border: 1px solid #aaa; border-radius: 2mm; }
.nr { position: absolute; transform: translate(-50%, -50%); background: #c62828; color: #fff; font-weight: 700; font-size: 9pt; min-width: 5.4mm; height: 5.4mm; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center; padding: 0 1px; box-shadow: 0 0 0 1.4px #fff, 0 0 3px 1px rgba(0,0,0,.5); }
.nrk { background: #c62828; color: #fff; font-weight: 700; font-size: 9pt; min-width: 5.4mm; height: 5.4mm; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; }
ol.leg { list-style: none; padding: 0; margin: 2mm 0 0; } ol.leg li { display: flex; gap: 2mm; align-items: flex-start; border-bottom: 1px solid var(--linie); padding: 1.3mm 0; font-size: 10pt; break-inside: avoid; }
ol.leg li b { color: var(--blau); } ol.leg.sp2 { columns: 2; column-gap: 7mm; }
.bb { margin-bottom: 3mm; padding-top: 3mm; break-inside: avoid; } .bn { display: flex; gap: 6mm; align-items: flex-start; margin-bottom: 4mm; padding-top: 3mm; break-inside: avoid; } .bn .rechts { flex: 1; } .bn ol.leg { margin-top: 0; }
p.txt { margin: 2.5mm 0; }
.hinweis { border-left: 5px solid #f9a825; background: #fff8e1; padding: 2.5mm 4mm; margin: 3mm 0; font-size: 10.5pt; break-inside: avoid; }
table.schritte { border-collapse: collapse; width: 100%; } table.schritte tr { break-inside: avoid; } table.schritte td { border-bottom: 1px solid var(--linie); padding: 3mm 2mm; vertical-align: top; }
td.sn span { background: var(--gruen); color: #fff; font-weight: 700; font-size: 15pt; width: 9mm; height: 9mm; display: inline-flex; align-items: center; justify-content: center; }
td.sn { width: 12mm; } td.sb { width: 92mm; } .st { color: var(--blau); font-weight: 700; font-size: 12pt; margin-bottom: 1.5mm; }
table.zeilen { border-collapse: collapse; width: 100%; margin-bottom: 2mm; } table.zeilen tr { break-inside: avoid; } table.zeilen td { border-bottom: 1px solid var(--linie); padding: 2mm 2mm; vertical-align: top; }
td.zt { width: 58mm; color: var(--blau); font-weight: 700; }
.vw { font-weight: 700; }
</style></head><body>
<section class="titel"><img src="data:image/webp;base64,${MUETZE}"><h1>Köcheclub Werne</h1><h2>Bilderrechner — Kurzanleitung</h2><div class="klein">${TITELZEILE}</div></section>
<h2 class="ih">Inhalt</h2><div class="inhalt">${inhalt}</div>
<div class="gut">${GUT_ZU_WISSEN.map((x) => `<p>${text(x)}</p>`).join('')}</div>
${TEILE.map((t) => `<section class="${t.weiter ? 'teil-weiter' : 'teil'}" id="${t.id}"><h1 class="t">${text(t.titel)}${t.neu ? ' ' + NEU : ''}</h1><p class="unter">${text(t.unter)}</p>${t.bloecke.map((b) => block(b, t)).join('')}</section>`).join('\n')}
</body></html>`;
}

async function pdf(seite) {
  fs.writeFileSync(HTML, html());
  await seite.goto('file://' + HTML); await seite.waitForTimeout(800);
  try {
  await seite.pdf({ path: ZIEL, format: 'A4', printBackground: true, displayHeaderFooter: true, preferCSSPageSize: true,
    headerTemplate: `<div style="width:100%;margin:0 15mm;font-family:'Liberation Sans',Arial,sans-serif;font-size:9px;display:flex;align-items:flex-end;justify-content:space-between;border-bottom:1.6px solid #1f3a5f;padding-bottom:4px"><span style="display:flex;align-items:center;gap:7px;color:#1f3a5f;font-weight:700;font-size:11px"><img src="data:image/webp;base64,${MUETZE}" style="height:17px">Köcheclub Werne</span><span style="color:#555">Bilderrechner · Kurzanleitung · Version ${VERSION.anleitung}</span></div>`,
    footerTemplate: `<div style="width:100%;text-align:center;font-family:'Liberation Sans',Arial,sans-serif;font-size:9px;color:#666">Seite <span class="pageNumber"></span> von <span class="totalPages"></span></div>` });
  } finally { fs.rmSync(HTML, { force: true }); } // Zwischendatei weg: Verweis-Tests (konsolidierung, tv-designer) prüfen jede .html im Ordner
}

function seitenErmitteln() {
  const roh = execFileSync('pdftotext', ['-layout', ZIEL, '-'], { encoding: 'utf8' }).split('\f');
  const neu = {};
  const flach = (s) => s.replace(/<[^>]+>/g, '').replace(/«|»|\[NEU\]/g, '').replace(/\s+/g, ' ').trim();
  for (const t of TEILE) {
    const such = flach(t.titel);
    const i = roh.findIndex((s, n) => n > 0 && s.split('\n').filter((z) => z.trim()).slice(0, t.weiter ? 999 : 4).join(' ').replace(/\s+/g, ' ').includes(such));
    if (i < 0) fehler.push('Teil nicht im PDF gefunden: ' + t.titel); else neu[t.id] = i + 1;
  }
  return neu;
}

(async () => {
  const b = await browser();
  const seite = await (await b.newContext()).newPage();
  await sperreNetz(seite);
  await pdf(seite);                 // 1. Durchgang
  SEITEN = seitenErmitteln();
  await pdf(seite);                 // 2. Durchgang mit Seitenzahlen
  const kontrolle = seitenErmitteln();
  if (JSON.stringify(kontrolle) !== JSON.stringify(SEITEN)) fehler.push('Seitenzahlen haben sich im 2. Durchgang verschoben');
  await b.close();
  const groesse = fs.statSync(ZIEL).size;
  const seiten = execFileSync('pdfinfo', [ZIEL], { encoding: 'utf8' }).match(/Pages:\s+(\d+)/)[1];
  console.log(`${path.basename(ZIEL)}: ${seiten} Seiten, ${(groesse / 1048576).toFixed(1)} MB`);
  console.log(TITELZEILE);
  console.log('Teile: ' + TEILE.map((t) => `${t.id} S.${SEITEN[t.id]}`).join(', '));
  if (groesse > 10 * 1048576) fehler.push('PDF größer als 10 MB');
  if (fehler.length) { console.log('PROBLEME:\n  ' + [...new Set(fehler)].join('\n  ')); process.exitCode = 1; }
})();
