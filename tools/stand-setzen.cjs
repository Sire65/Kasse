#!/usr/bin/env node
/* KC-VERSIONSSTAND: EINE Quelle für den Programmstand.
   Quelle ist die Build-Kennung der Kasse in pos/index.html (app.js?build=0.31.3.6-rNNN-name) – sie wird bei jeder
   Änderung hochgezählt. Dieses Werkzeug trägt denselben Stand in das zentrale Release-Manifest ein (PC-Manager-Kopf,
   Update-Meldung), in allen vier Dateien. Aufruf nach dem Hochzählen:  node tools/stand-setzen.cjs [JJJJ-MM-TT]
   Der Test tests/versionsstand.test.cjs schlägt fehl, wenn Kasse und Manifest auseinanderlaufen. */
'use strict';
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');

function kasseBuild() {
  const m = lies('pos/index.html').match(/app\.js\?build=(\d[\d.]*-r(\d+)-[A-Za-z0-9-]+)/);
  if (!m) throw new Error('Build-Kennung der Kasse in pos/index.html nicht gefunden');
  return { kasseBuild: m[1], nummer: Number(m[2]) };
}

function setzen(datum) {
  const { kasseBuild: kb, nummer } = kasseBuild();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Error('Datum bitte als JJJJ-MM-TT');
  const tagBasis = Number(datum.replace(/-/g, '')) * 100;
  const alt = JSON.parse(lies('latest-release-manifest.json'));
  const schonGleich = alt.stand && alt.stand.kasseBuild === kb;
  const buildId = schonGleich ? Number(alt.update.buildId) : Math.max(Number(alt.update.buildId) + 1, tagBasis + 1);
  const stand = schonGleich ? alt.stand : { nummer, kasseBuild: kb, datum };
  for (const ordner of ['', 'schulung/']) {
    const jd = ordner + 'latest-release-manifest.json', sd = ordner + 'latest-release-manifest.js';
    const j = JSON.parse(lies(jd));
    const neu = {};
    for (const [k, v] of Object.entries(j)) { if (k === 'stand') continue; neu[k] = v; if (k === 'status') neu.stand = stand; }
    if (!neu.stand) neu.stand = stand;
    neu.update = { ...neu.update, buildId };
    fs.writeFileSync(path.join(W, jd), JSON.stringify(neu, null, 2) + '\n');
    let s = lies(sd);
    const zeile = `    stand: Object.freeze({ nummer: ${stand.nummer}, kasseBuild: '${stand.kasseBuild}', datum: '${stand.datum}' }),\n`;
    s = s.replace(/^    stand: Object\.freeze\(\{[^\n]*\n/m, '');
    if (!/^    status: '[^']*',\n/m.test(s)) throw new Error(sd + ': Zeile status nicht gefunden');
    s = s.replace(/^(    status: '[^']*',\n)/m, '$1' + zeile);
    if (!/buildId: \d+/.test(s)) throw new Error(sd + ': buildId nicht gefunden');
    s = s.replace(/buildId: \d+/, 'buildId: ' + buildId);
    fs.writeFileSync(path.join(W, sd), s);
  }
  // KC-STAND-SICHTBAR (r209): Die Sperrseite der Schulung lädt app.js nicht und nennt deshalb den Stand, mit dem sie ausgeliefert wurde.
  const gd = 'schulung/pos/schulung-gesperrt.html', g = lies(gd), muster = /(<p class="klein" id="stand">)[^<]*(<\/p>)/;
  if (!muster.test(g)) throw new Error(gd + ': Zeile mit dem Stand nicht gefunden');
  const gNeu = g.replace(muster, `$1Stand r${nummer}$2`);
  if (gNeu !== g) fs.writeFileSync(path.join(W, gd), gNeu);
  return { stand, buildId };
}

module.exports = { kasseBuild, setzen };
if (require.main === module) {
  const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const e = setzen(process.argv[2] || heute);
  console.log(`Stand r${e.stand.nummer} (${e.stand.kasseBuild}) vom ${e.stand.datum} · Update-Nummer ${e.buildId}`);
}
