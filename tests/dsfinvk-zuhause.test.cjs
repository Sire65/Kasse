/* r145 KC-DSFINVK-ZUHAUSE (21.12.2026) – Finanzamt-Export im PC-Manager zu Hause.
   Anlass: Betreiber-Bild – 28 Tagesabschlüsse, 0 Vorgänge, Meldung nur „Die Zahl der Bons weicht vom Tagesabschluss ab“.
   Zu Hause kommen die Abschlüsse über das Internet, die Bons nur am Stand. Jetzt steht oben ausdrücklich, woran es liegt und
   was zu tun ist (am Stand-PC exportieren). Ergebnis und ZIP bleiben unverändert. Aufruf: node tests/dsfinvk-zuhause.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const K = require('../cores/dsfinvk-export-core/dsfinvk-export-core.js'), V = require('../cores/dsfinvk-export-core/dsfinvk-vorgabe-2-4.js');
const F = require('./fixtures/dsfinvk-beispiel.js');

const lade = (datei, pfad) => {
  const k = { console, Map, Set, Math, Number, String, Object, Array, JSON, Date, AbortSignal, setTimeout };
  k.window = k; k.globalThis = k; k.location = { pathname: pfad };
  vm.createContext(k); vm.runInContext(lies(datei), k); return k.KCDsfinvkExport;
};
const lauf = (bons) => K.baue({ vorgabe: V, bons, trinkgeld: [], entnahmen: [], abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, unternehmen: F.UNTERNEHMEN, von: F.VON, bis: F.BIS, jetzt: new Date('2026-12-20T10:00:00Z') }).bericht;

for (const [datei, pfad, schulung] of [['pc-manager/kc-dsfinvk-export.js', '/pc-manager/index.html', false], ['schulung/pc-manager/kc-dsfinvk-export.js', '/schulung/pc-manager/index.html', true]]) {
  let E; try { E = lade(datei, pfad); } catch (e) { pr(`${datei}: lädt`, false, e.message); continue; }
  const ohneBons = lauf([]), alle = lauf(F.BONS), teil = lauf(F.BONS.slice(1));
  const hat = (b, voll) => /kc-dsf-zuhause/.test(E.berichtHtml(b, voll));
  pr(`${datei}: Modul 1.2.2`, E.VERSION === '1.2.2');
  if (!schulung) {
    pr(`${datei}: zu Hause, Abschlüsse da, 0 Bons → deutlicher Hinweis „keine Bons – am Stand-PC exportieren“`,
      hat(ohneBons, false) && /keine Bons vor/.test(E.berichtHtml(ohneBons, false)) && /KC_Manager_Start\.cmd/.test(E.berichtHtml(ohneBons, false)), String(typeof E.zuhauseHinweis));
    pr(`${datei}: Hinweis steht über der Datenquelle (oben, nicht unter der Liste)`, E.berichtHtml(ohneBons, false).indexOf('kc-dsf-zuhause') < E.berichtHtml(ohneBons, false).indexOf('Datenquelle:'));
    const t = E.zuhauseHinweis && E.zuhauseHinweis(teil, false);
    pr(`${datei}: zu Hause, einzelne Bons fehlen (Abschluss-Anzahl weicht ab) → Hinweis „fehlen Bons“`, teil.befunde.some((x) => x.code === 'ABSCHLUSS-ANZAHL') ? (!!t && t.art === 'teil' && hat(teil, false)) : true, JSON.stringify(t));
    pr(`${datei}: am Stand-PC (Manager-Dienst) kein Hinweis`, !hat(ohneBons, true) && !hat(alle, true));
    pr(`${datei}: zu Hause mit allen Bons kein Hinweis`, alle.befunde.some((x) => x.code === 'ABSCHLUSS-ANZAHL') || !hat(alle, false));
    pr(`${datei}: ohne Abschlüsse im Zeitraum kein Hinweis`, !hat({ ...ohneBons, zahlen: { ...ohneBons.zahlen, abschluesse: 0 } }, false));
    pr(`${datei}: Ergebnis unverändert (Status und Befunde wie vom Kern)`, ohneBons.status === 'unvollstaendig' && ohneBons.befunde.some((x) => x.code === 'ABSCHLUSS-ANZAHL'));
  } else {
    pr(`${datei}: Schulung zeigt den Hinweis nie (fragt den Dienst nie)`, !hat(ohneBons, false));
  }
}
for (const d of ['pc-manager', 'schulung/pc-manager']) pr(`${d}: index.html lädt kc-dsfinvk-export.js 1.2.2`, lies(d + '/index.html').includes('kc-dsfinvk-export.js?build=1.2.2'));
pr('Kasse und Schulung: Export-Modul gleich', lies('pc-manager/kc-dsfinvk-export.js') === lies('schulung/pc-manager/kc-dsfinvk-export.js'));
console.log(`\n${n - f}/${n} Prüfungen bestanden`);
process.exit(f ? 1 : 0);
