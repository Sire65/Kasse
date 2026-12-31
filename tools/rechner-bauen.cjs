#!/usr/bin/env node
/* KC Bilderrechner bauen (Feature RECHNER-001).
 *
 * Erzeugt den Bilderrechner OHNE Speicherung aus der Kasse (pos/). Es gibt KEINE Kopie der
 * Kasse: rechner/index.html laedt dieselben Programmdateien wie die Kasse direkt aus pos/
 * (<base href="../pos/">). Jede Verbesserung an der Kasse ist damit sofort auch im Rechner.
 *
 * Unterschiede zur Kasse, alle hier an EINER Stelle festgelegt:
 *   - Zuerst laedt rechner/rechner-speichersperre.js (feste Freigabeliste fuer den Speicher).
 *   - pos/kc-transaction-store.js wird durch rechner/rechner-umsatzspeicher.js ersetzt.
 *   - Module fuer Kassenvorgaenge (TSE, Gutschein, Reklamation, Entnahme, Geldübergaben,
 *     Vorfuehrdaten, Verkaufsstatistik) werden nicht geladen.
 *   - Zuletzt laedt rechner/rechner-modus.js.
 *   - Eigenes Manifest und eigener Offline-Speicher (Service-Worker), getrennt von der Kasse.
 *
 * pos/ und schulung/ werden NUR GELESEN. Erzeugt werden:
 *   rechner/index.html, rechner/service-worker.js, rechner/manifest.webmanifest,
 *   rechner/version-manifest.json
 *
 * Aufruf:  node tools/rechner-bauen.cjs            -> schreibt die Dateien
 *          node tools/rechner-bauen.cjs --pruefen  -> meldet Fehler, wenn rechner/ veraltet ist
 *
 * Passt eine erwartete Stelle in pos/ nicht mehr (z. B. weil index.html umgebaut wurde), bricht
 * der Bau mit einer klaren Meldung ab, statt einen halb richtigen Rechner zu erzeugen.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const WURZEL = path.resolve(__dirname, '..');
const POS = path.join(WURZEL, 'pos');
const ZIEL = path.join(WURZEL, 'rechner');

const RECHNER_VERSION = '1.0.0';
const FEATURE_ID = 'RECHNER-001';

// Module der Kasse, die im Rechner NICHT geladen werden (Dateiname ohne ?build=).
const NICHT_LADEN = Object.freeze([
  'kc-kassen-nachricht.js',       // Nachricht vom Kassenwart (braucht den Mini-PC)
  'kc-tse-relay.js',              // TSE-Signatur von Verkaeufen
  'dsfinvk-export-core.js',       // Finanzamt-Export-Kern, nur fuer die Vorgangsdaten der TSE
  'kc-gutschein.js',              // Gutscheine verkaufen/einloesen
  'kc-einzelbuchung.js',          // KC-KASSE-EINZELBUCHUNG: Gutscheine und Wechselgeld einzeln melden (Rechner hat keines davon)
  'kc-reklamation.js',            // Reklamation mit Auszahlung
  'kc-reklamation-fremd.js',      // KC-REKLAMATION-ANDERE-KASSE: Bons der anderen Kasse
  'kc-erfassung-getrennt.js',     // Entnahme-/Reklamationsfenster
  'kc-vorfuehrdaten.js',          // legt Vorfuehr-Verkaeufe an
  'kc-verkaufskurve.js',          // Auswertung gespeicherter Verkaeufe
  'kc-sync-cash-transfer.js',     // Bargeldübergaben vom Money Butler
  'kc-feierabend.js',             // Kassen-PC herunterfahren (gehört nicht in den Rechner)
  'kc-finance-transfer-kasse.js', // Gelduebergabe mit Bestaetigung
  'kc-kamera-scan.js',            // KC-KASSE-KAMERA-SCAN: Ersatz fuer den Handscanner (Rechner hat keine Scanner-Codes)
  'jsQR.js',                      // dazu: QR-Leser (nur fuer kc-kamera-scan.js)
  'kc-bon-retten.js',             // KC-KASSE-BON-RETTEN: der Rechner hat seinen eigenen Ablauf, kein Bon der Kasse
  'kc-kasse-fenster.js',          // KC-KASSE-EIN-FENSTER: Sperre gegen doppelte Bonnummern (Rechner vergibt keine Bons)
  'kasse-offen.html',             // KC-KASSE-FENSTER-PARKEN: gehört zur Sperre darüber
  'kc-audit-senden.js',           // KC-PROTOKOLL-LUECKENLOS: Protokoll der Kasse senden (Rechner speichert keines)
  'kc-abschluss-fern.js',         // KC-KASSE-ABSCHLUSS-FERN: Tagesabschluss von zu Hause (Rechner speichert keine Verkaeufe)
  'kc-bon-zeile.js'               // KC-KASSE-BON-ZEILE: Bonnummer ueber dem Warenkorb (Rechner vergibt keine Bons)
]);
const NICHT_LADEN_CSS = Object.freeze(['kc-verkaufskurve.css']);
const ERSETZEN = Object.freeze({ 'kc-transaction-store.js': '../rechner/rechner-umsatzspeicher.js' });

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const lies = (p) => fs.readFileSync(p, 'utf8');
const datei = (s) => String(s).split('?')[0].split('/').pop();
function genauEinmal(text, suche, was) {
  const n = text.split(suche).length - 1;
  if (n !== 1) throw new Error(`Rechner-Bau: ${was} – erwartet genau 1 Fundstelle, gefunden ${n}. pos/ wurde umgebaut, bitte tools/rechner-bauen.cjs anpassen.`);
}
function eigeneKennung(rel) { return sha(lies(path.join(ZIEL, rel))).slice(0, 10); }

function baueIndex(posIndex) {
  let h = posIndex;
  const k = {
    sperre: eigeneKennung('rechner-speichersperre.js'),
    speicher: eigeneKennung('rechner-umsatzspeicher.js'),
    modus: eigeneKennung('rechner-modus.js'),
    css: eigeneKennung('rechner.css')
  };

  // Kopf: Basis auf pos/, Sperre als allererstes Skript.
  genauEinmal(h, '<head>', '<head>');
  h = h.replace('<head>', '<head>\n  <!-- ERZEUGT von tools/rechner-bauen.cjs aus pos/index.html – NICHT von Hand aendern. Feature ' + FEATURE_ID + ' -->\n' +
    '  <base href="../pos/">\n' +
    `  <script src="../rechner/rechner-speichersperre.js?build=${k.sperre}"></script>`);

  genauEinmal(h, '<title>KC MarktKasse · Kasse</title>', 'Titel');
  h = h.replace('<title>KC MarktKasse · Kasse</title>', '<title>KC Bilderrechner · ohne Speicherung</title>');
  genauEinmal(h, '<link rel="manifest" href="manifest.webmanifest">', 'Manifest-Verweis');
  h = h.replace('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="../rechner/manifest.webmanifest">');
  genauEinmal(h, '</head>', '</head>');
  h = h.replace('</head>', `  <link rel="stylesheet" href="../rechner/rechner.css?build=${k.css}">\n</head>`);

  // Feste <script src>-Einbindungen.
  for (const [alt, neu] of Object.entries(ERSETZEN)) {
    const re = new RegExp(`<script src="${alt.replace(/\./g, '\\.')}(\\?[^"]*)?"></script>`, 'g');
    const n = (h.match(re) || []).length;
    if (n !== 1) throw new Error(`Rechner-Bau: ${alt} – erwartet genau 1 Einbindung, gefunden ${n}.`);
    h = h.replace(re, `<script src="${neu}?build=${k.speicher}"></script>`);
  }
  for (const name of NICHT_LADEN) {
    const re = new RegExp(`[ \\t]*<script(?: defer)? src="${name.replace(/\./g, '\\.')}(\\?[^"]*)?"(?: defer)?></script>\\n?`, 'g');
    h = h.replace(re, '');
  }
  for (const name of NICHT_LADEN_CSS) {
    const re = new RegExp(`[ \\t]*<link rel="stylesheet" href="${name.replace(/\./g, '\\.')}(\\?[^"]*)?">\\n?`, 'g');
    h = h.replace(re, '');
  }

  // Nachgeladene Skripte (Liste nach dem Stammdatenabruf).
  const m = h.match(/ladeNacheinander\(\[([^\]]+)\]\)/);
  if (!m) throw new Error('Rechner-Bau: Nachlade-Liste (ladeNacheinander) nicht gefunden.');
  const eintraege = m[1].split(',').map((s) => s.trim()).filter(Boolean);
  if (!eintraege.some((e) => datei(e.replace(/'/g, '')) === 'app.js')) throw new Error('Rechner-Bau: app.js fehlt in der Nachlade-Liste.');
  const neu = eintraege.filter((e) => !NICHT_LADEN.includes(datei(e.replace(/'/g, ''))));
  neu.push(`'../rechner/rechner-modus.js?build=${k.modus}'`);
  h = h.replace(m[0], `ladeNacheinander([${neu.join(', ')}])`);
  return h;
}

function baueServiceWorker(posSw) {
  const m = posSw.match(/const ASSETS=(\[[^\n]*\]);/);
  if (!m) throw new Error('Rechner-Bau: ASSETS-Liste im Service-Worker der Kasse nicht gefunden.');
  const assets = JSON.parse(m[1]);
  const eigene = ['rechner-speichersperre.js', 'rechner-umsatzspeicher.js', 'rechner-modus.js', 'rechner.css']
    .map((f) => `./${f}?build=${eigeneKennung(f)}`);
  const umgesetzt = [];
  for (const a of assets) {
    if (NICHT_LADEN.includes(datei(a)) || NICHT_LADEN_CSS.includes(datei(a)) || ERSETZEN[datei(a)]) continue;
    if (a === './' || a === './index.html') { umgesetzt.push(a); continue; }
    if (a === './manifest.webmanifest' || a === './version-manifest.json') { umgesetzt.push(a); continue; }
    if (a.startsWith('./')) { umgesetzt.push('../pos/' + a.slice(2)); continue; }
    umgesetzt.push(a); // ../shared, ../cores ... liegen eine Ebene hoeher und gelten unveraendert
  }
  let sw = posSw.replace(m[0], 'const ASSETS=' + JSON.stringify([...umgesetzt, ...eigene]) + ';');
  const n = sw.split('kc-bildrechner-').length - 1;
  if (n !== 1) throw new Error(`Rechner-Bau: Speichername im Service-Worker – erwartet 1 Fundstelle, gefunden ${n}.`);
  // Eigener Speichername: die Kasse raeumt nur "kc-bildrechner-*" auf, der Rechner nur "kc-rechner-*".
  sw = sw.split('kc-bildrechner-').join('kc-rechner-');
  return '// ERZEUGT von tools/rechner-bauen.cjs aus pos/service-worker.js – NICHT von Hand aendern. Feature ' + FEATURE_ID + '\n' + sw;
}

function baueManifest(posManifest) {
  const m = JSON.parse(posManifest);
  return JSON.stringify({
    ...m,
    name: 'KC Bilderrechner',
    short_name: 'KC Rechner',
    description: 'KC Bilderrechner – Taschenrechner mit Bildern, ohne Speicherung von Verkäufen',
    start_url: './index.html',
    scope: './',
    id: './',
    icons: (m.icons || []).map((i) => ({ ...i, src: '../pos/' + String(i.src).replace(/^\.\//, '') }))
  }, null, 2) + '\n';
}

function baueVersion(posVersion, quellen) {
  const v = JSON.parse(posVersion);
  return JSON.stringify({
    schema: 'KC_PRODUCT_VERSION_MANIFEST_V1',
    product: 'KC Bilderrechner (ohne Speicherung)',
    featureId: FEATURE_ID,
    rechnerVersion: RECHNER_VERSION,
    displayVersion: `Rechner ${RECHNER_VERSION} · Kasse ${v.displayVersion || v.version}`,
    basisKasse: { version: v.version, betriebsBuild: v.betriebsBuild || null },
    quellen
  }, null, 2) + '\n';
}

function baue() {
  const posIndex = lies(path.join(POS, 'index.html'));
  const posSw = lies(path.join(POS, 'service-worker.js'));
  const posManifest = lies(path.join(POS, 'manifest.webmanifest'));
  const posVersion = lies(path.join(POS, 'version-manifest.json'));
  const quellen = {
    'pos/index.html': sha(posIndex).slice(0, 16),
    'pos/service-worker.js': sha(posSw).slice(0, 16),
    'pos/manifest.webmanifest': sha(posManifest).slice(0, 16),
    'pos/version-manifest.json': sha(posVersion).slice(0, 16)
  };
  return {
    'index.html': baueIndex(posIndex),
    'service-worker.js': baueServiceWorker(posSw),
    'manifest.webmanifest': baueManifest(posManifest),
    'version-manifest.json': baueVersion(posVersion, quellen)
  };
}

module.exports = { baue, NICHT_LADEN, NICHT_LADEN_CSS, ERSETZEN, RECHNER_VERSION, FEATURE_ID };

if (require.main === module) {
  const ergebnis = baue();
  if (process.argv.includes('--pruefen')) {
    const veraltet = Object.entries(ergebnis).filter(([n, t]) => !fs.existsSync(path.join(ZIEL, n)) || lies(path.join(ZIEL, n)) !== t).map(([n]) => n);
    if (veraltet.length) { console.error('Rechner veraltet – bitte "node tools/rechner-bauen.cjs" ausfuehren: ' + veraltet.join(', ')); process.exit(1); }
    console.log('Rechner ist auf dem Stand der Kasse.');
  } else {
    for (const [n, t] of Object.entries(ergebnis)) fs.writeFileSync(path.join(ZIEL, n), t);
    console.log('Rechner gebaut: ' + Object.keys(ergebnis).map((n) => 'rechner/' + n).join(', '));
  }
}
