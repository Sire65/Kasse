#!/usr/bin/env node
'use strict';
// Selbstkontrolle der Kurzanleitung Bilderrechner.
// Aufruf:  node werkzeuge/kurzanleitung-bilderrechner/pruefen.cjs
// 1. Jede zitierte Beschriftung «…» aus inhalt.cjs muss im Programmcode der Kasse stehen (pos/, shared/).
//    „…“ in einer Beschriftung steht für einen wechselnden Teil; dann muss jedes Stück einzeln vorkommen.
//    Steht sie nur in anderer Groß-/Kleinschreibung da (Anzeige in Großbuchstaben per Stil), gilt das als Hinweis.
// 2. Das Wort „Admin“ (auch Administrator, Superadmin) darf weder in den Texten noch im PDF vorkommen.
// 3. Das PDF ist da, hat Seiten und ist kleiner als 10 MB.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const HIER = __dirname, WURZEL = path.join(HIER, '..', '..');
const { VERSION, GUT_ZU_WISSEN, TEILE } = require('./inhalt.cjs');
const PDF = path.join(HIER, `Kurzanleitung_Bilderrechner_V${VERSION.anleitung}.pdf`);

let fehler = 0;
const meld = (ok, t) => { console.log(`${ok ? '  OK  ' : 'FEHLER'}  ${t}`); if (!ok) fehler++; };

// ---------- Programmcode einlesen
function dateien(ordner, aus = []) {
  for (const e of fs.readdirSync(ordner, { withFileTypes: true })) {
    const p = path.join(ordner, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'vorfuehrung', 'assets', 'icons', 'images'].includes(e.name)) dateien(p, aus); }
    else if (/\.(js|html|css)$/.test(e.name)) aus.push(p);
  }
  return aus;
}
const quellen = [...dateien(path.join(WURZEL, 'pos')), ...dateien(path.join(WURZEL, 'shared'))];
const code = quellen.map((p) => fs.readFileSync(p, 'utf8')).join('\n')
  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&shy;|\u00ad/g, '').replace(/&amp;/g, '&').replace(/&nbsp;|\u00a0/g, ' ');
const codeKlein = code.toLowerCase();

// ---------- 1. Beschriftungen
const texte = [];
const sammle = (x) => { if (typeof x === 'string') texte.push(x); else if (Array.isArray(x)) x.forEach(sammle); else if (x && typeof x === 'object') Object.values(x).forEach(sammle); };
sammle(GUT_ZU_WISSEN); sammle(TEILE);
const zitate = [...new Set(texte.flatMap((t) => [...t.matchAll(/«([^»]+)»/g)].map((m) => m[1])))];
let hinweise = 0;
const fehlend = [];
for (const z of zitate) {
  const stuecke = z.split('…').map((s) => s.trim()).filter((s) => s.length > 1);
  const genau = stuecke.every((s) => code.includes(s));
  const klein = stuecke.every((s) => codeKlein.includes(s.toLowerCase()));
  if (genau) continue;
  if (klein) { hinweise++; console.log(`  hinweis  «${z}» steht im Code nur in anderer Groß-/Kleinschreibung`); continue; }
  fehlend.push(z);
}
meld(!fehlend.length, `${zitate.length} zitierte Beschriftungen im Programmcode gefunden (${quellen.length} Dateien)` + (fehlend.length ? ` – fehlen: ${fehlend.map((z) => `«${z}»`).join(', ')}` : ''));

// ---------- 2. Kein „Admin“
const roh = fs.readFileSync(path.join(HIER, 'inhalt.cjs'), 'utf8').split('\n').filter((z) => !/^\s*\/\//.test(z)).join('\n');
meld(!/admin/i.test(roh), 'Texte (inhalt.cjs) ohne „Admin“');
if (fs.existsSync(PDF)) {
  const pdfText = execFileSync('pdftotext', ['-layout', PDF, '-'], { encoding: 'utf8' });
  const treffer = pdfText.split('\n').filter((z) => /admin/i.test(z));
  meld(!treffer.length, 'PDF ohne „Admin“' + (treffer.length ? ': ' + treffer.slice(0, 3).join(' | ') : ''));
  // ---------- 3. PDF
  const info = execFileSync('pdfinfo', [PDF], { encoding: 'utf8' });
  const seiten = +info.match(/Pages:\s+(\d+)/)[1], mb = fs.statSync(PDF).size / 1048576;
  meld(seiten > 0 && mb < 10, `PDF: ${seiten} Seiten, ${mb.toFixed(1)} MB`);
  const titel = pdfText.split('\n').find((z) => z.includes('Anleitung Version'));
  meld(!!titel && titel.includes(`Stand ${VERSION.stand}`), 'Titelzeile: ' + (titel || '').trim());
  const fragezeichen = (pdfText.match(/Seite \?\)/g) || []).length;
  meld(!fragezeichen, 'alle Seitenverweise aufgelöst');
} else meld(false, 'PDF fehlt – zuerst bauen.cjs');

console.log(fehler ? `${fehler} Fehler` : `alles in Ordnung${hinweise ? ` (${hinweise} Hinweise)` : ''}`);
process.exitCode = fehler ? 1 : 0;
