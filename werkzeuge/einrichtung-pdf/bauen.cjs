#!/usr/bin/env node
'use strict';
// Baut KC_Einrichtung_Schritt_fuer_Schritt.pdf (Wurzel des Repos) aus EINRICHTUNG_SCHRITT_FUER_SCHRITT.md.
// Aufruf:  node werkzeuge/einrichtung-pdf/bauen.cjs            (schreibt das PDF)
//          node werkzeuge/einrichtung-pdf/bauen.cjs --html X   (schreibt nur das HTML nach X, ohne Browser)
// Kein Netz: Der Browser lädt nur file:-Adressen. Keine Zusatzpakete: Der kleine Markdown-Umsetzer unten
// kennt genau das, was die Anleitung benutzt (Überschriften, Absätze, Listen, Tabellen, Code-Block, fett, `code`).
const fs = require('fs'), path = require('path'), os = require('os');
const WURZEL = path.join(__dirname, '..', '..');
const QUELLE = path.join(WURZEL, 'EINRICHTUNG_SCHRITT_FUER_SCHRITT.md');
const ZIEL = path.join(WURZEL, 'KC_Einrichtung_Schritt_fuer_Schritt.pdf');
const KOPF = 'KC MarktKasse – Einrichtung';

// ---------- Markdown lesen ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function zeile(text) {   // fett, `code`, Internet-Adressen
  const codes = [];
  let s = String(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(>])(https?:\/\/[^\s<)]+)/g, '$1<span class="adresse">$2</span>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}
const LISTE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const einzug = (z) => z.match(/^\s*/)[0].length;
const zellen = (z) => z.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function bloecke(zeilen) {
  const aus = [];
  for (let i = 0; i < zeilen.length;) {
    const z = zeilen[i];
    if (!z.trim()) { i++; continue; }
    if (/^```/.test(z.trim())) {
      const code = []; i++;
      while (i < zeilen.length && !/^```/.test(zeilen[i].trim())) code.push(zeilen[i++]);
      i++; aus.push({ art: 'code', text: code.join('\n') }); continue;
    }
    if (/^---+\s*$/.test(z)) { i++; continue; }   // Trennlinien: die Abschnitts-Balken trennen schon
    const h = z.match(/^(#{1,3})\s+(.*)$/);
    if (h) { aus.push({ art: 'h' + h[1].length, text: h[2].trim() }); i++; continue; }
    if (/^\s*\|/.test(z)) {
      const roh = [];
      while (i < zeilen.length && /^\s*\|/.test(zeilen[i])) roh.push(zellen(zeilen[i++]));
      aus.push({ art: 'tabelle', kopf: roh[0], zeilen: roh.slice(1).filter((r) => !r.every((c) => /^:?-+:?$/.test(c))) });
      continue;
    }
    const l = z.match(LISTE);
    if (l) {
      const tiefe = l[1].length, geordnet = /\d/.test(l[2]), punkte = [];
      while (i < zeilen.length) {
        const m = zeilen[i].match(LISTE);
        if (!m || m[1].length !== tiefe || /\d/.test(m[2]) !== geordnet) break;
        const innen = [m[3]], ab = tiefe + m[2].length + 1; i++;
        while (i < zeilen.length && zeilen[i].trim() && einzug(zeilen[i]) > tiefe) innen.push(zeilen[i++].slice(Math.min(ab, einzug(zeilen[i - 1]))));
        punkte.push(bloecke(innen));
      }
      aus.push({ art: geordnet ? 'ol' : 'ul', punkte }); continue;
    }
    const text = [];
    while (i < zeilen.length && zeilen[i].trim() && !/^(#{1,3}\s|```|\s*\||---+\s*$)/.test(zeilen[i]) && !(text.length && LISTE.test(zeilen[i]))) text.push(zeilen[i++].trim());
    aus.push({ art: 'p', text: text.join(' ') });
  }
  return aus;
}

// ---------- HTML bauen ----------
const KASTEN = '<span class="kasten"></span>';
function html(b) {
  if (b.art === 'p') return `<p>${zeile(b.text)}</p>`;
  if (b.art === 'code') return `<pre>${esc(b.text)}</pre>`;
  if (b.art === 'ul' || b.art === 'ol') return `<${b.art}>${b.punkte.map((p) => `<li>${punkt(p)}</li>`).join('')}</${b.art}>`;
  if (b.art === 'tabelle') return tabelle(b);
  return '';
}
// Ein Listenpunkt: der erste Absatz ohne <p>, damit die Zeile neben der Nummer steht.
const punkt = (bl) => bl.map((x, n) => (n === 0 && x.art === 'p' ? zeile(x.text) : html(x))).join('');
function tabelle(t) {
  const haken = t.kopf.findIndex((c) => c === '✔');   // Abhak-Spalte wandert nach rechts
  const folge = t.kopf.map((_, n) => n).filter((n) => n !== haken);
  const kopf = folge.map((n) => `<th>${zeile(t.kopf[n])}</th>`).join('') + (haken >= 0 ? '<th class="haken">✓</th>' : '');
  const rumpf = t.zeilen.map((r) => `<tr>${folge.map((n, k) => `<td${k === 0 ? ' class="erste"' : ''}>${zeile(r[n] || '')}</td>`).join('')}${haken >= 0 ? `<td class="haken">${KASTEN}</td>` : ''}</tr>`).join('');
  return `<table class="${haken >= 0 ? 'liste' : 'hilfe'}"><thead><tr>${kopf}</tr></thead><tbody>${rumpf}</tbody></table>`;
}
// Schritte eines Abschnitts als Abhak-Tabelle: Nr · Schritt · So geht's · Kästchen
function schritte(liste) {
  const mitTitel = liste.some((s) => s.titel);
  const zeilen = liste.map((s) => `<tr${/wichtig/i.test(s.titel || '') ? ' class="wichtig"' : ''}><td class="nr">${esc(s.nr)}</td>`
    + (mitTitel ? `<td class="erste">${zeile(s.titel || '')}</td>` : '') + `<td class="tun">${s.inhalt}</td><td class="haken">${KASTEN}</td></tr>`).join('');
  return `<table class="liste schritte${mitTitel ? ' titel' : ''}"><thead><tr><th>Nr</th>${mitTitel ? '<th>Schritt</th>' : ''}<th>So geht's</th><th class="haken">✓</th></tr></thead><tbody>${zeilen}</tbody></table>`;
}
function abschnitt(titel, inhalt) {
  const m = titel.match(/^([A-Z])\.\s+(.*?)(?:\s*\((ca\.[^)]*)\))?$/);
  if (!m) return `<section class="karte"><h2>${zeile(titel)}</h2>${inhalt.map(html).join('')}</section>`;   // z. B. „So hängt alles zusammen“
  const [, buchstabe, name, dauer] = m;
  let aus = `<h2 class="balken"><span>${esc(buchstabe)} · ${zeile(name)}</span>${dauer ? `<small>${esc(dauer.replace('Minuten', 'Min.'))}</small>` : ''}</h2>`;
  let lauf = null;   // gesammelte Schritte (### …), bis freier Text oder das Ende kommt
  const leeren = () => { if (lauf) { aus += schritte(lauf); lauf = null; } };
  for (let i = 0; i < inhalt.length; i++) {
    const b = inhalt[i];
    if (b.art === 'h3') {
      const t = b.text.match(/^([A-Z]\d+)\.\s+(.*)$/) || [null, '', b.text], teile = [];
      while (i + 1 < inhalt.length && inhalt[i + 1].art !== 'h3') teile.push(inhalt[++i]);
      (lauf = lauf || []).push({ nr: t[1], titel: t[2], inhalt: teile.map(html).join('') });
    } else if (b.art === 'ol' && !inhalt.some((x) => x.art === 'h3')) {   // Abschnitt ohne ### : die Nummern sind die Schritte
      leeren(); aus += schritte(b.punkte.map((p, n) => ({ nr: buchstabe + (n + 1), inhalt: punkt(p) })));
    } else { leeren(); aus += html(b); }
  }
  leeren();
  return `<section>${aus}</section>`;
}
function seite(md) {
  const alle = bloecke(md.replace(/\r\n?/g, '\n').split('\n'));
  const titel = (alle.find((b) => b.art === 'h1') || { text: KOPF }).text.replace(':', ' –');
  const vor = [], teile = []; let akt = null;
  for (const b of alle) {
    if (b.art === 'h1') continue;
    if (b.art === 'h2') { akt = { titel: b.text, inhalt: [] }; teile.push(akt); } else (akt ? akt.inhalt : vor).push(b);
  }
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(KOPF)}</title><style>${STIL}</style></head><body>
<h1>🎄 ${zeile(titel)}</h1><div class="vorspann">${vor.map(html).join('')}</div>
${teile.map((t) => abschnitt(t.titel, t.inhalt)).join('\n')}
</body></html>`;
}
const STIL = `
@page{size:A4;margin:11mm 12mm 17mm}
*{box-sizing:border-box}
body{margin:0;font:10pt/1.42 "DejaVu Sans",Arial,sans-serif;color:#1c2321;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:19pt;line-height:1.2;margin:0 0 5pt;color:#0f3d2e}
.vorspann{color:#555;font-size:9pt;margin-bottom:10pt}.vorspann p{margin:0}
p{margin:0 0 4pt}p:last-child{margin-bottom:0}
strong{font-weight:700}
code{font:8.8pt "DejaVu Sans Mono",monospace;background:#eef1f4;border-radius:3px;padding:.5pt 3pt;overflow-wrap:anywhere}
.adresse{overflow-wrap:anywhere}
pre{font:7.6pt/1.35 "DejaVu Sans Mono",monospace;background:#f3f6f5;border-radius:5px;padding:7pt 9pt;margin:5pt 0 7pt;white-space:pre;overflow:hidden}
ul,ol{margin:3pt 0 3pt;padding-left:16pt}li{margin:1.5pt 0}li>ul,li>ol{margin:2pt 0}
section{margin:0 0 11pt}
.karte{border:1.2pt solid #0f3d2e;border-radius:7px;padding:8pt 10pt;break-inside:avoid}
.karte h2{font-size:10.5pt;margin:0 0 3pt}
h2.balken{display:flex;justify-content:space-between;align-items:baseline;gap:10pt;background:#0f3d2e;color:#fff;font-size:12.5pt;margin:0 0 6pt;padding:6pt 10pt;border-radius:6px;break-after:avoid}
h2.balken small{font-size:9pt;font-weight:400;white-space:nowrap}
table{width:100%;border-collapse:collapse;margin:0 0 6pt}
th{background:#e6eeea;text-align:left;font-size:8.6pt;padding:5pt 6pt;border-bottom:1.5pt solid #0f3d2e}
td{vertical-align:top;padding:6pt 6pt;border-bottom:.8pt solid #d7dcda}
tr{break-inside:avoid}thead{display:table-header-group}
table{table-layout:fixed}td{overflow-wrap:break-word}
td.erste{font-weight:700}th:first-child{width:27%}.hilfe th:first-child{width:31%}
.schritte th:first-child{width:26pt}.schritte.titel th:nth-child(2){width:22%}
td.nr{font-weight:700;color:#0f3d2e;white-space:nowrap}
.haken,th.haken{width:22pt;text-align:center}th.haken{font-size:12pt;padding:1pt 0}
.kasten{display:inline-block;width:10pt;height:10pt;border:1pt solid #8d9693;border-radius:1.5px;background:#fff;margin-top:1.5pt}
tr.wichtig td{background:#fff3d6}tr.wichtig td.erste{color:#8a4b00}
section>p,section>ul,section>ol{margin-left:4pt}
`;

// ---------- PDF drucken ----------
async function bauen() {
  const inhalt = seite(fs.readFileSync(QUELLE, 'utf8'));
  const nurHtml = process.argv.indexOf('--html');
  if (nurHtml > 0) { fs.writeFileSync(process.argv[nurHtml + 1], inhalt); console.log('HTML geschrieben:', process.argv[nurHtml + 1]); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-einrichtung-')), datei = path.join(tmp, 'einrichtung.html');
  fs.writeFileSync(datei, inhalt);
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 794, height: 1123 } });
    await p.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
    await p.goto('file://' + datei); await p.waitForTimeout(300);
    const zuBreit = await p.evaluate(() => [...document.querySelectorAll('pre,table')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
    if (zuBreit) console.warn(`Achtung: ${zuBreit} Kasten/Tabelle(n) breiter als die Seite – Text wird abgeschnitten.`);
    const fuss = `<div style="width:100%;text-align:center;font:7.5pt 'DejaVu Sans',Arial,sans-serif;color:#444">${esc(KOPF.replace(' – ', ' · '))} · Seite <span class="pageNumber"></span>/<span class="totalPages"></span></div>`;
    await p.pdf({ path: ZIEL, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: fuss });
    console.log('PDF geschrieben:', path.relative(WURZEL, ZIEL), `(${fs.statSync(ZIEL).size} Bytes)`);
  } finally { await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (require.main === module) bauen().catch((e) => { console.error(e); process.exit(1); });
module.exports = { bloecke, seite, zeile };
