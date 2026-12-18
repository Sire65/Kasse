// Kurzanleitung Bilderrechner – Version 5: aus inhalt.cjs und bilder/ das PDF bauen.
// Aufruf (im Wurzelordner des Repos):
//   NODE_PATH=/opt/node-tools/node_modules node werkzeuge/kurzanleitung/bauen.cjs
// Ergebnis: werkzeuge/kurzanleitung/Kurzanleitung_Bilderrechner_V5.pdf (A4 hoch, Kopfzeile, Seitenzahlen).
// Arbeitet ohne Netz: die Seite wird als Datei geladen, alles andere ist gesperrt.
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const I = require('./inhalt.cjs');
const exaktA4 = require('../uebungsliste/a4.cjs');

const HIER = __dirname, BILDER = path.join(HIER, 'bilder');
const ZIEL = path.join(HIER, 'Kurzanleitung_Bilderrechner_V5.pdf');
const MARKEN = JSON.parse(fs.readFileSync(path.join(BILDER, 'marken.json'), 'utf8'));
const b64 = f => 'data:image/png;base64,' + fs.readFileSync(path.join(HIER, '..', 'uebungsliste', f)).toString('base64');
const LOGO = b64('logo.png'), HUT = b64('hut.png');

const benutzt = new Set();
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const t = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const neu = an => (an ? ' <span class="neu">NEU</span>' : '');
function bild(name) {
  if (!MARKEN[name] || !fs.existsSync(path.join(BILDER, name + '.jpg'))) throw new Error('Bild fehlt: ' + name + ' (erst fotos.cjs laufen lassen)');
  benutzt.add(name);
  return { url: 'file://' + path.join(BILDER, name + '.jpg'), b: MARKEN[name].b, h: MARKEN[name].h, marken: MARKEN[name].marken || [] };
}
// Knopf-Ausschnitte: in etwa so groß wie auf dem Tablet, höchstens 50 mm breit und 30 mm hoch
function klein(name) {
  const g = bild(name); const w = Math.min(50, g.b * 0.22, 30 * g.b / g.h);
  return `<img src="${g.url}" style="width:${w.toFixed(1)}mm" alt="">`;
}
function gross(name, breite, maxHoehe) {
  const g = bild(name); let w = breite; if (maxHoehe && w * g.h / g.b > maxHoehe) w = maxHoehe * g.b / g.h;
  const punkte = g.marken.map(([nr, x, y]) => `<span class="marke" style="left:${x}%;top:${y}%">${nr}</span>`).join('');
  return `<span class="rahmen" style="width:${w.toFixed(1)}mm"><img src="${g.url}" alt="">${punkte}</span>`;
}
const textOderListe = x => (Array.isArray(x) ? `<ul>${x.map(e => `<li>${t(e)}</li>`).join('')}</ul>` : `<p>${t(x)}</p>`);

function block(b) {
  const [art, a, c, d, e, f] = b;
  if (art === 'um') return '<div class="um"></div>';
  if (art === 'p') return `<p>${t(a)}</p>`;
  if (art === 'tipp') return `<div class="kasten tipp">${t(a)}</div>`;
  if (art === 'wichtig') return `<div class="kasten wichtig">${t(a)}</div>`;
  if (art === 'liste') return `<ul>${a.map(x => `<li>${t(x)}</li>`).join('')}</ul>`;
  if (art === 'nr') return `<h3 class="nr"><span class="kreis">${a}</span>${t(c)}</h3>`;
  if (art === 'h') return `<h3>${t(a)}${neu(e)}</h3>${c ? `<div class="wie">${t(c)}</div>` : ''}`;
  if (art === 'z') {
    const g = bild(a);
    // breite Streifen (Zeilen, Leisten) kämen links zu klein heraus: Bild oben, Erklärung darunter
    if (g.b / g.h > 4.5 && g.b > 330) return `<div class="zeile breit"><div class="oben"><img src="${g.url}" style="width:${Math.min(125, g.b * 0.27).toFixed(1)}mm" alt=""></div><div class="rechts"><b>${t(c)}</b>${neu(e)}<br>${t(d)}</div></div>`;
    return `<div class="zeile"><div class="links">${klein(a)}</div><div class="rechts"><b>${t(c)}</b>${neu(e)}<br>${t(d)}</div></div>`;
  }
  if (art === 'f') {
    const o = f || {};
    return `<div class="fenster"><div class="links">${gross(a, o.breite || 66, 118)}</div><div class="rechts"><b class="ft">${t(c)}</b>${neu(o.neu)}<div class="wie">${t(d)}</div>${textOderListe(e)}</div></div>`;
  }
  if (art === 'bild') {
    const o = c || {};
    const leg = o.legende ? `<div class="legende">${o.legende.map(([nr, x]) => `<div><span class="kreis">${nr}</span><span>${t(x)}</span></div>`).join('')}</div>` : '';
    return `<figure>${gross(a, o.breite || 150, 150)}${o.unter ? `<figcaption>${t(o.unter)}</figcaption>` : ''}${leg}</figure>`;
  }
  throw new Error('unbekannter Baustein: ' + art);
}

const deckblatt = `<section class="deck">
  <img class="hut" src="${HUT}" alt="">
  <div class="t0">Köcheclub Werne</div>
  <div class="t1">Bilderrechner — Kurzanleitung</div>
  <div class="t3">Anleitung Version ${I.version} · Bilderrechner ${I.programm} · Stand ${I.stand}</div>
  <h3>Inhalt</h3>
  <div class="inhalt">${I.inhalt.map(x => `<div>${t(x)}</div>`).join('')}</div>
  <div class="kasten tipp"><b>Gut zu wissen</b><ul>${I.gutZuWissen.map(x => `<li>${t(x)}</li>`).join('')}</ul></div>
  <p class="beachte"><b>Beachte:</b> ${t(I.beachte)}</p>
</section>`;

const schritte = `<section><h2>${t(I.schritte.titel)}</h2><div class="unter">${t(I.schritte.unter)}</div>
  ${I.schritte.liste.map(([b, titel, text], i) => `<div class="schritt"><span class="gross">${i + 1}</span><div class="sbild">${gross(b, 62, 34)}</div><div><b class="ft">${t(titel)}</b><p>${t(text)}</p></div></div>`).join('')}
</section>`;

const teile = I.teile.map(T => `<section><h2>${T.nr}. ${t(T.titel)}${neu(T.neu)}</h2><div class="unter">${t(T.unter)}</div>${T.bloecke.map(block).join('\n')}</section>`).join('\n');

const CSS = `
@page{size:A4;margin:21mm 15mm 16mm 15mm}
*{box-sizing:border-box}
body{font-family:Carlito,'Liberation Sans',sans-serif;color:#111;font-size:11.5pt;line-height:1.34;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section{break-before:page}section.deck{break-before:auto;text-align:center}
.hut{width:30mm;margin-top:4mm}.t0{color:#173765;font-size:27pt;font-weight:700;margin-top:2mm}.t1{color:#2e7d32;font-size:19pt;font-weight:700;margin-top:1mm}.t3{color:#5b6572;font-size:10.5pt;margin-top:2mm}
.deck h3{text-align:left;margin-top:8mm}.inhalt{text-align:left;margin:0 0 5mm 4mm}.inhalt div{padding:1.1mm 0;border-bottom:.4pt solid #d5dbe3}
.deck .kasten{text-align:left}.beachte{text-align:left;color:#5b6572;font-size:10.5pt}
h2{color:#173765;font-size:21pt;margin:0 0 .5mm}.unter{color:#5b6572;font-size:11.5pt;margin-bottom:4mm}
h3{color:#2e7d32;font-size:14pt;margin:5mm 0 1.5mm;break-after:avoid}h3.nr{display:flex;align-items:center;gap:2.5mm;border-bottom:1pt solid #173765;padding-bottom:1.2mm;color:#173765}
.wie{color:#5b6572;font-size:10pt;font-style:italic;margin:-1mm 0 1.5mm;break-after:avoid}
p{margin:1.5mm 0 2.5mm}ul{margin:1mm 0 2.5mm;padding-left:5.5mm}li{margin-bottom:1mm}
.kreis,.marke{display:inline-flex;align-items:center;justify-content:center;background:#173765;color:#fff;font-weight:700;border-radius:50%;flex:none}
.kreis{width:6.4mm;height:6.4mm;font-size:11pt}
.marke{position:absolute;width:6mm;height:6mm;font-size:10.5pt;transform:translate(-50%,-50%);border:.6pt solid #fff;box-shadow:0 0 2pt rgba(0,0,0,.6)}
.neu{display:inline-block;background:#2e7d32;color:#fff;font-size:8pt;font-weight:700;border-radius:2mm;padding:.2mm 1.6mm;vertical-align:middle;margin-left:1.5mm;letter-spacing:.3pt;font-style:normal}
.zeile,.fenster,.schritt{display:flex;gap:5mm;break-inside:avoid;padding:2mm 0;border-bottom:.4pt solid #e3e7ec}
.zeile{align-items:center}.zeile.breit{display:block}.zeile.breit .oben{margin:0 0 1.5mm}.zeile.breit .oben img{display:block;border:.5pt solid #b9c2cd;border-radius:1mm}.zeile .links{width:52mm;flex:none;text-align:center}.zeile .links img{display:inline-block;vertical-align:middle;border-radius:1mm}
.fenster{align-items:flex-start;padding:3mm 0}.fenster .links{flex:none}.fenster .rechts{flex:1}.ft{font-size:12.5pt;color:#173765}
.fenster .wie{margin-top:0}
.rahmen{position:relative;display:inline-block;line-height:0;border:.5pt solid #b9c2cd;border-radius:1mm;overflow:hidden}.rahmen img{width:100%;display:block}
figure{margin:2mm 0 3mm;text-align:center;break-inside:avoid}figcaption{color:#5b6572;font-size:10pt;margin-top:1mm}
.legende{text-align:left;margin:3mm auto 0;width:150mm}.legende div{display:flex;gap:3mm;align-items:center;padding:.9mm 0}
.kasten{border-radius:2mm;padding:3mm 4mm;margin:3mm 0;break-inside:avoid}.tipp{background:#eaf4ea;border-left:3pt solid #2e7d32}.wichtig{background:#fff4e0;border-left:3pt solid #c77700}
.kasten ul{margin-bottom:0}
.schritt{align-items:center;padding:4mm 0}.gross{flex:none;width:13mm;height:13mm;border-radius:50%;background:#173765;color:#fff;font-size:22pt;font-weight:700;display:flex;align-items:center;justify-content:center}
.sbild{width:64mm;flex:none;text-align:center}
.um{break-after:page}
`;

const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Kurzanleitung Bilderrechner – Version ${I.version}</title><style>${CSS}</style></head><body>${deckblatt}${schritte}${teile}</body></html>`;

// Sicherung: das gesperrte Wort darf im Text nicht vorkommen
const sichtbar = html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/src="[^"]*"/g, '').replace(/<[^>]+>/g, ' ');
const treffer = sichtbar.match(/.{0,30}admin.{0,30}/i);
if (treffer) throw new Error('Gesperrtes Wort im Text: …' + treffer[0] + '…');

(async () => {
  const tmp = path.join(os.tmpdir(), 'kurzanleitung-v5.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => (/^(file|data|blob|about):/.test(r.request().url()) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.goto('file://' + tmp, { waitUntil: 'load' });
  const leer = await p.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).length);
  if (leer) throw new Error(leer + ' Bilder wurden nicht geladen');
  const kopf = `<div style="font-family:Carlito,sans-serif;width:100%;margin:0 15mm;display:flex;align-items:flex-end;border-bottom:1.1pt solid #173765;padding-bottom:3pt;-webkit-print-color-adjust:exact"><img src="${LOGO}" style="width:26pt;margin-right:6pt"><span style="color:#173765;font-size:10.5pt"><b>Köcheclub Werne</b> · Bilderrechner · Kurzanleitung · Version ${I.version}</span></div>`;
  const fuss = `<div style="font-family:Carlito,sans-serif;width:100%;margin:0 15mm;display:flex;justify-content:space-between;color:#5b6572;font-size:9pt"><span>Stand ${I.stand}</span><span>Seite <span class="pageNumber" style="color:#111;font-size:10.5pt"></span> von <span class="totalPages" style="color:#111;font-size:10.5pt"></span></span></div>`;
  await p.pdf({ path: ZIEL, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: kopf, footerTemplate: fuss, preferCSSPageSize: true,
    margin: { top: '21mm', bottom: '16mm', left: '15mm', right: '15mm' } });
  await browser.close(); fs.unlinkSync(tmp);
  const seiten = exaktA4(ZIEL);
  const mb = fs.statSync(ZIEL).size / 1048576;
  const alle = Object.keys(MARKEN).filter(n => fs.existsSync(path.join(BILDER, n + '.jpg')));
  console.log(`${path.relative(process.cwd(), ZIEL)}: ${seiten} Seiten, ${mb.toFixed(2)} MB, ${benutzt.size} von ${alle.length} Bildern benutzt`);
  if (mb >= 10) { console.error('FEHLER: Datei ist 10 MB oder größer'); process.exitCode = 1; }
})().catch(e => { console.error('FEHLER: ' + e.message); process.exit(1); });
