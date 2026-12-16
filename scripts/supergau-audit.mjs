// KC-KASSE-SUPERGAU-PRUEFUNG (16.12.2026) – Ausfall-Fälle 4 bis 10 für die HEUTIGE Kasse (pos/, schulung/pos/, Kassen-PC).
//
// WARUM DIESE DATEI NEU GESCHRIEBEN WURDE
// Die alte Fassung suchte nur nach Wörtern in den alten Dateien im Hauptordner (app.js, service-worker.js,
// shared/kc-resilience.js). Diese Dateien lädt seit der Marktkasse-Umstellung (05.09.2026) keine Seite mehr. Die Fälle
// 4–7, 9, 10 waren nur grün, weil die alten Dateien noch dalagen; die echte Kasse kam nicht vor.
// Jetzt wird nichts mehr „gelesen und geglaubt“: Jeder Fall wird mit echten Tests durchgespielt (echte Kasse im Browser,
// echter Kassen-Dienst).
//
// DREI ERGEBNISSE (Regel: Unbekannt nie als OK)
//   OK              – durchgespielt und bestanden
//   FEHLER          – ein Test ist rot, wurde übersprungen oder eine Lücke stimmt nicht mehr mit der Liste unten überein
//   NICHT ABGEDECKT – das kann die heutige Kasse (noch) nicht. Steht ausdrücklich da, zählt nie als OK.
// Ein Fall kann „OK, aber nicht alles abgedeckt“ sein: der geprüfte Teil hält, ein benannter Teil fehlt.
//
// Aufruf: node scripts/supergau-audit.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Welche Tests welchen Fall belegen.
const FAELLE = [
  { nr: 4, titel: 'Verbindung zum Kassen-PC weg: Kasse läuft weiter, Verkäufe bleiben, werden nachgesendet',
    tests: ['supergau-nachsenden', 'supergau-neustart-ohne-kassen-pc'] },
  { nr: 5, titel: 'Eine Kasse fällt aus: die anderen kassieren unabhängig weiter, jede Bon-Kennung ist einmalig',
    tests: ['supergau-neustart-ohne-kassen-pc', 'pruefkette-neustart'] },
  { nr: 6, titel: 'Kassen arbeiten getrennt, später zusammenführen: doppelt gemeldete Bons zählen nur einmal',
    tests: ['manager-verkaeufe-abholen', 'supergau-nachsenden'] },
  { nr: 7, titel: 'Kasse wiederherstellen: Sicherung von Hand erstellen, an den Kassen-PC senden, zurückspielen',
    tests: ['sicherung-ohne-https', 'sicherung-an-pc'] },
  { nr: 8, titel: 'Kassen-PC fällt aus (früher: Cloud-Ausweich-Zugang): Warnung, nichts geht verloren, kein Selbst-Neuladen',
    tests: ['supergau-neustart-ohne-kassen-pc', 'supergau-nachsenden'] },
  { nr: 9, titel: 'Netz oder Strom am Stand weg, Tablet läuft: Programm bleibt bedienbar, Neustart am PC geht',
    tests: ['supergau-neustart-ohne-kassen-pc'] },
  { nr: 10, titel: 'Nach dem Ausfall: wartende Bons kommen genau einmal an, Überlauf wird sichtbar gemeldet',
    tests: ['supergau-nachsenden', 'manager-verkaeufe-abholen'] },
];

// Bekannte Lücken – was die heutige Kasse NICHT kann. Diese Liste ist verbindlich:
//  - quelle 'test'  : der genannte Test muss die Lücke bei jedem Lauf selbst nachstellen und melden (Zeile LUECKE|<nr>|…).
//                     Meldet er sie nicht mehr, ist sie geschlossen -> FEHLER, bis der Eintrag hier entfernt ist.
//  - quelle 'fehlt' : die Funktion gibt es nicht. Entfernt wird der Eintrag erst zusammen mit Funktion UND Test.
// Meldet ein Test eine Lücke, die hier nicht steht -> FEHLER (eine neue Lücke darf nicht unbemerkt bleiben).
const LUECKEN = [
  { nr: 6, quelle: 'fehlt', text: 'Kein Abgleich zwischen Tablet und Kassen-PC („welche Bons fehlen drüben?“) und keine Erkennung widersprüchlicher Bons (gleiche Kennung, anderer Inhalt).' },
  { nr: 7, quelle: 'fehlt', text: 'Kein automatisches Zurückholen einer Kasse. Wiederherstellen geht nur von Hand mit der Sicherungsdatei.' },
  { nr: 8, quelle: 'fehlt', text: 'Der Cloud-Ausweich-Zugang (kc-failover-gateway) wird von der Kasse nicht benutzt. Er wird getrennt geprüft (Ablauf „KC Failover Gateway“), nicht hier.' },
  { nr: 9, quelle: 'test', test: 'supergau-neustart-ohne-kassen-pc', text: 'Tablet-Adresse (http): Neuladen der Seite bei ausgeschaltetem Kassen-PC lässt den Bildschirm leer, bis der PC wieder läuft. Verkäufe bleiben erhalten. Abhilfe braucht https am Kassen-PC.' },
  { nr: 10, quelle: 'fehlt', text: 'Fehlende Bons werden nach einem Ausfall nicht von selbst gesucht. Läuft die Warteliste über (mehr als 500), bleibt nur die Warnung und der Weg über Sicherung/Abschluss.' },
];

// --- Tests ausführen (jeden nur einmal) -------------------------------------------------------------------------------
const ergebnisse = new Map();
function fuehreAus(name) {
  if (ergebnisse.has(name)) return ergebnisse.get(name);
  const datei = path.join(WURZEL, 'tests', `${name}.test.cjs`);
  let e;
  if (!fs.existsSync(datei)) e = { status: 'FEHLER', grund: 'Testdatei fehlt', luecken: [] };
  else {
    const start = Date.now();
    const lauf = spawnSync(process.execPath, [datei], { cwd: WURZEL, encoding: 'utf8', timeout: 15 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
    const ausgabe = `${lauf.stdout || ''}\n${lauf.stderr || ''}`;
    const luecken = [...ausgabe.matchAll(/^LUECKE\|(\d+)\|(.*)$/gm)].map((m) => ({ nr: Number(m[1]), text: m[2] }));
    // Ein übersprungener Test hat NICHTS geprüft – das ist kein OK, auch wenn er mit 0 endet.
    const uebersprungen = /ueberspringen|NICHT_GEPRUEFT/.test(ausgabe);
    const rot = lauf.status !== 0 || !!lauf.error || /^FEHLER/m.test(ausgabe);
    e = { status: uebersprungen || rot ? 'FEHLER' : 'OK', luecken, sekunden: Math.round((Date.now() - start) / 1000),
      grund: uebersprungen ? 'Test wurde übersprungen (nichts geprüft)' : rot ? `Test ist rot (Ende ${lauf.status ?? lauf.error?.message})` : '',
      // Bei Rot: die Fehlerzeilen UND das Ende der Ausgabe zeigen – ein Test kann auch ohne „FEHLER“-Zeile abbrechen
      // (belegter Port, keine Netzwerkadresse, Absturz). Ohne das Ende wäre die Ursache im Protokoll nicht zu sehen.
      rest: rot || uebersprungen ? [...new Set([...ausgabe.split('\n').filter((z) => /^FEHLER|ueberspringen|NICHT_GEPRUEFT|Error/.test(z)).slice(0, 12),
        '--- Ende der Ausgabe ---', ...ausgabe.trimEnd().split('\n').slice(-15)])].join('\n') : '' };
  }
  console.log(`${e.status === 'OK' ? '  OK  ' : 'FEHLER'}  tests/${name}.test.cjs${e.sekunden != null ? `  (${e.sekunden} s)` : ''}${e.grund ? '  – ' + e.grund : ''}`);
  if (e.rest) console.log(e.rest.replace(/^/gm, '        '));
  ergebnisse.set(name, e);
  return e;
}

console.log('=== KC SUPER-GAU – Tests für die heutige Kasse ===');
const zeilen = [], hinweise = [];
for (const fall of FAELLE) {
  const laeufe = fall.tests.map((t) => ({ name: t, ...fuehreAus(t) }));
  const fehler = laeufe.filter((l) => l.status !== 'OK').map((l) => `${l.name}: ${l.grund}`);
  // Lücken abgleichen: gemeldet <-> Liste
  const erwartet = LUECKEN.filter((l) => l.nr === fall.nr);
  for (const l of erwartet.filter((x) => x.quelle === 'test')) {
    const lauf = ergebnisse.get(l.test);
    if (lauf?.status === 'OK' && !lauf.luecken.some((g) => g.nr === l.nr)) fehler.push(`Lücke ${l.nr} wird von ${l.test} nicht mehr gemeldet – geschlossen? Dann Eintrag in LUECKEN entfernen.`);
  }
  for (const l of laeufe) for (const g of l.luecken.filter((x) => x.nr === fall.nr)) {
    if (!erwartet.some((x) => x.quelle === 'test' && x.test === l.name)) fehler.push(`${l.name} meldet eine Lücke, die nicht in der Liste steht: ${g.text}`);
  }
  const status = fehler.length ? 'FEHLER' : erwartet.length ? 'OK_MIT_LUECKE' : 'OK';
  zeilen.push({ ...fall, status, fehler, luecken: erwartet });
}
// Lücken, die ein Test zu einem Fall meldet, dem er gar nicht zugeordnet ist
for (const [name, e] of ergebnisse) for (const g of e.luecken) if (!FAELLE.some((f) => f.nr === g.nr && f.tests.includes(name))) hinweise.push(`${name} meldet eine Lücke zu Fall ${g.nr}, dem dieser Test nicht zugeordnet ist`);

const WORT = { OK: 'OK', OK_MIT_LUECKE: 'OK, ABER NICHT ALLES ABGEDECKT', FEHLER: 'FEHLER' };
console.log('\n=== KC SUPER-GAU – ERGEBNIS JE FALL ===');
for (const z of zeilen) {
  console.log(`${WORT[z.status]}|${z.nr}|${z.titel}`);
  for (const f of z.fehler) console.log(`    FEHLER: ${f}`);
  for (const l of z.luecken) console.log(`    NICHT ABGEDECKT: ${l.text}`);
}
for (const h of hinweise) console.log(`FEHLER|-|${h}`);
console.log('=== ENDE ===');

const rot = zeilen.filter((z) => z.status === 'FEHLER').length + hinweise.length;
const offen = zeilen.flatMap((z) => z.luecken.map((l) => ({ nr: z.nr, text: l.text })));
console.log(`\n${zeilen.filter((z) => z.status === 'OK').length} Fälle ganz abgedeckt · ${zeilen.filter((z) => z.status === 'OK_MIT_LUECKE').length} mit benannter Lücke · ${rot} FEHLER · ${offen.length} Punkte NICHT ABGEDECKT`);

// In GitHub: Lücken als sichtbare Warnungen und als Übersicht – ein grüner Haken heißt hier nie „alles abgedeckt“.
if (process.env.GITHUB_ACTIONS) for (const l of offen) console.log(`::warning title=Super-GAU Fall ${l.nr} nicht abgedeckt::${l.text}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = ['## Super-GAU-Prüfung der Kasse', '', '| Fall | Ergebnis | Was geprüft wird |', '|---|---|---|',
    ...zeilen.map((z) => `| ${z.nr} | ${z.status === 'OK' ? '✅ OK' : z.status === 'FEHLER' ? '❌ FEHLER' : '⚠️ OK, aber nicht alles abgedeckt'} | ${z.titel} |`),
    '', '### Nicht abgedeckt (zählt nicht als OK)', '', ...offen.map((l) => `- **Fall ${l.nr}:** ${l.text}`),
    ...(rot ? ['', '### Fehler', '', ...zeilen.flatMap((z) => z.fehler.map((f) => `- Fall ${z.nr}: ${f}`)), ...hinweise.map((h) => `- ${h}`)] : [])].join('\n');
  try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); } catch (e) { /* Übersicht ist Zugabe */ }
}
if (rot) process.exitCode = 2;
