// Baut aus inhalt.html, handbuch.css und den Bildern in bilder/ das fertige PDF.
// Aufruf (im Ordner der Kasse):
//   NODE_PATH=/opt/node-tools/node_modules node werkzeuge/handbuch-pc-manager/pdf-bauen.cjs
// Es wird kein Server gebraucht und nichts aus dem Netz geladen.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const HIER = __dirname;
const WURZEL = path.resolve(HIER, '..', '..');
const ZIEL = path.join(HIER, 'Handbuch_PC-Manager_V1.pdf');
const KOPF = 'Köcheclub Werne · PC-Manager · Handbuch · Version 1';
const STAND = 'Stand 18.12.2026';
const VERBOTEN = /admin/i;          // dieses Wort darf im Handbuch nicht vorkommen
const HOECHSTENS = 10 * 1024 * 1024;

(async () => {
  const st = JSON.parse(fs.readFileSync(path.join(WURZEL, 'latest-release-manifest.json'), 'utf8')).stand || {};
  const version = 'V' + String(st.kasseBuild || '').split('-')[0];
  const datum = String(st.datum || '').split('-').reverse().join('.');
  const versionLang = `KC MarktKasse · ${version} · Stand r${st.nummer} · ${datum}`;

  let html = fs.readFileSync(path.join(HIER, 'inhalt.html'), 'utf8')
    .replace(/\{\{VERSION_LANG\}\}/g, versionLang).replace(/\{\{VERSION\}\}/g, version);

  if (VERBOTEN.test(html.replace(/<[^>]+>/g, ' '))) throw new Error('Im Text steht ein verbotenes Wort.');
  const fehlt = [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !fs.existsSync(path.resolve(HIER, s)));
  if (fehlt.length) throw new Error('Bilder fehlen: ' + fehlt.join(', ') + ' – erst bildschirmfotos.cjs laufen lassen.');

  const zwischen = path.join(HIER, '.handbuch-fertig.html');
  fs.writeFileSync(zwischen, html);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    // Nichts aus dem Netz: nur Dateien aus diesem Ordner und dem Programmordner.
    await ctx.route('**/*', (r) => (/^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
    const seite = await ctx.newPage();
    await seite.goto(pathToFileURL(zwischen).href, { waitUntil: 'load' });
    await seite.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    // Überschrift, Einleitung und erstes Bild bleiben auf einer Seite zusammen.
    await seite.evaluate(() => {
      for (const h of [...document.querySelectorAll('section > h2, section > h3')]) {
        const teile = [h]; let n = h.nextElementSibling;
        while (n && teile.length < 4 && !/^H[1-3]$/.test(n.tagName)) { teile.push(n); if (n.tagName === 'FIGURE' || n.classList.contains('paar') || n.classList.contains('navbilder')) break; n = n.nextElementSibling; }
        const letztes = teile[teile.length - 1];
        if (teile.length < 2 || !(letztes.tagName === 'FIGURE' || letztes.classList.contains('paar') || letztes.classList.contains('navbilder'))) teile.length = Math.min(teile.length, 2);
        const d = document.createElement('div'); d.className = 'zusammen';
        h.before(d); teile.forEach((t) => d.append(t));
      }
    });
    const kaputt = await seite.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')));
    if (kaputt.length) throw new Error('Bilder lassen sich nicht laden: ' + kaputt.join(', '));
    const zeile = 'font-family:Carlito,Calibri,Arial,sans-serif;font-size:8pt;color:#5b6878;width:100%;margin:0 15mm;';
    await seite.pdf({
      path: ZIEL, format: 'A4', printBackground: true, preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="${zeile}border-bottom:0.4pt solid #c9d3df;padding-bottom:1.5mm;">${KOPF}</div>`,
      footerTemplate: `<div style="${zeile}display:flex;justify-content:space-between;"><span>${STAND} · PC-Manager ${version}</span><span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>`,
      margin: { top: '19mm', bottom: '17mm', left: '15mm', right: '15mm' },
    });
  } finally {
    await browser.close();
    fs.rmSync(zwischen, { force: true });
  }
  const groesse = fs.statSync(ZIEL).size;
  console.log(`${path.relative(WURZEL, ZIEL)}: ${(groesse / 1024 / 1024).toFixed(2)} MB`);
  if (groesse > HOECHSTENS) throw new Error('Das PDF ist größer als 10 MB.');
})().catch((e) => { console.error('ABBRUCH:', e.message); process.exit(1); });
