'use strict';
// Welche Dateien gehören zum Stand-Paket? Gemeinsame Regeln für tools/stand-paket.js (Liste erzeugen) und
// starter/kc-paket.js (Installation aus der ZIP). Bewusst NICHT im Paket: Schulung, Tests, Werkzeuge,
// Dokumentation, Laufzeit (node_modules) und die Mitglieder-Adressdatei.
const ORDNER = ['pos', 'pc-manager', 'shared', 'cores', 'tv-player', 'tv-content', 'money-butler', 'media',
  'exchange-core-v31', 'avatar-core', 'market-start-reset', 'kc-mobile-tv', 'assets', 'etiketten', 'training-video',
  'markt-kasse-suite/backend-source', 'starter',
  // RECHNER-001: Bilderrechner ohne Speicherung (erzeugt aus pos/, siehe tools/rechner-bauen.cjs)
  'rechner'];
const AUSSCHLUSS = [/(^|\/)node_modules(\/|$)/, /^markt-kasse-suite\/backend-source\/tests\//, /^pc-manager\/kc-mitgliedsdaten\.js$/,
  /\.sqlite(-\w+)?$/, /\.admin-token\.txt$/, /\.key\.pem$/, /\.audit-anchor\.json$/, /zentral-zugang\.json$/, /(^|\/)[._][^/]*/];
// STARTER-KOMPAT-001 (03.12.2026): Starter vor RECHNER-001 kennen nur diese Ordner und lehnen eine Liste mit
// anderen Pfaden komplett ab. Für sie gibt es stand-paket.json ohne die neueren Ordner; neue Starter lesen
// zuerst stand-paket-voll.json. NEUE ORDNER KOMMEN NUR IN ORDNER, NIE IN ORDNER_ALTSTARTER (eingefroren).
const ORDNER_ALTSTARTER = Object.freeze(['pos', 'pc-manager', 'shared', 'cores', 'tv-player', 'tv-content', 'money-butler', 'media',
  'exchange-core-v31', 'avatar-core', 'market-start-reset', 'kc-mobile-tv', 'assets', 'etiketten', 'training-video',
  'markt-kasse-suite/backend-source', 'starter']);
const LISTE_KOMPATIBEL = 'stand-paket.json';
const LISTE_VOLL = 'stand-paket-voll.json';
AUSSCHLUSS.push(/^stand-paket(-voll)?\.json$/);   // die Listen selbst gehören nie ins Paket
// Dateien, die vom Programm nach C:\KC-Kasse\ (Installationswurzel) kopiert werden - Startdateien, Anleitung.
// Einzelne Dateien außerhalb der Ordner, die am Stand gebraucht werden.
const EINZELN = ['tools/kc-tv-hintergrund.ps1'];
const WURZEL_DATEIEN = /^(KC_[^/]+\.(cmd|ps1)|START_HIER\.(txt|cmd)|[^/]+\.pdf)$/i;

function istPaketDatei(rel) {
  const p = String(rel).replace(/\\/g, '/');
  const imOrdner = ORDNER.some((o) => p.startsWith(o + '/'));
  const wurzel = !p.includes('/') && !/\.md$/i.test(p);
  return (imOrdner || wurzel || EINZELN.includes(p)) && !AUSSCHLUSS.some((r) => r.test(p));
}

// Für alte Starter zulässig: Paketdatei UND (Wurzel/Einzeldatei oder in einem der eingefrorenen Ordner).
function fuerAlteStarter(rel) {
  const p = String(rel).replace(/\\/g, '/');
  if (!istPaketDatei(p)) return false;
  const imOrdner = ORDNER.some((o) => p.startsWith(o + '/'));
  return !imOrdner || ORDNER_ALTSTARTER.some((o) => p.startsWith(o + '/'));
}
// Unbekannt, aber harmlos: einfacher relativer Pfad, der nirgends hinausführt und keine gesperrte Datei ist.
// Solche Pfade überspringt der Starter (statt die ganze Liste abzulehnen) - z. B. Ordner einer neueren Version.
function pfadHarmlos(rel) {
  const p = String(rel);
  if (!p || p.length > 300 || /[\\\x00-\x1f:*?"<>|]/.test(p) || p.startsWith('/')) return false;
  if (p.split('/').some((t) => t === '' || t === '.' || t === '..')) return false;
  return !AUSSCHLUSS.some((r) => r.test(p));
}

// Zeilenenden: .cmd/.bat/.ps1 liegen im Repository (und auf GitHub Pages) mit LF, nach dem Auschecken unter
// Windows bzw. in der ZIP mit CRLF. Prüfsumme und Größe zählen immer die LF-Fassung.
const ZEILENENDE_CRLF = /\.(cmd|bat|ps1)$/i;
function normiert(rel, buf) { return ZEILENENDE_CRLF.test(rel) ? Buffer.from(buf.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : buf; }
function fuerPlatte(rel, buf) { return ZEILENENDE_CRLF.test(rel) ? Buffer.from(buf.toString('latin1').replace(/\r?\n/g, '\r\n'), 'latin1') : buf; }
// Kennung = Fingerabdruck über alle Dateien (sortiert) - gleiche Dateien ergeben immer dieselbe Kennung.
function kennungVon(dateien) {
  const sortiert = Object.keys(dateien).sort().map((k) => [k, dateien[k].s, dateien[k].g]);
  return require('crypto').createHash('sha256').update(JSON.stringify(sortiert)).digest('hex').slice(0, 12);
}
// GitHub Pages wandelt Dateien mit YAML-Kopf ("---") um - sie könnten nicht 1:1 geladen werden und bleiben draußen.
function hatFrontMatter(buf) { const k = buf.slice(0, 5).toString('latin1'); return k.startsWith('---\n') || k.startsWith('---\r\n'); }
module.exports = { hatFrontMatter, ORDNER, ORDNER_ALTSTARTER, LISTE_KOMPATIBEL, LISTE_VOLL, fuerAlteStarter, pfadHarmlos, AUSSCHLUSS, WURZEL_DATEIEN, EINZELN, istPaketDatei, normiert, fuerPlatte, kennungVon };
