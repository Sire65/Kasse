// KC-PCM-TEXTE-VERWALTER (22.12.2026, Wunsch Betreiber seit r118): In sichtbaren Texten des PC-Managers steht nicht mehr
// „Admin“, sondern „Verwalter“, „Hauptverwalter“ oder „Verwaltungsbereich“. Geprüft werden die Texte, nicht Namen im Code
// (Funktionen, Klassen, IDs bleiben, damit nichts anderes bricht). Kasse und Schulung gleich.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let ok = 0, fehler = 0;
const p = (name, bed, info = '') => { if (bed) { ok++; console.log('OK      ' + name); } else { fehler++; console.log('FEHLER  ' + name + (info ? ' - ' + info : '')); } };
const ALT = ['<strong>Admin-Bereich</strong>', 'Admin-Bestätigung', 'bestätigen (Admin)', 'Admin-Berechtigung', 'als Admin angemeldet', '(Admin-Konto)',
  'kein Admin des Vereins', 'einem Admin-Konto', 'Admin-Schlüssel', 'nur Admin kennt'];
const NEU = {
  'manager-navigation-extras-v011.js': ['<strong>Verwaltungsbereich</strong>'],
  'kc-person-change-intake.js': ['Ausdrückliche Bestätigung durch einen Verwalter erforderlich.', 'Mitgliedschaft ausdrücklich bestätigen (Verwalter)', 'ob du das als Verwalter darfst'],
  'kc-stand-bruecke-manager.js': ['bei Supabase als Verwalter angemeldet sein', '(Verwalter-Konto)', 'kein Verwalter des Vereins', 'mit einem Verwalter-Konto anmelden.'],
  'index.html': ['nur der Hauptverwalter kennt ihn', 'Keinen Service-Role-Schlüssel und keinen anderen geheimen Schlüssel im Browser speichern.'],
};
for (const ordner of ['pc-manager', 'schulung/pc-manager']) {
  for (const [datei, texte] of Object.entries(NEU)) {
    const pfad = path.join(ROOT, ordner, datei);
    if (!fs.existsSync(pfad)) { if (ordner === 'pc-manager') p(`${ordner}/${datei} vorhanden`, false); continue; }
    const t = fs.readFileSync(pfad, 'utf8');
    const rest = ALT.filter((a) => t.includes(a));
    p(`${ordner}/${datei}: kein alter „Admin“-Text mehr`, rest.length === 0, rest.join(' | '));
    const fehlt = texte.filter((n) => !t.includes(n));
    p(`${ordner}/${datei}: neue Texte stehen da`, fehlt.length === 0, fehlt.join(' | '));
  }
}
// Sichtbare Zeichenketten aller Skripte des PC-Managers: kein alleinstehendes „Admin“ in den bekannten Formen
const skripte = fs.readdirSync(path.join(ROOT, 'pc-manager')).filter((f) => /\.(js|html)$/.test(f));
const treffer = [];
for (const f of skripte) { const t = fs.readFileSync(path.join(ROOT, 'pc-manager', f), 'utf8'); for (const a of ALT) if (t.includes(a)) treffer.push(`${f}: ${a}`); }
p('pc-manager: keiner der alten Texte in irgendeiner Datei', treffer.length === 0, treffer.join(' | '));
p('Namen im Code bleiben (Klasse kc-nav-admin, damit Stil und Bedienung unverändert sind)', fs.readFileSync(path.join(ROOT, 'pc-manager/manager-navigation-extras-v011.js'), 'utf8').includes("box.className='kc-nav-admin'"));
for (const [datei, bau] of [['kc-person-change-intake.js', '1.1.1'], ['kc-stand-bruecke-manager.js', '1.3.2']])
  p(`pc-manager lädt ${datei} mit neuer Kennung ${bau}`, fs.readFileSync(path.join(ROOT, 'pc-manager/index.html'), 'utf8').includes(`${datei}?build=${bau}`));
console.log(`\n${ok}/${ok + fehler} bestanden`);
process.exit(fehler ? 1 : 0);
