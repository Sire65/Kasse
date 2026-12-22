#!/usr/bin/env node
/* KC-SCHULUNG-ANGLEICHEN (r167, PRUEFUNG_FUENF N25): Die Schulungskasse wird aus der echten Kasse gebaut.
 *
 * Vorher wurde jede Änderung von Hand in schulung/pos/ nachgezogen, dabei liefen beide auseinander (fehlende Module, andere
 * Entnahme, Tagesabschluss-Code ohne PIN). Jetzt gilt: schulung/pos/ ist eine Kopie von pos/. Alle Unterschiede stehen hier:
 *   - index.html: Übungsmodus fest (KC_SCHULUNG_FEST), Schulungs-Sperre, eigene Symbole; ohne Feierabend, ohne Marktstart
 *   - service-worker.js: eigener Speichername, dieselben Unterschiede in der Dateiliste
 *   - EIGEN: Dateien, die nur die Schulung hat oder die dort bewusst anders sind
 *
 * Aufruf:  node tools/schulung-angleichen.cjs            -> schreibt schulung/pos/
 *          node tools/schulung-angleichen.cjs --pruefen  -> meldet Fehler, wenn schulung/pos/ abweicht
 */
'use strict';
const fs = require('fs'), path = require('path');
const W = path.resolve(__dirname, '..'), POS = path.join(W, 'pos'), ZIEL = path.join(W, 'schulung', 'pos');

const NICHT_IN_SCHULUNG = Object.freeze(['kc-feierabend.js', 'icons/kasse-192.png', 'icons/kasse-512.png']);
const EIGEN = Object.freeze({
  'manifest.webmanifest': 'eigene App „KC Schulung“',
  'icons/kasse-schulung-192.png': 'eigenes Symbol',
  'icons/kasse-schulung-512.png': 'eigenes Symbol',
  'kc-schulung-sperre.js': 'Sperre nach dem Markt',
  'kc-schulung-sperre-config.js': 'Sperre nach dem Markt (tools/schulung-sperre.cjs)',
  'schulung-gesperrt.html': 'Sperre nach dem Markt',
  'kc-dienstplan-kasse.js': 'Beispiel-Dienstplan mit erfundenen Namen'
});

function dateien(ordner, vor = '') {
  return fs.readdirSync(path.join(ordner, vor), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(ordner, vor + e.name + '/') : [vor + e.name]));
}
function ersetze(text, alt, neu, was) {
  const n = text.split(alt).length - 1;
  if (n !== 1) throw new Error(`Schulung-Bau: ${was} – erwartet genau 1 Fundstelle, gefunden ${n}. pos/ wurde umgebaut, bitte tools/schulung-angleichen.cjs anpassen.`);
  return text.replace(alt, () => neu);
}
function sperre() {
  const seite = fs.readFileSync(path.join(ZIEL, 'schulung-gesperrt.html'), 'utf8');
  return ['kc-schulung-sperre-config.js', 'kc-schulung-sperre.js'].map((d) => {
    const m = seite.match(new RegExp(d.replace(/\./g, '\\.') + '\\?build=([\\w.-]+)'));
    if (!m) throw new Error(`Schulung-Bau: Version von ${d} in schulung-gesperrt.html nicht gefunden`);
    return `${d}?build=${m[1]}`;
  });
}
function baueIndex(h) {
  h = h.replace(/icons\/kasse-(\d+)\.png/g, 'icons/kasse-schulung-$1.png');
  const alt = h.match(/ *<script src="kc-altbrowser\.js\?build=[^"]+"><\/script>\n/);
  if (!alt) throw new Error('Schulung-Bau: kc-altbrowser.js nicht gefunden');
  h = ersetze(h, alt[0], alt[0] +
    '  <!-- ERZEUGT von tools/schulung-angleichen.cjs aus pos/index.html – nicht von Hand ändern. -->\n' +
    '  <!-- KC-SCHULUNG-FEST: Übungsmodus immer an, nicht abschaltbar (siehe app.js, kc-schulung.js). -->\n' +
    '  <script>window.KC_SCHULUNG_FEST=true</script>\n' +
    '  <!-- KC-SCHULUNG-SPERRE (17.12.2026): bei Sperre wird sofort auf schulung-gesperrt.html umgeleitet. -->\n' +
    sperre().map((d) => `  <script src="${d}"></script>\n`).join(''), 'kc-altbrowser.js');
  const weg = (muster, was) => { const m = h.match(muster); if (!m) throw new Error(`Schulung-Bau: ${was} nicht gefunden`); h = ersetze(h, m[0], '', was); };
  weg(/ *<button [^>]*market-start-reset[^\n]*\n/, 'Marktstart-Knopf');
  weg(/<!-- KC-FEIERABEND:[^\n]*\n<script src="kc-feierabend\.js[^\n]*\n/, 'Feierabend');
  return h;
}
function baueServiceWorker(s) {
  s = s.replace(/icons\/kasse-(\d+)\.png/g, 'icons/kasse-schulung-$1.png').split('kc-bildrechner-').join('kc-schulung-').split('"../avatar-core/').join('"../../avatar-core/');
  const m = s.match(/"\.\/kc-feierabend\.js\?build=[^"]+", ?/);
  if (!m) throw new Error('Schulung-Bau: kc-feierabend.js in service-worker.js nicht gefunden');
  return ersetze(s, m[0], [...sperre(), 'schulung-gesperrt.html'].map((d) => `"./${d}", `).join(''), 'Feierabend');
}
function soll() {
  const aus = new Map();
  for (const d of dateien(POS)) {
    if (NICHT_IN_SCHULUNG.includes(d) || EIGEN[d]) continue;
    let inhalt = fs.readFileSync(path.join(POS, d));
    if (d === 'index.html') inhalt = Buffer.from(baueIndex(inhalt.toString('utf8')));
    if (d === 'service-worker.js') inhalt = Buffer.from(baueServiceWorker(inhalt.toString('utf8')));
    aus.set(d, inhalt);
  }
  return aus;
}
function abweichungen() {
  const s = soll(), da = dateien(ZIEL), out = [];
  for (const [d, inhalt] of s) { const p = path.join(ZIEL, d); if (!fs.existsSync(p)) out.push(`fehlt: ${d}`); else if (!fs.readFileSync(p).equals(inhalt)) out.push(`anders: ${d}`); }
  for (const d of da) if (!s.has(d) && !EIGEN[d]) out.push(`zu viel: ${d}`);
  for (const d of Object.keys(EIGEN)) if (!da.includes(d)) out.push(`fehlt (eigen): ${d}`);
  return out;
}
function schreiben() {
  const s = soll();
  for (const d of dateien(ZIEL)) if (!s.has(d) && !EIGEN[d]) fs.unlinkSync(path.join(ZIEL, d));
  for (const [d, inhalt] of s) { const p = path.join(ZIEL, d); fs.mkdirSync(path.dirname(p), { recursive: true }); if (!fs.existsSync(p) || !fs.readFileSync(p).equals(inhalt)) fs.writeFileSync(p, inhalt); }
}
module.exports = { abweichungen, schreiben, EIGEN, NICHT_IN_SCHULUNG };
if (require.main === module) {
  if (process.argv.includes('--pruefen')) {
    const a = abweichungen();
    if (a.length) { console.log(`Schulungskasse weicht von der echten Kasse ab:\n  ${a.join('\n  ')}\nAbhilfe: node tools/schulung-angleichen.cjs`); process.exit(1); }
    console.log('Schulungskasse gleich der echten Kasse (bis auf die festgelegten Unterschiede).');
  } else { const a = abweichungen(); schreiben(); console.log(a.length ? `Schulungskasse angeglichen:\n  ${a.join('\n  ')}` : 'Schulungskasse war schon gleich.'); }
}
