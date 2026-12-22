/* r156 (22.12.2026) – Korrektur M17 aus PRUEFUNG_FUENF.md. Aufruf: node tests/pruefung-fuenf-live-verbunden.test.cjs
 * Live-Monitor, Klartextliste: „Verbunden“ stand GRÜN, sobald eine Kasse gekoppelt war – auch nach Stunden ohne Lebenszeichen
 * (abgestürzte Kasse wirkte in Ordnung, Regel 11). Jetzt grün nur mit frischem Lebenszeichen oder Standby, sonst orange mit
 * „seit wann“ bzw. grau „unbekannt“. Die Status-LED (Vorgabe: leuchtet bei Kopplung, auch ohne geöffnete Kasse) bleibt unverändert.
 * Der Manager-Dienst wird wie in manager-led-verbindung über einen echten kleinen Server auf 47392 dargestellt. */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.resolve(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let ok = 0, rot = 0; const pr = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '   [' + z + ']' : ''}`); };
const lies = (f) => fs.readFileSync(path.join(W, f), 'utf8');

console.log('— Quelltext und Einbindung —');
const lm = lies('pc-manager/kc-live-monitor.js');
pr('Schulung und PC-Manager gleich', lm === lies('schulung/pc-manager/kc-live-monitor.js'));
pr('Version 0.9.1, in beiden Seiten eingebunden', lm.includes("version: '0.9.1'") && ['pc-manager', 'schulung/pc-manager'].every((d) => lies(d + '/index.html').includes('kc-live-monitor.js?build=0.9.1')));
pr('Bewertung über KCGeraeteLeiste.kasseZustand (kein zweiter Maßstab)', lm.includes('global.KCGeraeteLeiste?.kasseZustand?.({ dienst: true, fernmodus: kopplung.fernmodus, gekoppelt: true, lebenszeichen: lz })'));
pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-fuenf-live-verbunden.test.cjs'));

let modus = 'frisch';
const kassen = [{ kasse: 'KASSE-01', gekoppelt: true, zuletztGemeldet: null, zustand: 'gekoppelt' }, { kasse: 'KASSE-02', gekoppelt: true, zuletztGemeldet: null, zustand: 'gekoppelt' }];
function antwort() {
  if (modus === 'ohneFeld') return { managerLaeuft: true, kassen };
  const lz = { frisch: { zuletztGehoertVorSek: 5 }, alt: { zuletztGehoertVorSek: 3 * 3600 }, standby: { zuletztGehoertVorSek: 900, standby: true } }[modus];
  return { managerLaeuft: true, kassen, lebenszeichen: modus === 'nie' ? [] : [{ registerId: 'KASSE-01', ...lz }, { registerId: 'KASSE-02', ...lz }] };
}

(async () => {
  const web = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('x'); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => web.listen(8797, '127.0.0.1', r));
  const dienst = http.createServer((q, r) => {
    if (!q.url.startsWith('/kassen-verbindungen')) { r.writeHead(404); return r.end('x'); }
    r.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); r.end(JSON.stringify(antwort()));
  });
  await new Promise((r) => dienst.listen(47392, '127.0.0.1', r));
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 1400, height: 900 } });
    const js = []; pg.on('pageerror', (e) => js.push(e.message));
    await pg.goto('http://127.0.0.1:8797/pc-manager/index.html'); await pg.waitForTimeout(9000);
    await pg.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* */ } }); });
    const zeile = async (m) => {
      modus = m;
      await pg.waitForTimeout(6500);
      return pg.evaluate(() => {
        const el = document.getElementById('kcLiveStatusList'); const div = el && [...el.children].find((d) => /KASSE-01|Kasse 1/i.test(d.innerText));
        const sp = div && div.querySelector('span');
        return { text: sp ? sp.innerText : '', farbe: sp ? getComputedStyle(sp).color : '',
          led: [...document.querySelectorAll('.kc-live-led-status')].slice(0, 1).map((e) => /gruen/.test(e.className) ? 'gruen' : 'andere')[0] };
      });
    };
    const GRUEN = 'rgb(22, 101, 52)', ORANGE = 'rgb(180, 83, 9)', GRAU = 'rgb(91, 101, 114)';
    const f = await zeile('frisch');
    pr('Frisches Lebenszeichen: „Verbunden“ grün', /^Verbunden/.test(f.text) && f.farbe === GRUEN, JSON.stringify(f));
    const a = await zeile('alt');
    pr('3 h kein Lebenszeichen: nicht mehr grün, orange mit „seit wann“', a.farbe === ORANGE && /Kein Lebenszeichen seit/.test(a.text), JSON.stringify(a));
    pr('… Kopplung bleibt sichtbar („Verbunden (gekoppelt)“)', /^Verbunden \(gekoppelt\)/.test(a.text));
    pr('… Status-LED unverändert grün (Vorgabe Kopplung)', a.led === 'gruen', a.led);
    const s = await zeile('standby');
    pr('Standby gemeldet: weiter grün', s.farbe === GRUEN, JSON.stringify(s));
    const n = await zeile('nie');
    pr('Noch nie gemeldet: grau, nicht grün', n.farbe === GRAU && /noch nicht gemeldet/.test(n.text), JSON.stringify(n));
    const o = await zeile('ohneFeld');
    pr('Alter Mini-PC ohne Lebenszeichen-Angabe: grau „unbekannt“, nicht grün', o.farbe === GRAU && /unbekannt/.test(o.text), JSON.stringify(o));
    pr('keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
  } finally { await b.close(); web.close(); dienst.close(); }
  console.log(`\n${ok}/${ok + rot} bestanden${rot ? `, ${rot} FEHLER` : ''}`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
